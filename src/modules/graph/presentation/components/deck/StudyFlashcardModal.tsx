import { useEffect, useRef, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Loader2Icon, EyeIcon, CheckCircle2Icon, ClockIcon } from "lucide-react";
import { toast } from "sonner";
import { nowMs } from "@/lib/clock";
import { openVaultStudyDialog } from "@/lib/vault-study-events";
import { getToken } from "@/lib/api";
import { graphHttp } from "@/modules/graph/infra/http";
import type { StudyCard } from "@/modules/graph/application/ports/study.port";
import { StudyCardOptions } from "./StudyCardOptions";
import { StudyCardCorrection } from "./StudyCardCorrection";
import type { StudyCorrectionText } from "../../../infra/study-card-correction";
import { makeVaultStudyTags } from "../../../infra/vault/vault-study-tags";
import { FlashcardFace } from "@/components/flashcard/FlashcardFace";
import { GradeGrid } from "./GradeGrid";
import { isDesktop, desktop } from "@/lib/vault-bridge";
import { configuredStudyVault } from "@/modules/study/infra/electron-vault-study";
import { catalogVaultCards } from "@/modules/study/infra/vault-card-catalog";
import { readAllVaultNodes, graphVaultDir } from "@/lib/vault-sync";
import { existingVaultGraphDirectory } from "@/lib/vault-graph-manifest";
import {
  readSrsLog,
  startLocalSession,
  submitLocalReview,
  finalizeLocalSession,
  isDue,
  type ReviewGrade,
} from "@/lib/srs-local";

interface StudyFlashcardModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  flashcardId: string | null;
  grafoId?: string;
  grafoNome?: string;
}

type Phase = "loading" | "question" | "answer" | "saving" | "done" | "notdue" | "error";

// Result of resolving a card to study — applied to component state by the effect.
type CardOutcome =
  | { phase: "error" }
  | { phase: "notdue"; card: StudyCard; srsDir: string | null; proximaRevisao: string | null }
  | { phase: "question"; card: StudyCard; srsDir: string | null; sessionId: string };

function formatProxima(iso: string): string {
  const d = new Date(iso);
  const diffMs = d.getTime() - Date.now();
  if (diffMs <= 0) return "agora";
  const minutes = Math.ceil(diffMs / 60_000);
  if (minutes < 60) return `em ${minutes} min`;
  const hours = Math.ceil(diffMs / 3_600_000);
  if (hours < 24) return `em ${hours}h`;
  const dias = Math.ceil(diffMs / 86_400_000);
  const data = d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
  if (dias === 1) return `amanhã (${data})`;
  return `em ${dias} dias (${data})`;
}

function finalizeSession(srsDir: string | null, sessionId: string): void {
  if (srsDir) finalizeLocalSession(srsDir, sessionId).catch(() => {});
  else graphHttp.finalizeStudySession(sessionId).catch(() => {});
}

async function loadCardFromVault(flashcardId: string, grafoId: string, grafoNome: string): Promise<CardOutcome> {
  const vaultDir = await desktop.vault.getPath().catch(() => null);
  if (!vaultDir) return { phase: "error" };
  // A agenda vive na raiz do vault (é do card, não da vista); a pasta do grafo só
  // entra para o log antigo dela ser absorvido.
  const graphDir = await existingVaultGraphDirectory(grafoId) ?? graphVaultDir(vaultDir, grafoId, grafoNome);
  const [nodes, srsLog] = await Promise.all([
    readAllVaultNodes(grafoId, grafoNome),
    readSrsLog(vaultDir, graphDir),
  ]);
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const vn = nodeById.get(flashcardId);
  if (vn?.tipo !== "FLASHCARD") return { phase: "error" };
  const schedule = srsLog.schedule[flashcardId];
  const card: StudyCard = {
    id: vn.id, correctionTarget: { graphId: grafoId },
    pergunta: vn.pergunta ?? "",
    resposta: vn.resposta ?? "",
    conceitosConectados: makeVaultStudyTags(nodeById)(vn.id),
    conceito: null,
    schedule: schedule ?? null,
    // Card único não tem fila para ordenar: o peso não faz diferença aqui.
    importancia: null,
  };
  if (!isDue(schedule)) return { phase: "notdue", card, srsDir: vaultDir, proximaRevisao: schedule!.proximaRevisao };
  const sessionId = await startLocalSession(vaultDir, null);
  return { phase: "question", card, srsDir: vaultDir, sessionId };
}

