import { describe, it, expect, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import NewProvaPage from "./page";
import { listQuestoes } from "@/lib/questions-api";
import { parseProvaUpload, type ParseUploadResult } from "@/lib/provas-api";

vi.mock("@/lib/provas-api", () => ({
  createProva: vi.fn(),
  createProvaFromParsed: vi.fn(),
  parseProvaUpload: vi.fn(),
}));
vi.mock("@/lib/questions-api", () => ({ listQuestoes: vi.fn(() => Promise.resolve([])) }));
vi.mock("@/lib/navigation", () => ({ usePathname: () => "/", useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/components/link", () => ({ Link: ({ children }: { children: React.ReactNode }) => children }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

describe("NewProvaPage (smoke)", () => {
  it("mounts and loads the questions for selection", async () => {
    render(<NewProvaPage />);
    await waitFor(() => expect(listQuestoes).toHaveBeenCalled());
    expect(screen.getAllByRole("button").length).toBeGreaterThan(0);
  });

  it("shows upload progress, extraction and a persistent failure in the exam import tab", async () => {
    let failUpload: (error: Error) => void = () => undefined;
    const pending = new Promise<ParseUploadResult>((_resolve, reject) => { failUpload = reject; });
    vi.mocked(parseProvaUpload).mockReturnValueOnce(pending);
    render(<NewProvaPage />);
    fireEvent.click(screen.getByRole("button", { name: "Importar arquivo" }));
    fireEvent.change(screen.getByLabelText(/^Prova \(/), { target: { files: [new File(["p"], "prova.txt")] } });
    fireEvent.change(screen.getByLabelText(/^Gabarito \(/), { target: { files: [new File(["g"], "gabarito.txt")] } });
    fireEvent.click(screen.getByRole("button", { name: "Analisar arquivos" }));
    expect(screen.getByRole("progressbar", { name: "Envio dos arquivos" })).toBeInTheDocument();

    const progress = vi.mocked(parseProvaUpload).mock.calls[0][3];
    act(() => progress?.onProgress({ stage: "upload", percent: 48 }));
    expect(screen.getByText("48% enviado")).toBeInTheDocument();
    act(() => progress?.onProgress({ stage: "processing" }));
    expect(screen.getByRole("status")).toHaveTextContent("Extraindo questões");
    act(() => progress?.onProgress({ stage: "processing", step: "batches", completed: 4, total: 9 }));
    expect(screen.getByRole("status")).toHaveTextContent("4 de 9 lotes concluídos");
    act(() => progress?.onProgress({ stage: "processing", step: "batches", completed: 4, total: 10, retrying: true }));
    expect(screen.getByRole("status")).toHaveTextContent("Dividimos o trecho");
    expect(screen.getByRole("status")).toHaveTextContent("Aguardando a IA no lote 5 de 10");

    failUpload(new Error("A conexão com o servidor caiu."));
    expect(await screen.findByRole("alert")).toHaveTextContent("A conexão com o servidor caiu.");
    vi.mocked(parseProvaUpload).mockResolvedValueOnce({
      tituloSugerido: "Prova",
      questoes: [{
        numero: 1, tipo: "MULTIPLA_ESCOLHA", enunciado: "Qual a figura?", explicacao: null,
        gabarito: "A", alternativas: [{ letra: "A", texto: "Primeira" }],
        imagens: [
          { mimetype: "image/png", base64: "AA==", alternativa: null },
          { mimetype: "image/png", base64: "AQ==", alternativa: "A" },
        ],
      }],
    });
    fireEvent.click(screen.getByRole("button", { name: "Retomar importação" }));
    expect(progress?.importId).toBeTruthy();
    expect(vi.mocked(parseProvaUpload).mock.lastCall?.[3]?.importId).toBe(progress?.importId);
    expect(await screen.findAllByRole("img", { name: "Figura da questão" })).toHaveLength(2);
  });
});
