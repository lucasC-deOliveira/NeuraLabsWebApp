"use client";

import type { ReactNode } from "react";
import { ConceptTags, type ConceptTagItem } from "@/components/concept-tags";
import { useSpeech, type SpeechControls } from "@/components/speech/useSpeech";
import { SpeakButton } from "@/components/speech/SpeakButton";
import { SpokenText } from "@/components/speech/SpokenText";
import { splitFlashcardBibliography } from "./flashcard-bibliography";
import { FlashcardLanguage } from "./FlashcardLanguage";
import { isDesktop } from "@/lib/vault-bridge";

// Face do flashcard compartilhada entre estudar/ver. As classes .fc-* são os
// pontos de customização (presets ou CSS personalizado em CardStyleProvider);
// as classes Tailwind dão o visual padrão ("Clássico") quando não há CSS extra.
//
// Clicar na pergunta ou na resposta lê o texto em voz alta (ver @/components/speech);
// clicar de novo para. Idioma/voz conforme os ajustes de leitura.
export function FlashcardFace({
  pergunta,
  resposta,
  conceito,
  showAnswer,
  speech: sharedSpeech,
  cardId,
  action,
  studyStatus,
  conceptTags,
}: {
  pergunta: string;
  resposta: string;
  conceito?: string | null;
  showAnswer: boolean;
  cardId?: string;
  action?: ReactNode;
  studyStatus?: ReactNode;
  conceptTags?: ConceptTagItem[];
  // Controle de fala compartilhado pela tela (ex.: sessão de estudo, para coordenar
  // com o auxílio de IA). Sem prop, o card usa a própria instância.
  speech?: SpeechControls;
}) {
  const ownSpeech = useSpeech();
  const speech = sharedSpeech ?? ownSpeech;
  const tags = conceptTags?.length ? <div className="mb-2" aria-label="Tags do cartão"><ConceptTags tags={conceptTags} /></div> : null;
  const concept = tags ? undefined : conceito;
  if (!isDesktop() || !cardId || !/^[a-zA-Z0-9_-]{1,120}$/.test(cardId)) {
    return <>
      {action && <div className="mb-2 flex justify-end">{action}</div>}
      {studyStatus}
      {tags}
      <FlashcardText pergunta={pergunta} resposta={resposta} conceito={concept} showAnswer={showAnswer} speech={speech} />
    </>;
  }
  return (
    <FlashcardLanguage key={JSON.stringify([cardId, pergunta, resposta])} id={cardId} question={pergunta} answer={resposta} onSwitch={speech.stop} action={action}>
      {({ question, answer }) => <>
        {studyStatus}
        {tags}
        <FlashcardText pergunta={question} resposta={answer} conceito={concept} showAnswer={showAnswer} speech={speech} />
      </>}
    </FlashcardLanguage>
  );
}

function FlashcardText({ pergunta, resposta, conceito, showAnswer, speech }: {
  pergunta: string;
  resposta: string;
  conceito?: string | null;
  showAnswer: boolean;
  speech: SpeechControls;
}) {
  const question = splitFlashcardBibliography(pergunta);
  const answer = showAnswer ? splitFlashcardBibliography(resposta) : null;

  return (
    <div className="fc-scope">
      <div className="fc-card flex flex-col gap-4">
        <div className="fc-pergunta rounded-xl border bg-card p-4">
          <FaceLabel label="Pergunta" id="pergunta" text={question.body} speech={speech} tone="text-muted-foreground" />
          <SpokenText id="pergunta" text={question.body} speech={speech} className="fc-pergunta-body mt-1 text-base font-medium" />
          <Bibliography speech={speech} id="pergunta-bibliografia" text={question.bibliography} />
        </div>

        {answer && (
          <div className="fc-resposta rounded-xl border border-primary/30 bg-muted/40 p-4">
            <FaceLabel label="Resposta" id="resposta" text={answer.body} speech={speech} tone="text-primary" />
            <SpokenText id="resposta" text={answer.body} speech={speech} className="fc-resposta-body mt-1 text-sm" />
            {conceito && (
              <p className="fc-conceito mt-2 text-xs font-medium text-muted-foreground">
                Conceito: {conceito}
              </p>
            )}
            <Bibliography speech={speech} id="resposta-bibliografia" text={answer.bibliography} />
          </div>
        )}
      </div>
    </div>
  );
}

// Rótulo + botão de som (a affordance acessível e explícita da leitura).
function FaceLabel({ label, id, text, speech, tone }: { label: string; id: string; text: string; speech: SpeechControls; tone: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className={`fc-label text-[10px] font-semibold uppercase tracking-wider ${tone}`}>{label}</span>
      {text && <SpeakButton speech={speech} id={id} text={text} label={`a ${label.toLowerCase()}`} />}
    </div>
  );
}

function Bibliography({ speech, id, text }: { speech: SpeechControls; id: string; text: string }) {
  if (!text) return null;
  return (
    <div className="mt-3 flex items-start gap-2 border-t pt-2 text-xs text-muted-foreground">
      <details className="min-w-0 flex-1">
        <summary className="cursor-pointer py-1 font-medium">Bibliografia</summary>
        <SpokenText id={id} text={text} speech={speech} clickToSpeak={false} />
      </details>
      <SpeakButton speech={speech} id={id} text={text} label="a bibliografia" />
    </div>
  );
}