async function loadCardFromApi(flashcardId: string): Promise<CardOutcome> {
  const res = await graphHttp.startSingleCardStudy(flashcardId).catch(() => null);
  if (!res) return { phase: "error" };
  if (res.due && res.sessionId) return { phase: "question", card: res.card, srsDir: null, sessionId: res.sessionId };
  return { phase: "notdue", card: res.card, srsDir: null, proximaRevisao: res.proximaRevisao };
}

async function loadConfiguredVaultCard(flashcardId: string): Promise<CardOutcome> {
  const store = await configuredStudyVault();
  if (!store) return loadCardFromApi(flashcardId);
  const [library, srs] = await Promise.all([store.read(), readSrsLog(store.folder)]);
  const entry = catalogVaultCards(library).find((candidate) => candidate.id === flashcardId);
  if (!entry) return getToken() ? loadCardFromApi(flashcardId) : { phase: "error" };
  const schedule = srs.schedule[entry.id] ?? entry.schedule;
  const card: StudyCard = {
    id: entry.id, correctionTarget: "vault", pergunta: entry.question, resposta: entry.answer,
    conceito: entry.concept ?? null, conceitosConectados: entry.conceptTags, importancia: null, schedule,
  };
  if (schedule && !isDue(schedule)) {
    return { phase: "notdue", card, srsDir: store.folder, proximaRevisao: schedule.proximaRevisao };
  }
  const sessionId = await startLocalSession(store.folder, null, entry.schedule ? { [entry.id]: entry.schedule } : {});
  return { phase: "question", card, srsDir: store.folder, sessionId };
}

// Not `async` so the API call is issued synchronously in the non-desktop path.
function loadCard(flashcardId: string, grafoId?: string, grafoNome?: string): Promise<CardOutcome> {
  if (isDesktop() && grafoId && grafoNome) return loadCardFromVault(flashcardId, grafoId, grafoNome);
  if (isDesktop()) return loadConfiguredVaultCard(flashcardId);
  return loadCardFromApi(flashcardId);
}

function CardView({
  card,
  phase,
  onReveal,
  onGrade,
  onCorrect,
  onCardRemoved,
}: {
  card: StudyCard;
  phase: Phase;
  onReveal: () => void;
  onGrade: (grade: ReviewGrade) => void;
  onCorrect: (next: StudyCorrectionText) => void;
  onCardRemoved: (deleted: boolean) => void;
}) {
  return (
    <div className="space-y-4">
      <StudyCardOptions key={card.id} card={card} onEdited={onCorrect} onRemoved={onCardRemoved}>
        {(menu) => <StudyCardCorrection card={card} onApplied={onCorrect}>
          {(action) => <FlashcardFace action={<>{action}{menu}</>} cardId={card.id} pergunta={card.pergunta} resposta={card.resposta} conceito={card.conceito} conceptTags={card.conceitosConectados} showAnswer={phase === "answer"} />}
        </StudyCardCorrection>}
      </StudyCardOptions>
      {phase === "question" && (
        <Button size="lg" className="w-full gap-2" onClick={onReveal}>
          <EyeIcon className="size-4" />
          Ver resposta
        </Button>
      )}
      {phase === "answer" && <>
        <GradeGrid onGrade={onGrade} schedule={card.schedule} />
      </>}
    </div>
  );
}

function StudyBody({
  phase,
  card,
  proximaRevisao,
  onClose,
  onReveal,
  onGrade,
  onCorrect,
  onCardRemoved,
}: {
  phase: Phase;
  card: StudyCard | null;
  proximaRevisao: string | null;
  onClose: () => void;
  onReveal: () => void;
  onGrade: (grade: ReviewGrade) => void;
  onCorrect: (next: StudyCorrectionText) => void;
  onCardRemoved: (deleted: boolean) => void;
}) {
  if (phase === "loading" || phase === "saving") {
    return (
      <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
        <Loader2Icon className="size-4 animate-spin" />
        {phase === "saving" ? "Salvando..." : "Carregando..."}
      </div>
    );
  }
  if (phase === "error") {
    return <p className="py-10 text-center text-sm text-muted-foreground">Não foi possível carregar este flashcard.</p>;
  }
  if (phase === "done") {
    return (
      <div className="flex flex-col items-center gap-3 py-10">
        <CheckCircle2Icon className="size-10 text-green-600 dark:text-green-500" />
        <p className="text-sm text-muted-foreground">Revisão registrada com sucesso.</p>
        <Button onClick={onClose}>Fechar</Button>
      </div>
    );
  }
  if (phase === "notdue") {
    return (
      <div className="flex flex-col items-center gap-3 py-10 text-center">
        <ClockIcon className="size-10 text-muted-foreground" />
        <p className="text-sm font-medium">Ainda não é hora de revisar</p>
        <p className="text-xs text-muted-foreground">
          Pela repetição espaçada, este flashcard estará disponível{" "}
          {proximaRevisao ? formatProxima(proximaRevisao) : "em breve"}.
        </p>
        <Button onClick={onClose}>Fechar</Button>
      </div>
    );
  }
  if (!card) return null;
  return <CardView card={card} phase={phase} onReveal={onReveal} onGrade={onGrade} onCorrect={onCorrect} onCardRemoved={onCardRemoved} />;
}

