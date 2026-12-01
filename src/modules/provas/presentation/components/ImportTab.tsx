"use client";

import { useEffect, useRef, useState } from "react";
import type { ExamUploadProgress } from "@contracts/exam-upload-progress";
import { archiveImportedExam, isExamPdf } from "@/lib/exam-originals";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  FileTextIcon, UploadCloudIcon, Loader2Icon, AlertCircleIcon,
} from "lucide-react";
import { toast } from "sonner";
import { provasHttp } from "../../infra/http";
import type { ParsedQuestaoPreview } from "../../domain/prova.types";
import { validateProvaDraft } from "../../domain/services/prova-form";
import { FileDropzone } from "./FileDropzone";
import { ExamQuestionSourceReview } from "./ExamQuestionSourceReview";

const UPLOAD_ACCEPT =
  ".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain";

function UploadStep({ provaFile, gabaritoFile, progress, error, onProva, onGabarito, onParse }: {
  provaFile: File | null;
  gabaritoFile: File | null;
  progress: ExamUploadProgress | null;
  error: string | null;
  onProva: (f: File | null) => void;
  onGabarito: (f: File | null) => void;
  onParse: () => void;
}) {
  const parsing = progress !== null;
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Faça upload do arquivo da prova e do gabarito. A IA irá extrair as questões e cruzar com o gabarito automaticamente.
      </p>
      <div className="grid sm:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label className="flex items-center gap-1.5">
            <FileTextIcon className="size-3.5" /> Arquivo da prova
          </Label>
          <FileDropzone label="Prova (PDF, DOCX ou TXT)" accept={UPLOAD_ACCEPT} file={provaFile} onFile={onProva} disabled={parsing} />
        </div>
        <div className="space-y-2">
          <Label className="flex items-center gap-1.5">
            <FileTextIcon className="size-3.5" /> Arquivo do gabarito
          </Label>
          <FileDropzone label="Gabarito (PDF, DOCX ou TXT)" accept={UPLOAD_ACCEPT} file={gabaritoFile} onFile={onGabarito} disabled={parsing} />
        </div>
      </div>
      {progress && <UploadProgressNotice progress={progress} />}
      {error && <div role="alert" className="rounded-md border border-destructive/40 p-3 text-sm text-destructive">{error}</div>}
      <Button className="w-full gap-2" onClick={onParse} disabled={parsing || !provaFile || !gabaritoFile}>
        {parsing ? (
          <><Loader2Icon className="size-4 animate-spin" /> Importação em andamento</>
        ) : (
          <><UploadCloudIcon className="size-4" /> Analisar arquivos</>
        )}
      </Button>
    </div>
  );
}

function UploadProgressNotice({ progress }: { progress: ExamUploadProgress }) {
  if (progress.stage === "processing") {
    return (
      <div role="status" className="rounded-md border bg-muted/40 p-3 text-sm">
        <p className="font-medium">{processingMessage(progress)}</p>
        <p className="text-muted-foreground">A revisão abre quando o servidor terminar. Arquivos grandes podem demorar.</p>
      </div>
    );
  }
  return (
    <div className="space-y-2 rounded-md border bg-muted/40 p-3 text-sm">
      <p role="status" className="font-medium">Enviando prova e gabarito ao servidor…</p>
      <progress aria-label="Envio dos arquivos" className="w-full" max={100} value={progress.percent ?? undefined} />
      {progress.percent !== null && <p className="text-muted-foreground">{progress.percent}% enviado</p>}
    </div>
  );
}

function processingMessage(progress: Extract<ExamUploadProgress, { stage: "processing" }>): string {
  if (progress.step === "reading") return "Lendo a prova e o gabarito…";
  if (progress.step === "figures") return "Associando as figuras às questões…";
  if (progress.step === "batches") return `Extraindo questões · ${progress.completed} de ${progress.total} lotes concluídos`;
  return "Arquivos enviados. Extraindo questões e cruzando com o gabarito…";
}

type SaveStage = "creating" | "archiving" | null;

interface ReviewStepProps {
  sourcePdf: File | null;
  parsed: ParsedQuestaoPreview[];
  titulo: string;
  descricao: string;
  missingQuestionNumbers: number[];
  saving: SaveStage;
  onTitulo: (v: string) => void;
  onDescricao: (v: string) => void;
  onReset: () => void;
  onRemove: (idx: number) => void;
  onSave: () => void;
}

