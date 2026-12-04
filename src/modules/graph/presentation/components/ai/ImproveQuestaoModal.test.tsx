import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ImproveQuestaoModal } from "./ImproveQuestaoModal";
import { graphHttp } from "@/modules/graph/infra/http";

vi.mock("@/modules/graph/infra/http", () => ({
  graphHttp: { getQuestao: vi.fn(), improveQuestao: vi.fn(), updateQuestao: vi.fn() },
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const original = {
  id: "q1",
  tipo: "MULTIPLA_ESCOLHA",
  enunciado: "qual e a capital",
  alternativas: [
    { letra: "A", texto: "sao paulo" },
    { letra: "B", texto: "brasilia" },
  ],
  gabarito: "B",
  explicacao: "brasilia",
  conceitoNome: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(graphHttp.getQuestao).mockResolvedValue(original as never);
  vi.mocked(graphHttp.improveQuestao).mockResolvedValue({
    enunciado: "Qual é a capital?",
    alternativas: [
      { letra: "A", texto: "São Paulo" },
      { letra: "B", texto: "Brasília" },
    ],
    explicacao: "Brasília é a capital.",
  });
  vi.mocked(graphHttp.updateQuestao).mockResolvedValue({ success: true });
});

describe("ImproveQuestaoModal", () => {
  it("saves a handwritten walkthrough without rewriting the question", async () => {
    render(<ImproveQuestaoModal open resolutionOnly onOpenChange={vi.fn()} questaoId="q1" onApplied={vi.fn()} />);
    const user = userEvent.setup();
    const editor = await screen.findByRole("textbox", { name: "Resolução em Markdown" });
    expect(screen.queryByRole("button", { name: "Melhorar com IA" })).not.toBeInTheDocument();
    await user.clear(editor);
    await user.type(editor, "1. Identify the capital.");
    await user.click(screen.getByRole("button", { name: "Adicionar macetes" }));
    await user.click(screen.getByRole("button", { name: "Adicionar macetes" }));
    expect(editor).toHaveValue("1. Identify the capital.\n\n### Macetes para resolver rápido\n\n");
    await user.click(screen.getByRole("button", { name: "Salvar resolução" }));
    expect(graphHttp.updateQuestao).toHaveBeenCalledWith("q1", {
      explicacao: "1. Identify the capital.\n\n### Macetes para resolver rápido",
    });
    expect(graphHttp.improveQuestao).not.toHaveBeenCalled();
  });

  it("uses the question in the study session and saves through its own storage", async () => {
    const saveImprovement = vi.fn().mockResolvedValue(undefined);
    const onApplied = vi.fn();
    render(<ImproveQuestaoModal open onOpenChange={vi.fn()} questaoId="q1"
      studyQuestion={{ ...original, tipo: "MULTIPLA_ESCOLHA" }} saveImprovement={saveImprovement} onApplied={onApplied} />);

    await userEvent.click(screen.getByRole("button", { name: /Melhorar com IA/ }));
    const apply = await screen.findByRole("button", { name: "Aplicar" });
    expect(saveImprovement).not.toHaveBeenCalled();
    await userEvent.click(apply);

    expect(saveImprovement).toHaveBeenCalledWith(original, expect.objectContaining({ enunciado: expect.any(String) }));
    expect(onApplied).toHaveBeenCalled();
    expect(graphHttp.getQuestao).not.toHaveBeenCalled();
    expect(graphHttp.updateQuestao).not.toHaveBeenCalled();
  });

  it("improves the question, previews it, and applies (preserving the answer key)", async () => {
    const onApplied = vi.fn();
    render(<ImproveQuestaoModal open onOpenChange={vi.fn()} questaoId="q1" onApplied={onApplied} />);
    expect(await screen.findByText("Estilo Markdown")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /Melhorar com IA/ }));

    expect(graphHttp.improveQuestao).toHaveBeenCalledWith({
      tipo: "MULTIPLA_ESCOLHA",
      enunciado: "qual e a capital",
      alternativas: original.alternativas,
      gabarito: "B",
      explicacao: "brasilia",
      operations: ["format", "markdown"],
    });
    expect(await screen.findByText("Qual é a capital?")).toBeInTheDocument(); // prévia melhorada

    await userEvent.click(screen.getByRole("button", { name: "Aplicar" }));
    expect(graphHttp.updateQuestao).toHaveBeenCalledWith("q1", {
      enunciado: "Qual é a capital?",
      alternativas: [
        { letra: "A", texto: "São Paulo" },
        { letra: "B", texto: "Brasília" },
      ],
      explicacao: "Brasília é a capital.",
    });
    expect(onApplied).toHaveBeenCalled();
  });
});
