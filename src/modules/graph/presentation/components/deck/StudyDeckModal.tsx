import { useEffect, useRef, useState } from "react";
import {
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DeckStudyWindow } from "./DeckStudyWindow";
import { Button } from "@/components/ui/button";
import { Loader2Icon, EyeIcon, CheckCircle2Icon, ClockIcon, InfoIcon } from "lucide-react";
import { toast } from "sonner";
import { nowMs } from "@/lib/clock";
import { openVaultStudyDialog } from "@/lib/vault-study-events";
import { getToken } from "@/lib/api";
import { graphHttp } from "@/modules/graph/infra/http";
import type { StudyCard, CardReviewInput } from "@/modules/graph/application/ports/study.port";
import { StudyCardOptions } from "./StudyCardOptions";
import { StudyCardCorrection } from "./StudyCardCorrection";
import type { StudyCorrectionText } from "../../../infra/study-card-correction";
import { makeVaultStudyTags } from "../../../infra/vault/vault-study-tags";
import { FlashcardFace } from "@/components/flashcard/FlashcardFace";
import { useSpeech } from "@/components/speech/useSpeech";
import { useAutoRead } from "@/components/speech/useAutoRead";
import { loadSpeechSettings } from "@/components/speech/speech-settings";
import { isDesktop, desktop } from "@/lib/vault-bridge";
import { configuredStudyVault } from "@/modules/study/infra/electron-vault-study";
import { readAllVaultNodes, graphVaultDir } from "@/lib/vault-sync";
import { existingVaultGraphDirectory } from "@/lib/vault-graph-manifest";
import type { VaultNode } from "@/lib/vault-format";
import {
  readSrsLog,
  startLocalSession,
  submitLocalReview,
  finalizeLocalSession,
  isDue,
  needsRequeue,
  type ReviewGrade,
  type LocalSchedule,
} from "@/lib/srs-local";
import { formatDelay } from "@/lib/srs-preview";
import { orderStudyQueue, hasGraphWeights } from "@/lib/study-order";
import { loadStudyOrder } from "@/lib/study-order-preference";
import { GradeGrid } from "./GradeGrid";
import { StudyAid } from "./StudyAid";

interface StudyDeckModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  baralhoId: string | null;
  grafoId?: string;
  grafoNome?: string;
  // Modo ego network: estuda estes flashcard IDs em vez de um baralho
  customFlashcardIds?: string[];
  customTitulo?: string;
}

interface QueueCard extends StudyCard {
  schedule: LocalSchedule | null;
}

// "waiting": ainda há cards na sessão, mas nenhum venceu — a espera é o preço de
// respeitar o horário que o botão prometeu.
type Phase = "loading" | "question" | "answer" | "saving" | "waiting" | "complete" | "error";
type SrsLog = Awaited<ReturnType<typeof readSrsLog>>;

// Result of resolving a deck to study — applied to component state by the effect.
type DeckOutcome =
  | { phase: "error" }
  | { phase: "complete"; titulo: string; totalNoDeck: number; srsDir: string | null; sessionId: string | null }
  | { phase: "question"; titulo: string; totalNoDeck: number; srsDir: string | null; sessionId: string; queue: QueueCard[] };

function finalizeSession(srsDir: string | null, sessionId: string): void {
  if (srsDir) finalizeLocalSession(srsDir, sessionId).catch(() => {});
  else graphHttp.finalizeStudySession(sessionId).catch(() => {});
}

// O vault guarda os nós, não o ranking do grafo (que sai de contas sobre arestas
// TESTA e edital, no servidor). Sem peso aqui, a sessão do vault segue a ordem do
// baralho e avisa — a de baralho, que é o caminho da API, tem os pesos.
function toQueueCard(n: VaultNode, schedule: LocalSchedule | null): QueueCard {
  return {
    id: n.id,
    pergunta: n.pergunta ?? "",
    resposta: n.resposta ?? "",
    conceito: null,
    schedule,
    importancia: null,
  };
}