function ReviewStep({
  parsed, titulo, descricao, missingQuestionNumbers, saving, sourcePdf, onTitulo, onDescricao, onReset, onRemove, onSave,
}: ReviewStepProps) {
  const semGabarito = parsed.filter((q) => q.gabarito === "?").length;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="font-medium text-sm">{parsed.length} questões extraídas</p>
          {semGabarito > 0 && (
            <p className="text-xs text-yellow-600 dark:text-yellow-400 flex items-center gap-1 mt-0.5">
              <AlertCircleIcon className="size-3" />
              {semGabarito} questão{semGabarito !== 1 ? "ões" : ""} sem gabarito identificado
            </p>
          )}
        </div>
        <Button variant="outline" size="sm" onClick={onReset} disabled={saving !== null}>
          Refazer upload
        </Button>
      </div>

      {missingQuestionNumbers.length > 0 && (
        <p role="alert" className="rounded-md border border-amber-500/40 p-3 text-sm">
          Extração parcial. Confira no original as questões que o app identificou mas não conseguiu extrair: {missingQuestionNumbers.join(", ")}.
        </p>
      )}

      <div className="grid sm:grid-cols-2 gap-4">
        <div className="space-y-2 sm:col-span-2">
          <Label>Título da prova</Label>
          <Input value={titulo} onChange={(e) => onTitulo(e.target.value)} placeholder="Ex: Prova de Biologia — 1º Bimestre" />
        </div>
        <div className="space-y-2 sm:col-span-2">
          <Label>Descrição <span className="text-zinc-400 text-xs">(opcional)</span></Label>
          <Textarea value={descricao} onChange={(e) => onDescricao(e.target.value)} placeholder="Instruções, tópicos cobertos..." rows={2} className="resize-none" />
        </div>
      </div>

      <ExamQuestionSourceReview file={sourcePdf} questions={parsed} onRemove={onRemove} />

      <div className="flex justify-end gap-3 pt-2 border-t">
        <Button onClick={onSave} disabled={saving !== null || !titulo.trim() || parsed.length === 0} className="gap-2">
          {saving ? (
            <><Loader2Icon className="size-4 animate-spin" /> <span role="status">{saving === "creating" ? "Salvando as questões da prova…" : "Guardando os originais e identificando as páginas…"}</span></>
          ) : (
            `Criar prova com ${parsed.length} questão${parsed.length !== 1 ? "ões" : ""}`
          )}
        </Button>
      </div>
    </div>
  );
}

export function ImportTab({ onCreated }: { onCreated: (id: string) => void }) {
  const [provaFile, setProvaFile] = useState<File | null>(null);
  const [gabaritoFile, setGabaritoFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<ExamUploadProgress | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const uploadRef = useRef<AbortController | null>(null);
  const [parsed, setParsed] = useState<ParsedQuestaoPreview[] | null>(null);
  const [missingQuestionNumbers, setMissingQuestionNumbers] = useState<number[]>([]);
  const [titulo, setTitulo] = useState("");
  const [descricao, setDescricao] = useState("");
  const [saving, setSaving] = useState<SaveStage>(null);
  useEffect(() => (): void => uploadRef.current?.abort(), []);

  const handleParse = async (): Promise<void> => {
    if (!provaFile || !gabaritoFile) { toast.error("Selecione os dois arquivos."); return; }
    if (uploadRef.current) return;
    const upload = new AbortController();
    uploadRef.current = upload;
    setProgress({ stage: "upload", percent: null });
    setUploadError(null);
    try {
      const result = await provasHttp.parseUpload(provaFile, gabaritoFile, { onProgress: setProgress, signal: upload.signal });
      if (upload.signal.aborted) return;
      if (result.questoes.length === 0) {
        setUploadError("Nenhuma questão foi encontrada. Se o PDF for escaneado, tente uma versão com texto pesquisável.");
        return;
      }
      setParsed(result.questoes);
      setMissingQuestionNumbers(result.missingQuestionNumbers ?? []);
      if (result.tituloSugerido) setTitulo(result.tituloSugerido);
      toast.success(`${result.questoes.length} questões extraídas!`);
    } catch (e) {
      if (!upload.signal.aborted) setUploadError(e instanceof Error ? e.message : "Erro ao processar arquivos.");
    } finally {
      uploadRef.current = null;
      if (!upload.signal.aborted) setProgress(null);
    }
  };

  const removeQuestao = (idx: number): void => {
    setParsed((prev) => prev?.filter((_, i) => i !== idx) ?? null);
  };

  const handleSave = async (): Promise<void> => {
    const err = validateProvaDraft(titulo, parsed?.length ?? 0);
    if (err) { toast.error(err); return; }
    if (!provaFile || !parsed) return;
    setSaving("creating");
    try {
      const saved = await provasHttp.createFromParsed({
        titulo: titulo.trim(),
        descricao: descricao.trim() || undefined,
        questoes: parsed,
      });
      setSaving("archiving");
      await archiveImportedExam(saved, provaFile, gabaritoFile, parsed).catch(() => {
        toast.error("A prova foi criada, mas os arquivos originais não puderam ser guardados.");
      });
      toast.success("Prova importada com sucesso!");
      onCreated(saved.provaId);
    } catch {
      toast.error("Erro ao salvar prova.");
    } finally {
      setSaving(null);
    }
  };

  return (
    <div className="space-y-5">
      {parsed ? (
        <ReviewStep
          parsed={parsed}
          sourcePdf={provaFile && isExamPdf(provaFile.name) ? provaFile : null}
          titulo={titulo}
          descricao={descricao}
          missingQuestionNumbers={missingQuestionNumbers}
          saving={saving}
          onTitulo={setTitulo}
          onDescricao={setDescricao}
          onReset={() => { setParsed(null); setTitulo(""); }}
          onRemove={removeQuestao}
          onSave={handleSave}
        />
      ) : (
        <UploadStep
          provaFile={provaFile}
          gabaritoFile={gabaritoFile}
          progress={progress}
          error={uploadError}
          onProva={(file) => { setProvaFile(file); setUploadError(null); }}
          onGabarito={(file) => { setGabaritoFile(file); setUploadError(null); }}
          onParse={handleParse}
        />
      )}
    </div>
  );
}
