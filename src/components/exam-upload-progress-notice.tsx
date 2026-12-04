import type { ExamUploadProgress } from "@contracts/exam-upload-progress";

function processingMessage(progress: Extract<ExamUploadProgress, { stage: "processing" }>): string {
  if (progress.step === "reading") return "Lendo o arquivo da prova…";
  if (progress.step === "answerKey") return "Lendo o arquivo do gabarito…";
  if (progress.step === "matching") return "Conferindo as respostas com o gabarito…";
  if (progress.step === "figures") return "Verificando se há figuras para associar às questões…";
  if (progress.step === "batches") {
    return `Extraindo questões com IA · ${progress.completed} de ${progress.total} lotes concluídos`;
  }
  return "Arquivos enviados. Extraindo questões assim que o servidor começar a processar…";
}

export function ExamUploadProgressNotice({ progress }: { progress: ExamUploadProgress }) {
  if (progress.stage === "upload") {
    return (
      <div className="space-y-2 rounded-md border bg-muted/40 p-3 text-sm">
        <p role="status" className="font-medium">Enviando arquivos ao servidor…</p>
        <progress aria-label="Envio dos arquivos" className="w-full" max={100} value={progress.percent ?? undefined} />
        {progress.percent !== null && <p className="text-muted-foreground">{progress.percent}% enviado</p>}
      </div>
    );
  }
  return (
    <div role="status" className="space-y-1 rounded-md border bg-muted/40 p-3 text-sm">
      <p className="font-medium">{processingMessage(progress)}</p>
      {progress.step === "batches" && progress.completed < progress.total && (
        <p className="text-muted-foreground">
          {progress.retrying && "A IA demorou a responder. Dividimos o trecho e vamos tentar novamente. "}
          Aguardando a IA no lote {progress.completed + 1} de {progress.total}.
        </p>
      )}
    </div>
  );
}
