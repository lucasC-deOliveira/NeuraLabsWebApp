import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import ProvaDetailPage from "./page";
import { getProva } from "@/lib/provas-api";

vi.mock("@/lib/provas-api", () => ({ getProva: vi.fn() }));
vi.mock("react-router-dom", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-router-dom")>()),
  useParams: () => ({ id: "p1" }),
}));
vi.mock("@/lib/navigation", () => ({ usePathname: () => "/", useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/components/link", () => ({ Link: ({ children }: { children: React.ReactNode }) => children }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/modules/graph/presentation/components/ai/ImproveQuestaoModal", () => ({
  ImproveQuestaoModal: ({ questaoId, onApplied }: { questaoId: string | null; onApplied: () => void }) => (
    <button type="button" onClick={onApplied}>Apply to {questaoId}</button>
  ),
}));

beforeEach(() => vi.clearAllMocks());

describe("ProvaDetailPage", () => {
  it("opens improvement for an exam question and refreshes the exam after applying", async () => {
    const question = {
      ordem: 0, id: "q1", tipo: "VERDADEIRO_FALSO" as const, enunciado: "Original question",
      alternativas: null, gabarito: "V", explicacao: null, conceitoNome: null, conceitosConectados: [], imagens: [],
    };
    const exam = { id: "p1", titulo: "Exam", descricao: null, dataCriacao: "2024-01-01", questoes: [question] };
    vi.mocked(getProva).mockResolvedValueOnce(exam)
      .mockResolvedValueOnce({ ...exam, questoes: [{ ...question, enunciado: "Improved question" }] });
    render(<ProvaDetailPage />);
    await screen.findByText("Original question");
    fireEvent.click(screen.getByRole("button", { name: "Melhorar com IA" }));
    fireEvent.click(screen.getByRole("button", { name: "Apply to q1" }));
    expect(await screen.findByText("Improved question")).toBeInTheDocument();
  });

  it("loads the prova by id and renders its title", async () => {
    vi.mocked(getProva).mockResolvedValue({
      id: "p1",
      titulo: "Prova de Bio",
      descricao: null,
      dataCriacao: "2024-01-01",
      questoes: [],
    });
    render(<ProvaDetailPage />);
    expect(getProva).toHaveBeenCalledWith("p1");
    // O título aparece no h1 e no fim da trilha do header — checa o h1.
    expect(await screen.findByRole("heading", { name: "Prova de Bio" })).toBeInTheDocument();
  });
});