/**
 * Índice do próximo card VENCIDO a partir de `from`, ou -1 se nenhum venceu ainda.
 * O card reagendado volta para o fim da fila, mas só reaparece na hora marcada —
 * antes a fila só olhava a fase e o repetia na hora, fazendo o tempo do botão
 * ("10 min") não valer nada dentro da sessão.
 */
function nextDueIndex(queue: QueueCard[], from: number): number {
  return queue.findIndex((c, i) => i >= from && isDue(c.schedule ?? undefined));
}

/** Quando o card mais próximo da fila vence, ou null se a fila acabou. */
function nextDueAt(queue: QueueCard[], from: number): Date | null {
  const pendentes = queue.slice(from).map((c) => c.schedule?.proximaRevisao);
  const datas = pendentes.filter((iso): iso is string => !!iso).map((iso) => new Date(iso).getTime());
  return datas.length > 0 ? new Date(Math.min(...datas)) : null;
}

function dueCardsFrom(candidates: Array<VaultNode | undefined>, srsLog: SrsLog): QueueCard[] {
  return candidates
    .filter((n): n is VaultNode => !!n && n.tipo === "FLASHCARD" && isDue(srsLog.schedule[n.id]))
    .map((n) => toQueueCard(n, srsLog.schedule[n.id] ?? null));
}

// `dir` é a RAIZ do vault: é onde a agenda vive, porque ela é do card e não da
// vista — o mesmo flashcard em dois grafos tem uma agenda só. A pasta do grafo
// ainda entra, mas só para o log antigo dela ser absorvido.
async function readVaultDir(grafoId: string, grafoNome: string): Promise<{ dir: string; nodeById: Map<string, VaultNode>; srsLog: SrsLog } | null> {
  const vaultDir = await desktop.vault.getPath().catch(() => null);
  if (!vaultDir) return null;
  const graphDir = await existingVaultGraphDirectory(grafoId) ?? graphVaultDir(vaultDir, grafoId, grafoNome);
  const [vaultNodes, srsLog] = await Promise.all([
    readAllVaultNodes(grafoId, grafoNome),
    readSrsLog(vaultDir, graphDir),
  ]);
  return { dir: vaultDir, nodeById: new Map(vaultNodes.map((n) => [n.id, n])), srsLog };
}

async function startQueue(
  dir: string, sessionKey: string | null, titulo: string, totalNoDeck: number, dueCards: QueueCard[],
  initialSchedules?: Record<string, LocalSchedule>,
): Promise<DeckOutcome> {
  if (dueCards.length === 0) return { phase: "complete", titulo, totalNoDeck, srsDir: dir, sessionId: null };
  const sessionId = await startLocalSession(dir, sessionKey, initialSchedules);
  return { phase: "question", titulo, totalNoDeck, srsDir: dir, sessionId, queue: dueCards };
}

function tagVaultQueue(cards: QueueCard[], nodes: Map<string, VaultNode>, graphId: string): QueueCard[] {
  const tags = makeVaultStudyTags(nodes);
  return cards.map((card) => ({ ...card, correctionTarget: { graphId }, conceitosConectados: tags(card.id) }));
}

async function loadNeighborhood(ids: string[], grafoId?: string, grafoNome?: string, customTitulo?: string): Promise<DeckOutcome> {
  if (!isDesktop() || !grafoId || !grafoNome) return { phase: "error" };
  const vault = await readVaultDir(grafoId, grafoNome);
  if (!vault) return { phase: "error" };
  const dueCards = dueCardsFrom(ids.map((id) => vault.nodeById.get(id)), vault.srsLog);
  const queue = tagVaultQueue(dueCards, vault.nodeById, grafoId);
  return startQueue(vault.dir, "neighborhood-" + nowMs(), customTitulo ?? "Vizinhança", ids.length, queue);
}

