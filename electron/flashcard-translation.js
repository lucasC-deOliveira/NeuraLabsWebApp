const protectedMarkdown = /(^ {0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?^ {0,3}\2[ \t]*$|[$]{2}[\s\S]*?[$]{2}|(?<!\\)\$(?:\\.|[^$\n])+\$|`+[^`\n]+`+|!?\[[^\n]*?\]\([^\n]*?\)|\[\[[^\n]+?\]\]|https?:\/\/[^\s<>]+|^>.*(?:Fonte|Referências|Bibliografia).*$)/gim;

function splitTranslationText(markdown) {
  const pieces = [];
  let previous = 0;
  for (const match of markdown.matchAll(protectedMarkdown)) {
    pieces.push(...splitProse(markdown.slice(previous, match.index)), { raw: match[0] });
    previous = match.index + match[0].length;
  }
  return [...pieces, ...splitProse(markdown.slice(previous))];
}

function splitProse(prose) {
  const pieces = [];
  for (const line of prose.split(/(\r?\n)/)) {
    const [, prefix, text, suffix] = /^([ \t]*(?:#{1,6} |[-*+] |\d+\. |(?:> ?)+)?)(.*?)([ \t]*)$/.exec(line) ?? [];
    if (!text || !/\p{L}/u.test(text)) pieces.push({ raw: line });
    else pieces.push({ raw: prefix }, { text }, { raw: suffix });
  }
  return pieces;
}

/** Translates prose while retaining protected Markdown exactly. */
async function translateFlashcard(input, translateSegments) {
  const { question, answer } = input ?? {};
  if (![question, answer].every((value) => typeof value === "string" && value.length <= 12000)) {
    throw new Error("Expected question and answer strings up to 12000 characters each");
  }
  const parts = [question, answer].map(splitTranslationText);
  const segments = parts.flat().flatMap((piece) => piece.text ? [piece.text] : []);
  const translated = segments.length ? await translateSegments(segments) : [];
  if (!Array.isArray(translated) || translated.length !== segments.length ||
      translated.some((value) => typeof value !== "string" || !value.trim() || /[\r\n]/.test(value))) {
    throw new Error("Expected one non-empty translation per prose segment");
  }
  let index = 0;
  const [englishQuestion, englishAnswer] = parts.map((pieces) =>
    pieces.map((piece) => piece.raw ?? translated[index++]).join(""));
  return { question: englishQuestion, answer: englishAnswer };
}

async function requestTranslation(segments) {
  const response = await fetch("http://127.0.0.1:5004/translate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ segments }),
    signal: AbortSignal.timeout(90000),
  });
  if (!response.ok) throw new Error(`Translation service returned HTTP ${response.status}`);
  return (await response.json()).segments;
}

module.exports = { translateFlashcard, requestTranslation };
