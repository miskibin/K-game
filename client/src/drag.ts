export type Drag = { x: number; y: number; moved: boolean };

/** Feed both pointermove and pointerup. Until the click threshold is crossed,
 * keep the press as the start of the first segment, even on a slow frame. */
export function advanceDrag(d: Drag, x: number, y: number, threshold: number): boolean {
  if (x === d.x && y === d.y) return false;
  if (!d.moved && Math.hypot(x - d.x, y - d.y) <= threshold) return false;
  d.moved = true;
  d.x = x;
  d.y = y;
  return true;
}