// Returns null when the baralho is not yet pulled into the vault (caller falls back to API).
async function loadDeckFromVault(baralhoId: string, grafoId: string, grafoNome: string): Promise<DeckOutcome | null> {
  const vault = await readVaultDir(grafoId, grafoNome);
  if (!vault) return null;
  const baralho = vault.nodeById.get(baralhoId);
  if (!baralho || baralho.tipo !== "BARALHO") return null;
  const contained = baralho.relacoes.filter((r) => r.rel === "CONTEM");
  const dueCards = dueCardsFrom(contained.map((r) => vault.nodeById.get(r.alvo)), vault.srsLog);
  const titulo = baralho.titulo ?? baralho.nome ?? "Baralho";
  return startQueue(vault.dir, baralhoId, titulo, contained.length, tagVaultQueue(dueCards, vault.nodeById, grafoId));
}

async function loadDeckFromApi(baralhoId: string): Promise<DeckOutcome> {
  const deck = await graphHttp.startDeckStudy(baralhoId).catch(() => null);
  if (!deck) return { phase: "error" };
  if (deck.cards.length === 0) {
    finalizeSession(null, deck.sessionId);
    return { phase: "complete", titulo: deck.titulo, totalNoDeck: deck.totalNoDeck, srsDir: null, sessionId: null };
  }
  // O agendamento vem do servidor (o adapter o traduz): a sessão da API sabe tanto
  // quanto a do vault. Antes chegava sempre null, e todo card parecia novo.
  const queue: QueueCard[] = orderStudyQueue(deck.cards, loadStudyOrder());
  return { phase: "question", titulo: deck.titulo, totalNoDeck: deck.totalNoDeck, srsDir: null, sessionId: deck.sessionId, queue };
}

async function loadConfiguredVaultDeck(baralhoId: string): Promise<DeckOutcome> {
  const store = await configuredStudyVault();
  if (!store) return loadDeckFromApi(baralhoId);
  const [library, srs] = await Promise.all([store.read(), readSrsLog(store.folder)]);
  const deck = library.decks.find((candidate) => candidate.id === baralhoId);
  if (!deck) return getToken() ? loadDeckFromApi(baralhoId) : { phase: "error" };
  const queue = deck.cards.map((card): QueueCard => ({
    id: card.id, correctionTarget: "vault", pergunta: card.question, resposta: card.answer,
    conceito: card.concept ?? null, conceitosConectados: card.conceptTags,
    importancia: null, schedule: srs.schedule[card.id] ?? card.schedule,
  })).filter((card) => isDue(card.schedule ?? undefined));
  const initialSchedules = Object.fromEntries(deck.cards.flatMap((card) => card.schedule ? [[card.id, card.schedule] as const] : []));
  return startQueue(store.folder, baralhoId, deck.title, deck.cards.length, queue, initialSchedules);
}

// Not `async` so the API call is issued synchronously in the non-desktop path.
function loadDeck(props: StudyDeckModalProps): Promise<DeckOutcome> {
  const { baralhoId, grafoId, grafoNome, customFlashcardIds, customTitulo } = props;
  if (customFlashcardIds && customFlashcardIds.length > 0) {
    return loadNeighborhood(customFlashcardIds, grafoId, grafoNome, customTitulo);
  }
  if (!baralhoId) return Promise.resolve({ phase: "error" });
  if (isDesktop() && grafoId && grafoNome) {
    return loadDeckFromVault(baralhoId, grafoId, grafoNome).then((r) => r ?? loadDeckFromApi(baralhoId));
  }
  if (isDesktop()) return loadConfiguredVaultDeck(baralhoId);
  return loadDeckFromApi(baralhoId);
}

