import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { SparklesIcon } from "lucide-react";
import { toast } from "sonner";
import { graphHttp } from "@/modules/graph/infra/http";
import { QuestaoFace, type QuestaoAlternativa } from "@/components/questao/QuestaoFace";
import type { ImproveFlashcardOperation, ImprovedQuestao } from "@/modules/graph/application/ports/graph-ai.port";
import type { QuestaoView } from "@/modules/graph/application/ports/graph-prova.port";
import { DEFAULT_IMPROVE_OPS } from "./improve-ops";
import { ImproveFooter, ImproveLoadingRow, ImproveOptions } from "./improve-parts";
import { QuestionResolutionEditor } from "./QuestionResolutionEditor";

interface ImproveQuestaoModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  questaoId: string | null;
  onApplied: (result: ImprovedQuestao) => void;
  studyQuestion?: QuestaoView;
  resolutionOnly?: boolean;
  saveImprovement?: (original: QuestaoView, result: ImprovedQuestao) => Promise<void>;
}

type Questao = { tipo: string; enunciado: string; alternativas: QuestaoAlternativa[]; gabarito: string; explicacao: string };

function toQuestao(q: QuestaoView): Questao {
  return {
    tipo: q.tipo,
    enunciado: q.enunciado,
    alternativas: q.alternativas ?? [],
    gabarito: q.gabarito,
    explicacao: q.explicacao ?? "",
  };
}

export function ImproveQuestaoModal({ open, onOpenChange, questaoId, onApplied, studyQuestion, saveImprovement, resolutionOnly = false }: ImproveQuestaoModalProps) {
  const [loading, setLoading] = useState(true);
  const [loadedQuestion, setLoadedQuestion] = useState<Questao | null>(null);
  const original = studyQuestion ? toQuestao(studyQuestion) : loadedQuestion;
  const isLoading = !studyQuestion && loading;
  const [ops, setOps] = useState<Set<ImproveFlashcardOperation>>(new Set(DEFAULT_IMPROVE_OPS));
  const [improving, setImproving] = useState(false);
  const [result, setResult] = useState<ImprovedQuestao | null>(null);
  const [applying, setApplying] = useState(false);
  const [prevKey, setPrevKey] = useState("");

  const loadKey = open && questaoId ? questaoId : "";
  if (loadKey !== prevKey) {
    setPrevKey(loadKey);
    if (loadKey) { setLoading(true); setLoadedQuestion(null); setResult(null); setImproving(false); setOps(new Set(DEFAULT_IMPROVE_OPS)); }
  }

  useEffect(() => {
    if (!open || !questaoId || studyQuestion) return;
    let active = true;
    graphHttp
      .getQuestao(questaoId)
      .then((q) => { if (active) setLoadedQuestion(q ? toQuestao(q) : null); })
      .catch(() => { if (active) setLoadedQuestion(null); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [open, questaoId, studyQuestion]);

  const toggleOp = (id: ImproveFlashcardOperation) =>
    setOps((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const improve = async () => {
    if (!original || ops.size === 0) return;
    setImproving(true);
    try {
      setResult(await graphHttp.improveQuestao({ ...original, operations: [...ops] }));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro ao melhorar a questão.");
    } finally {
      setImproving(false);
    }
  };

  const generateResolution = async (): Promise<string | null> => {
    if (!original) return null;
    setImproving(true);
    try {
      const suggestion = await graphHttp.improveQuestao({ ...original, operations: [], resolutionOnly: true });
      if (!suggestion.explicacao.trim() || suggestion.explicacao === original.explicacao) {
        toast.error("A IA não retornou uma nova resolução.");
        return null;
      }
      return suggestion.explicacao;
    } catch {
      toast.error("Não foi possível gerar a resolução. Confira o provedor de IA.");
      return null;
    } finally {
      setImproving(false);
    }
  };

  const apply = async (next: ImprovedQuestao | null) => {
    if (!next || !questaoId) return;
    setApplying(true);
    try {
      if (studyQuestion && saveImprovement) await saveImprovement(studyQuestion, next);
      else if (resolutionOnly) await graphHttp.updateQuestao(questaoId, { explicacao: next.explicacao });
      else await graphHttp.updateQuestao(questaoId, {
        enunciado: next.enunciado,
        alternativas: next.alternativas,
        explicacao: next.explicacao,
      });
      toast.success(resolutionOnly ? "Resolução salva." : "Questão atualizada com a versão melhorada.");
      onApplied(next);
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro ao salvar a questão.");
    } finally {
      setApplying(false);
    }
  };

  const busy = improving || applying;
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o && busy) return; onOpenChange(o); }}>
      <DialogContent className="max-w-lg flex max-h-[85dvh] flex-col overflow-hidden gap-0">
        <DialogHeader className="shrink-0">
          <DialogTitle className="flex items-center gap-2">
            <SparklesIcon className="size-4 text-violet-500" />
            {resolutionOnly ? "Resolução" : "Melhorar questão com IA"}
          </DialogTitle>
          <DialogDescription>
            {resolutionOnly ? "Escreva ou gere uma resolução passo a passo."
              : "Preserva o gabarito e as alternativas. A IA reescreve em markdown e você revisa antes de aplicar."}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto py-4">
          {resolutionOnly && original && !isLoading
            ? <QuestionResolutionEditor text={original.explicacao} busy={busy} onGenerate={generateResolution}
                onSave={(explicacao) => apply({ enunciado: original.enunciado, alternativas: original.alternativas, explicacao })} />
            : <Body loading={isLoading} original={original} improving={improving} result={result} ops={ops} onToggle={toggleOp} />}
        </div>

        {original && !isLoading && !resolutionOnly && (
          <ImproveFooter
            hasResult={!!result}
            improving={improving}
            applying={applying}
            canImprove={ops.size > 0}
            onAdjust={() => setResult(null)}
            onImprove={improve}
            onApply={() => void apply(result)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function Body({ loading, original, improving, result, ops, onToggle }: {
  loading: boolean;
  original: Questao | null;
  improving: boolean;
  result: ImprovedQuestao | null;
  ops: Set<ImproveFlashcardOperation>;
  onToggle: (id: ImproveFlashcardOperation) => void;
}) {
  if (loading) return <ImproveLoadingRow text="Carregando a questão..." />;
  if (!original) return <p className="py-8 text-center text-sm text-muted-foreground">Não foi possível carregar esta questão.</p>;
  if (improving) return <ImproveLoadingRow text="Melhorando com IA..." />;
  if (result) return <ResultView original={original} result={result} />;
  return <ImproveOptions ops={ops} onToggle={onToggle} />;
}

function ResultView({ original, result }: { original: Questao; result: ImprovedQuestao }) {
  const [showOriginal, setShowOriginal] = useState(false);
  const shown: Questao = showOriginal
    ? original
    : { tipo: original.tipo, enunciado: result.enunciado, alternativas: result.alternativas, gabarito: original.gabarito, explicacao: result.explicacao };
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between px-0.5">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          {showOriginal ? "Original" : "Melhorado pela IA"}
        </span>
        <button onClick={() => setShowOriginal((v) => !v)} className="text-[11px] text-primary hover:underline">
          {showOriginal ? "Ver melhorado" : "Comparar com original"}
        </button>
      </div>
      <QuestaoFace
        tipo={shown.tipo}
        enunciado={shown.enunciado}
        alternativas={shown.alternativas}
        gabarito={shown.gabarito}
        explicacao={shown.explicacao}
      />
    </div>
  );
}