export function StudyFlashcardModal({ open, onOpenChange, flashcardId, grafoId, grafoNome }: StudyFlashcardModalProps) {
  useEffect(() => open ? openVaultStudyDialog() : undefined, [open]);
  const [phase, setPhase] = useState<Phase>("loading");
  const [card, setCard] = useState<StudyCard | null>(null);
  const [proximaRevisao, setProximaRevisao] = useState<string | null>(null);
  const [startedAt, setStartedAt] = useState<number>(nowMs);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [srsDir, setGraphDir] = useState<string | null>(null);
  const [prevKey, setPrevKey] = useState("");
  const finalizedRef = useRef(false);

  // Reset during render (react-hooks v7 forbids synchronous setState in the effect body).
  const loadKey = open && flashcardId ? flashcardId : "";
  if (loadKey !== prevKey) {
    setPrevKey(loadKey);
    if (loadKey) { setPhase("loading"); setCard(null); setSessionId(null); setGraphDir(null); }
  }

  const applyCardOutcome = (outcome: CardOutcome): void => {
    if (outcome.phase === "error") { setPhase("error"); return; }
    setCard(outcome.card);
    setGraphDir(outcome.srsDir);
    if (outcome.phase === "notdue") {
      setProximaRevisao(outcome.proximaRevisao);
      setPhase("notdue");
      return;
    }
    setSessionId(outcome.sessionId);
    setStartedAt(nowMs());
    setPhase("question");
  };

  useEffect(() => {
    if (!open || !flashcardId) return;
    let active = true;
    finalizedRef.current = false;
    loadCard(flashcardId, grafoId, grafoNome)
      .then((outcome): void => {
        if (!active) {
          if (outcome.phase === "question") finalizeSession(outcome.srsDir, outcome.sessionId);
          return;
        }
        applyCardOutcome(outcome);
      })
      .catch((): void => { if (active) setPhase("error"); });
    return (): void => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, flashcardId]);

  const handleGrade = async (grade: ReviewGrade): Promise<void> => {
    if (!card) return;
    setPhase("saving");
    try {
      if (srsDir && sessionId) {
        await submitLocalReview(srsDir, sessionId, { flashcardId: card.id, grade, tempoResposta: nowMs() - startedAt });
        finalizedRef.current = true;
        await finalizeLocalSession(srsDir, sessionId).catch(() => {});
      } else if (sessionId) {
        await graphHttp.submitCardReview({ flashcardId: card.id, grade, tempoResposta: nowMs() - startedAt, sessaoId: sessionId });
        finalizedRef.current = true;
        await graphHttp.finalizeStudySession(sessionId).catch(() => {});
      }
      setPhase("done");
      toast.success("Revisão registrada!");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro ao salvar a revisão");
      setPhase("answer");
    }
  };

  const handleOpenChange = (o: boolean): void => {
    if (!o && sessionId && !finalizedRef.current) {
      finalizedRef.current = true;
      finalizeSession(srsDir, sessionId);
    }
    onOpenChange(o);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-lg flex max-h-[85dvh] flex-col overflow-hidden gap-0">
        <DialogHeader className="shrink-0">
          <DialogTitle>Estudar flashcard</DialogTitle>
          <DialogDescription>
            {phase === "question" ? "Pense na resposta e revele quando estiver pronto."
              : phase === "answer" ? "Como foi?"
              : phase === "done" ? "Revisão salva."
              : " "}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto py-4">
          <StudyBody
            phase={phase}
            card={card}
            proximaRevisao={proximaRevisao}
            onClose={() => handleOpenChange(false)}
            onReveal={() => setPhase("answer")}
            onGrade={handleGrade}
            onCardRemoved={() => handleOpenChange(false)}
            onCorrect={(next) => setCard((previous) => previous && previous.id === card?.id ? { ...previous, ...next } : previous)}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