// Os dois caminhos devolvem o agendamento resultante: o do vault calcula aqui, o
// da API o traz do servidor (que roda o mesmo SM-2). Antes o caminho da API
// devolvia o agendamento ANTIGO, e a sessão decidia no escuro.
async function submitReview(
  srsDir: string | null,
  sessionId: string,
  input: { flashcardId: string; grade: ReviewGrade; tempoResposta: number },
): Promise<LocalSchedule | null> {
  if (srsDir) return submitLocalReview(srsDir, sessionId, input);
  const res = await graphHttp.submitCardReview({ ...input, sessaoId: sessionId } as CardReviewInput);
  return res.schedule;
}

function ScheduleBadge({ schedule }: { schedule: LocalSchedule }) {
  const tone =
    schedule.fase === "LEARN" ? "bg-blue-500/10 text-blue-600 dark:text-blue-400"
      : schedule.fase === "RELEARN" ? "bg-orange-500/10 text-orange-600 dark:text-orange-400"
      : "bg-green-500/10 text-green-600 dark:text-green-400";
  const label =
    schedule.fase === "LEARN" ? "aprendendo"
      : schedule.fase === "RELEARN" ? "reaprendendo"
      : `revisão · ${schedule.intervalo}d`;
  return (
    <div className="flex justify-center">
      <span className={`text-[10px] font-medium uppercase tracking-wide px-2 py-0.5 rounded-full ${tone}`}>{label}</span>
    </div>
  );
}

// Quem ligou "prioridade pelo peso" e estuda um baralho fora do grafo (os
// importados: NODEJS, Inglês) veria a ordem de sempre e acharia a opção quebrada.
function SemPesosHint() {
  return (
    <div className="flex items-start gap-2 rounded-md bg-muted/60 px-3 py-2 text-[11px] text-muted-foreground">
      <InfoIcon className="size-3.5 shrink-0 mt-px" />
      <span>Este baralho não está no grafo, então não há pesos — a ordem é a do baralho.</span>
    </div>
  );
}

function DeckCardView({
  card,
  phase,
  semPesos,
  onReveal,
  onGrade,
  onCorrect,
  onCardRemoved,
  deckId,
}: {
  card: QueueCard;
  phase: Phase;
  semPesos: boolean;
  onReveal: () => void;
  onGrade: (grade: ReviewGrade) => void;
  onCorrect: (next: StudyCorrectionText) => void;
  onCardRemoved: (deleted: boolean) => void;
  deckId?: string;
}) {
  const aidCard = { pergunta: card.pergunta, resposta: card.resposta, conceito: card.conceito };
  // Uma instância de fala para a sessão: card e auxílio (dica/mnemônico) se
  // coordenam — clicar num para o outro.
  const speech = useSpeech();
  // Leitura automática (ajustes → autoRead), lida uma vez ao abrir a sessão.
  const [autoRead] = useState(() => loadSpeechSettings().autoRead);
  useAutoRead(speech, card, phase, autoRead);
  return (
    <div className="space-y-4">
      {semPesos && <SemPesosHint />}
      <StudyCardOptions key={card.id} card={card} onEdited={onCorrect} onRemoved={onCardRemoved} deckId={deckId}>
        {(menu) => <StudyCardCorrection card={card} onApplied={onCorrect}>
          {(action) => <FlashcardFace action={<>{action}{menu}</>}
            studyStatus={card.schedule && <div className="mb-2"><ScheduleBadge schedule={card.schedule} /></div>}
            cardId={card.id} pergunta={card.pergunta} resposta={card.resposta} conceito={card.conceito}
            conceptTags={card.conceitosConectados} showAnswer={phase === "answer"} speech={speech} />}
        </StudyCardCorrection>}
      </StudyCardOptions>
      {phase === "question" && (
        <>
          {/* Dica antes de revelar: uma pergunta que aproxima sem entregar a resposta. */}
          <StudyAid key={`hint-${card.id}`} mode="hint" card={aidCard} speech={speech} />
          <Button size="lg" className="w-full gap-2" onClick={onReveal}>
            <EyeIcon className="size-4" />
            Ver resposta
          </Button>
        </>
      )}
      {phase === "answer" && (
        <>
          {/* Mnemônico depois de revelar: ajuda a FIXAR o que acabou de ver. */}
          <StudyAid key={`mnemonic-${card.id}`} mode="mnemonic" card={aidCard} speech={speech} />
          <GradeGrid onGrade={onGrade} schedule={card.schedule} />
        </>
      )}
    </div>
  );
}

