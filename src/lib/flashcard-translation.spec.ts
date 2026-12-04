import { createRequire } from "node:module";
import { expect, it } from "vitest";

type CardText = { question: string; answer: string };
const { translateFlashcard } = createRequire(import.meta.url)("../../electron/flashcard-translation.js") as {
  translateFlashcard: (card: CardText, translate: (segments: string[]) => Promise<string[]>) => Promise<CardText>;
};

it("translates prose without sending formulas, code or links to the model", async () => {
  const code = ["```python", "def square(x):", "    return x ** 2", "```"].join("\n");
  const question = "Calcule $x^2$.";
  const answer = "Exemplo:\n" + code + "\n$$\nx^2\n$$\n[Docs](https://example.com)";
  const translated = await translateFlashcard({ question, answer }, async (segments) => {
    expect(segments).toEqual(["Calcule", "Exemplo:"]);
    return ["Calculate", "Example:"];
  });
  expect(translated).toEqual({
    question: "Calculate $x^2$.",
    answer: "Example:" + answer.slice("Exemplo:".length),
  });
});

it("rejects a response that drops a prose segment", async () => {
  await expect(translateFlashcard({ question: "Pergunta", answer: "Resposta" }, async () => ["Question"]))
    .rejects.toThrow("Expected one non-empty translation per prose segment");
});
