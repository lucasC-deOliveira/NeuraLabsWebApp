import type { ReactElement } from "react";
import { ListOrderedIcon, SparklesIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Opens the question improvement preview, e.g. <ImproveQuestionButton onOpen={openPreview} />. */
export function ImproveQuestionButton({ onOpen }: { onOpen: () => void }): ReactElement {
  return (
    <Button type="button" size="sm" variant="ghost" onClick={(event) => { event.stopPropagation(); onOpen(); }}>
      <SparklesIcon /> Melhorar com IA
    </Button>
  );
}

/** Opens the Markdown solution editor, e.g. <QuestionResolutionButton onOpen={openEditor} />. */
export function QuestionResolutionButton({ onOpen }: { onOpen: () => void }): ReactElement {
  return (
    <Button type="button" size="sm" variant="ghost" onClick={(event) => { event.stopPropagation(); onOpen(); }}>
      <ListOrderedIcon /> Resolução
    </Button>
  );
}
