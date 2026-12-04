import { useRef, useState, type PointerEvent, type ReactNode } from "react";
import { DialogContent } from "@/components/ui/dialog";

const scales = [100, 125, 150, 175, 200];
const resizeHandles = {
  right: "inset-y-5 right-0 w-3 cursor-ew-resize",
  top: "inset-x-5 top-0 h-3 cursor-ns-resize",
  bottom: "inset-x-5 bottom-0 h-3 cursor-ns-resize",
  topLeft: "left-0 top-0 size-5 cursor-nwse-resize",
  topRight: "right-0 top-0 size-5 cursor-nesw-resize",
  bottomLeft: "left-0 bottom-0 size-5 cursor-nesw-resize",
  corner: "right-0 bottom-0 flex size-5 cursor-nwse-resize items-end justify-end p-0.5",
} as const;
type ResizeEdge = keyof typeof resizeHandles;

/** Keeps deck width and card text in sync. Use inside a Dialog around the deck content. */
export function DeckReadingDialog({ header, readingAction, children }: {
  header: ReactNode;
  readingAction?: ReactNode;
  children: ReactNode;
}) {
  const [size, setSize] = useState(100);
  const [height, setHeight] = useState<number>();
  const drag = useRef<{ x: number; y: number; size: number; height: number; pointerId: number } | null>(null);
  const scale = size / 100;
  const startResize = (event: PointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0 || drag.current) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const dialogHeight = event.currentTarget.parentElement?.getBoundingClientRect().height ?? 0;
    drag.current = { x: event.clientX, y: event.clientY, size, height: dialogHeight, pointerId: event.pointerId };
  };
  const resize = (event: PointerEvent<HTMLDivElement>, edge: ResizeEdge): void => {
    if (!drag.current || event.pointerId !== drag.current.pointerId) return;
    const { x, y, size: initialSize, height: initialHeight } = drag.current;
    const leftward = edge === "topLeft" || edge === "bottomLeft";
    const horizontal = leftward ? x - event.clientX : event.clientX - x;
    const upward = edge === "top" || edge === "topRight" || edge === "topLeft";
    const vertical = upward ? y - event.clientY : event.clientY - y;
    const change = edge === "right" ? horizontal
      : edge === "top" || edge === "bottom" ? vertical
      : (horizontal + vertical) / 2;
    setSize(Math.min(200, Math.max(100, Math.round(initialSize + change / 2.5))));
    if (edge !== "right") setHeight(Math.max(200, initialHeight + 2 * vertical));
  };
  const finishResize = (): void => { drag.current = null; };
  return (
    <DialogContent
      className="flex flex-col gap-0 overflow-hidden [&>button]:z-20"
      style={{
        maxWidth: `min(calc(100% - 2rem), ${32 * scale}rem)`,
        maxHeight: `min(${height === undefined ? "85dvh" : "94dvh"}, calc(100dvh - 2rem))`,
        height,
      }}
    >
      <div className="min-w-0 shrink-0">{header}</div>
      <div className="mt-2 flex shrink-0 flex-wrap items-center justify-end gap-x-3 gap-y-1">
        {readingAction}
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          Tamanho da leitura
          <select className="rounded-md border bg-background px-2 py-1 text-foreground"
            value={size} onChange={(event) => { setSize(Number(event.target.value)); setHeight(undefined); }}>
            {[...new Set([...scales, size])].sort((a, b) => a - b)
              .map((percent) => <option key={percent} value={percent}>{percent}%</option>)}
          </select>
        </label>
      </div>
      <div className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain py-4 [scrollbar-width:none]">
        <div style={{ zoom: scale }}>{children}</div>
      </div>
      {(Object.keys(resizeHandles) as ResizeEdge[]).map((edge) => (
        <div key={edge} aria-hidden="true" data-resize-edge={edge}
          className={`absolute z-10 touch-none ${resizeHandles[edge]}`}
          onPointerDown={startResize} onPointerMove={(event) => resize(event, edge)}
          onPointerUp={finishResize} onPointerCancel={finishResize} onLostPointerCapture={finishResize}>
          {edge === "corner" && <span className="size-2 rounded-br-sm border-r-2 border-b-2 border-muted-foreground" />}
        </div>
      ))}
    </DialogContent>
  );
}