// Nenhum card venceu ainda. A sessão espera em vez de repetir o card na hora —
// era isso que fazia o "10 min" do botão parecer mentira.
function WaitingView({ dueAt, onClose }: { dueAt: Date; onClose: () => void }) {
  const [agora, setAgora] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setAgora(new Date()), 1000);
    return (): void => clearInterval(timer);
  }, []);

  return (
    <div className="flex flex-col items-center gap-3 py-10">
      <ClockIcon className="size-10 text-muted-foreground" />
      <p className="text-sm font-medium">Nada vencido agora</p>
      <p className="text-xs text-muted-foreground text-center">
        O próximo card volta em <span className="font-medium text-foreground">{formatDelay(dueAt.toISOString(), agora)}</span>.
        <br />
        Pode esperar aqui — ele aparece sozinho.
      </p>
      <Button variant="outline" onClick={onClose}>Encerrar sessão</Button>
    </div>
  );
}

function CompleteView({ queue, totalNoDeck, reviewed, onClose }: { queue: QueueCard[]; totalNoDeck: number; reviewed: number; onClose: () => void }) {
  const emptyHint = totalNoDeck === 0 ? "Este baralho não tem flashcards." : "Todos os flashcards estão em dia. Volte quando algum vencer.";
  return (
    <div className="flex flex-col items-center gap-3 py-10">
      <CheckCircle2Icon className="size-10 text-green-600 dark:text-green-500" />
      <p className="text-sm font-medium">{queue.length === 0 ? "Nada para revisar agora" : "Sessão concluída!"}</p>
      <p className="text-xs text-muted-foreground text-center">
        {queue.length === 0 ? emptyHint : `${reviewed} revisões registradas.`}
      </p>
      <Button onClick={onClose}>Fechar</Button>
    </div>
  );
}

function DeckHeader({
  titulo,
  phase,
  reviewed,
  queue,
  index,
  floating,
}: {
  titulo: string;
  phase: Phase;
  reviewed: number;
  queue: QueueCard[];
  index: number;
  floating: boolean;
}) {
  // Cards únicos restantes (sem contar re-queued duplicates)
  const uniqueRemaining = queue.slice(index).filter((c, i, arr) => arr.findIndex((x) => x.id === c.id) === i).length;
  const showProgress = queue.length > 0 && phase !== "complete" && phase !== "error";
  const description =
    phase === "question" ? "Pense na resposta e revele quando estiver pronto."
      : phase === "answer" ? "Como foi?"
      : phase === "complete" ? "Sessão concluída."
      : " ";
  const Title = floating ? "h2" : DialogTitle;
  const Description = floating ? "p" : DialogDescription;
  return (
    <DialogHeader className="shrink-0">
      <div className={floating ? "flex min-h-6 items-center justify-end" : "-mt-2 flex min-h-7 items-center justify-end pr-8"}>
        {showProgress && (
          <span className="text-right text-xs font-normal text-muted-foreground">
            {reviewed} revisados &middot; {uniqueRemaining} restantes
          </span>
        )}
      </div>
      <Title className="w-full font-medium [overflow-wrap:anywhere]">Estudar: {titulo || "baralho"}</Title>
      <Description className="text-sm text-muted-foreground">{description}</Description>
    </DialogHeader>
  );
}

