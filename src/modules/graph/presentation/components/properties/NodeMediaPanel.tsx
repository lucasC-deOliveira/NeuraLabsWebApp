import { useEffect, useState } from "react";
import { ImageIcon, PaperclipIcon, VideoIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { desktop, type VaultNodeMedia } from "@/lib/vault-bridge";

/** Opens local images and videos attached to the selected graph node. */
export function NodeMediaPanel({ nodeId }: { nodeId: string }) {
  const [files, setFiles] = useState<VaultNodeMedia[] | null>(null);
  const [selected, setSelected] = useState<VaultNodeMedia | null>(null);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    void desktop.vault.listNodeMedia(nodeId).then(
      (entries) => { if (active) setFiles(entries); },
      () => { if (active) setError("Não foi possível ler os anexos do vault."); },
    );
    return (): void => { active = false; };
  }, [nodeId]);

  const add = async (): Promise<void> => {
    setImporting(true);
    setError(null);
    try {
      const entries = await desktop.vault.addNodeMedia(nodeId);
      if (entries) setFiles(entries);
    } catch {
      setError("Não foi possível guardar os anexos no vault.");
    } finally {
      setImporting(false);
    }
  };

  return (
    <section aria-label="Mídia do nó" className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">Imagens e vídeos</h3>
        <Button type="button" variant="outline" size="sm" disabled={importing} onClick={() => void add()}>
          <PaperclipIcon className="size-3.5" /> {importing ? "Adicionando…" : "Anexar"}
        </Button>
      </div>
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
      {files && files.length > 0 && (
        <ul className="space-y-1">
          {files.map((file) => (
            <li key={file.url}>
              <Button type="button" variant="ghost" size="sm" className="h-auto w-full min-w-0 justify-start py-1"
                aria-pressed={selected?.url === file.url}
                onClick={() => setSelected(selected?.url === file.url ? null : file)}>
                {file.kind === "image" ? <ImageIcon className="size-4" /> : <VideoIcon className="size-4" />}
                <span className="min-w-0 truncate">{file.name}</span>
              </Button>
            </li>
          ))}
        </ul>
      )}
      {selected && <NodeMediaPreview key={selected.url} file={selected} />}
    </section>
  );
}

function NodeMediaPreview({ file }: { file: VaultNodeMedia }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <p role="alert" className="text-xs text-destructive">Não foi possível exibir este arquivo. Confira se o formato e o codec são compatíveis.</p>;
  const onError = (): void => setFailed(true);
  return file.kind === "image"
    ? <img src={file.url} alt={file.name} className="max-h-72 w-full rounded-md border object-contain" onError={onError} />
    : <video src={file.url} controls preload="metadata" aria-label={file.name} className="max-h-72 w-full rounded-md border" onError={onError} />;
}
