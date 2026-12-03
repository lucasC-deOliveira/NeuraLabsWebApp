type Point = { x: number; y: number };
type Line = { source: string; target: string; type: string };
type ViewBounds = { left: number; top: number; right: number; bottom: number };
type LineCanvas = Pick<CanvasRenderingContext2D, "save" | "restore" | "strokeStyle"
  | "globalAlpha" | "lineWidth" | "beginPath" | "moveTo" | "lineTo" | "stroke">;

/** Keeps edges crossing the padded viewport even when neither endpoint is visible.
 * @example edgeOverlapsViewport(start, end, bounds)
 */
export function edgeOverlapsViewport(
  start: Point | undefined, end: Point | undefined, bounds: ViewBounds,
): boolean {
  if (!start || !end) return false;
  return Math.max(start.x, end.x) >= bounds.left && Math.min(start.x, end.x) <= bounds.right
    && Math.max(start.y, end.y) >= bounds.top && Math.min(start.y, end.y) <= bounds.bottom;
}

/** Batches dense graph edges by color to limit canvas draw calls.
 * @example drawGraphEdgeLines(ctx, edges, positions, colorForRelation, zoom)
 */
export function drawGraphEdgeLines(
  ctx: LineCanvas, edges: readonly Line[], positions: ReadonlyMap<string, Point>,
  colorForRelation: (type: string) => string, zoom: number,
): void {
  const paths = new Map<string, [Point, Point][]>();
  for (const { source, target, type } of edges) {
    const start = positions.get(source), end = positions.get(target);
    if (!start || !end) continue;
    const color = colorForRelation(type);
    const segments = paths.get(color) ?? [];
    segments.push([start, end]);
    paths.set(color, segments);
  }
  ctx.save();
  ctx.lineWidth = 0.8 / zoom;
  ctx.globalAlpha = 0.45;
  for (const [color, segments] of paths) drawSegments(ctx, color, segments);
  ctx.restore();
}

function drawSegments(ctx: LineCanvas, color: string, segments: [Point, Point][]): void {
  ctx.strokeStyle = color;
  ctx.beginPath();
  for (const [start, end] of segments) {
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(end.x, end.y);
  }
  ctx.stroke();
}