function DeckBody({
  phase,
  card,
  queue,
  totalNoDeck,
  reviewed,
  waitingUntil,
  semPesos,
  onClose,
  onReveal,
  onGrade,
  onCorrect,
  onCardRemoved,
  deckId,
}: {
  phase: Phase;
  card: QueueCard | null;
  queue: QueueCard[];
  totalNoDeck: number;
  reviewed: number;
  waitingUntil: Date | null;
  semPesos: boolean;
  onClose: () => void;
  onReveal: () => void;
  onGrade: (grade: ReviewGrade) => void;
  onCorrect: (next: StudyCorrectionText) => void;
  onCardRemoved: (deleted: boolean) => void;
  deckId?: string;
}) {
  if (phase === "waiting" && waitingUntil) {
    return <WaitingView dueAt={waitingUntil} onClose={onClose} />;
  }
  if (phase === "loading" || phase === "saving") {
    return (
      <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
        <Loader2Icon className="size-4 animate-spin" />
        {phase === "saving" ? "Salvando..." : "Carregando..."}
      </div>
    );
  }
  if (phase === "error") {
    return <p className="py-10 text-center text-sm text-muted-foreground">Não foi possível carregar este baralho.</p>;
  }
  if (phase === "complete") {
    return <CompleteView queue={queue} totalNoDeck={totalNoDeck} reviewed={reviewed} onClose={onClose} />;
  }
  if (!card) return null;
  return <DeckCardView key={card.id} card={card} phase={phase} semPesos={semPesos} onReveal={onReveal} onGrade={onGrade} onCorrect={onCorrect} onCardRemoved={onCardRemoved} deckId={deckId} />;
}

