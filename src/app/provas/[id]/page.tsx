"use client";

// Página fina — a UI vive no módulo hexagonal provas (presentation).
import { ProvaDetailPage } from "@/modules/provas/presentation/ProvaDetailPage";
import { ImproveQuestaoModal } from "@/modules/graph/presentation/components/ai/ImproveQuestaoModal";

export default function ProvaPage() {
  return <ProvaDetailPage renderQuestionImprovement={(id, resolutionOnly, onClose, onApplied) => (
    <ImproveQuestaoModal key={id} open questaoId={id} resolutionOnly={resolutionOnly}
      onOpenChange={(open) => { if (!open) onClose(); }} onApplied={onApplied} />
  )} />;
}
