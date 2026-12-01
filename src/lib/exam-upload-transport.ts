import type { ExamProcessingProgress, ExamUploadOptions } from "@contracts/exam-upload-progress";

const INACTIVITY_TIMEOUT = 3 * 60_000;

type StreamLine =
  | { progress: ExamProcessingProgress }
  | { result: unknown }
  | { error: string };

function examStreamReader(onProgress: ExamUploadOptions["onProgress"]): {
  read: (text: string) => void;
  result: () => Response;
} {
  let offset = 0;
  let result: StreamLine | undefined;
  return {
    read: (text) => {
      const end = text.lastIndexOf("\n");
      const lines = text.slice(offset, end + 1).split("\n");
      offset = Math.max(offset, end + 1);
      for (const line of lines.filter(Boolean)) {
        const event = JSON.parse(line) as StreamLine;
        if ("progress" in event) onProgress(event.progress);
        else result = event;
      }
    },
    result: () => {
      if (result && "result" in result) return Response.json(result.result);
      if (result && "error" in result) throw new Error(result.error);
      throw new Error("A conexão foi encerrada antes de o servidor concluir a extração.");
    },
  };
}

/** Reports actual multipart transmission before awaiting extraction, e.g. uploadExamMultipart(url, body, token, options). */
export function uploadExamMultipart(
  url: string, body: FormData, token: string | null, { onProgress, signal }: ExamUploadOptions,
): Promise<Response> {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const request = new XMLHttpRequest();
    const stream = examStreamReader(onProgress);
    const abort = (): void => request.abort();
    let deadline: ReturnType<typeof setTimeout> | undefined;
    const trackActivity = (): void => {
      clearTimeout(deadline);
      deadline = setTimeout(() => {
        reject(new Error("A importação ficou mais de 3 minutos sem atualizações do servidor."));
        request.abort();
      }, INACTIVITY_TIMEOUT);
    };
    const isStream = (): boolean => request.getResponseHeader("Content-Type")?.includes("application/x-ndjson") ?? false;
    const readProgress = (): void => {
      trackActivity();
      if (!isStream()) return;
      try { stream.read(request.responseText); }
      catch { reject(new Error("O servidor enviou um progresso inválido para a extração.")); request.abort(); }
    };
    request.upload.onprogress = (event): void => {
      trackActivity();
      onProgress({
        stage: "upload",
        percent: event.lengthComputable && event.total > 0 ? Math.min(100, Math.floor(event.loaded / event.total * 100)) : null,
      });
    };
    request.upload.onload = (): void => { trackActivity(); onProgress({ stage: "processing" }); };
    request.onprogress = readProgress;
    request.onload = (): void => {
      try {
        if (isStream()) {
          stream.read(request.responseText);
          resolve(stream.result());
        } else {
          resolve(new Response(request.responseText || null, { status: request.status }));
        }
      } catch (error) { reject(error); }
    };
    request.onerror = (): void => reject(new Error("A conexão com o servidor caiu durante a importação."));
    request.onabort = (): void => reject(new DOMException("Exam upload cancelled.", "AbortError"));
    request.onloadend = (): void => { clearTimeout(deadline); signal.removeEventListener("abort", abort); };
    request.open("POST", url);
    if (token) request.setRequestHeader("Authorization", `Bearer ${token}`);
    signal.addEventListener("abort", abort, { once: true });
    trackActivity();
    try { request.send(body); }
    catch (error) { clearTimeout(deadline); signal.removeEventListener("abort", abort); reject(error); }
  });
}