export function StudyDeckModal(props: StudyDeckModalProps) {
  const { open, onOpenChange, baralhoId, customFlashcardIds } = props;
  useEffect(() => open ? openVaultStudyDialog() : undefined, [open]);
  const [phase, setPhase] = useState<Phase>("loading");
  const [titulo, setTitulo] = useState("");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [srsDir, setGraphDir] = useState<string | null>(null);
  const [queue, setQueue] = useState<QueueCard[]>([]);
  const [index, setIndex] = useState(0);
  const [totalNoDeck, setTotalNoDeck] = useState(0);
  const [reviewed, setReviewed] = useState(0);
  const [startedAt, setStartedAt] = useState(nowMs);
  const [prevKey, setPrevKey] = useState("");
  const [waitingUntil, setWaitingUntil] = useState<Date | null>(null);
  // Lida uma vez: mudar a preferência no meio de uma sessão remexeria a fila.
  const [studyOrder] = useState(loadStudyOrder);
  const finalizedRef = useRef(false);

  // Reset during render (react-hooks v7 forbids synchronous setState in the effect body).
  const loadKey = open && (baralhoId || customFlashcardIds) ? `${baralhoId ?? ""}:${(customFlashcardIds ?? []).join(",")}` : "";
  if (loadKey !== prevKey) {
    setPrevKey(loadKey);
    if (loadKey) { setPhase("loading"); setQueue([]); setIndex(0); setReviewed(0); setSessionId(null); setGraphDir(null); setWaitingUntil(null); }
  }

  const applyDeckOutcome = (outcome: DeckOutcome): void => {
    if (outcome.phase === "error") { setPhase("error"); return; }
    setTitulo(outcome.titulo);
    setTotalNoDeck(outcome.totalNoDeck);
    setGraphDir(outcome.srsDir);
    if (outcome.phase === "complete") { setPhase("complete"); return; }
    setSessionId(outcome.sessionId);
    setQueue(outcome.queue);
    setStartedAt(nowMs());
    setPhase("question");
  };

  useEffect(() => {
    if (!open || (!baralhoId && !customFlashcardIds)) return;
    let active = true;
    finalizedRef.current = false;
    loadDeck(props)
      .then((outcome): void => {
        if (!active) {
          if (outcome.phase === "question") finalizeSession(outcome.srsDir, outcome.sessionId);
          return;
        }
        applyDeckOutcome(outcome);
      })
      .catch((): void => { if (active) setPhase("error"); });
    return (): void => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, baralhoId]);

  const card = queue[index] ?? null;
  // Pediu prioridade por peso, mas este baralho não tem nenhum: sem o aviso, a
  // opção pareceria quebrada.
  const semPesos = studyOrder === "peso" && queue.length > 0 && !hasGraphWeights(queue);

  // Avança para o próximo card VENCIDO. Se ainda há cards mas nenhum venceu,
  // espera a hora deles em vez de repetir o card na hora.
  const advanceOrComplete = (newQueue: QueueCard[], from: number): void => {
    const proximo = nextDueIndex(newQueue, from);
    if (proximo >= 0) {
      setIndex(proximo);
      setStartedAt(nowMs());
      setWaitingUntil(null);
      setPhase("question");
      return;
    }
    const dueAt = nextDueAt(newQueue, from);
    if (dueAt) {
      setIndex(from);
      setWaitingUntil(dueAt);
      setPhase("waiting");
      return;
    }
    finalizedRef.current = true;
    if (sessionId) finalizeSession(srsDir, sessionId);
    setPhase("complete");
  };

  // Enquanto espera, acorda na hora marcada e reavalia a fila.
  useEffect(() => {
    if (phase !== "waiting" || !waitingUntil) return;
    const espera = Math.max(500, waitingUntil.getTime() - Date.now());
    const timer = setTimeout(() => advanceOrComplete(queue, index), espera);
    return (): void => clearTimeout(timer);
    // advanceOrComplete é recriada a cada render (dep instável).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, waitingUntil, queue, index]);

  const handleGrade = async (grade: ReviewGrade): Promise<void> => {
    if (!card || !sessionId) return;
    setPhase("saving");
    try {
      const input = { flashcardId: card.id, grade, tempoResposta: nowMs() - startedAt };
      const newSchedule = await submitReview(srsDir, sessionId, input);
      setReviewed((r) => r + 1);
      const shouldRequeue = newSchedule && needsRequeue(newSchedule);
      const newQueue = shouldRequeue ? [...queue, { ...card, schedule: newSchedule }] : queue;
      if (shouldRequeue) setQueue(newQueue);
      advanceOrComplete(newQueue, index + 1);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro ao salvar a revisão");
      setPhase("answer");
    }
  };

  const handleCardRemoved = (): void => {
    if (!card) return;
    const remaining = queue.filter((entry) => entry.id !== card.id);
    setQueue(remaining);
    setTotalNoDeck((previous) => Math.max(0, previous - 1));
    advanceOrComplete(remaining, Math.min(index, remaining.length));
  };

  const handleOpenChange = (o: boolean): void => {
    if (!o && sessionId && !finalizedRef.current) {
      finalizedRef.current = true;
      finalizeSession(srsDir, sessionId);
    }
    onOpenChange(o);
  };

  return (
    <DeckStudyWindow open={open} onOpenChange={handleOpenChange}
      header={(floating) => <DeckHeader titulo={titulo} phase={phase} reviewed={reviewed} queue={queue}
        index={index} floating={floating} />}>
        <DeckBody
          phase={phase}
          card={card}
          queue={queue}
          totalNoDeck={totalNoDeck}
          reviewed={reviewed}
          waitingUntil={waitingUntil}
          semPesos={semPesos}
          onClose={() => handleOpenChange(false)}
          onReveal={() => setPhase("answer")}
          onGrade={handleGrade}
          onCardRemoved={handleCardRemoved}
          deckId={customFlashcardIds?.length ? undefined : baralhoId ?? undefined}
          onCorrect={(next) => setQueue((previous) => previous.map((entry) => entry.id === card?.id ? { ...entry, ...next } : entry))}
        />
    </DeckStudyWindow>
  );
}
