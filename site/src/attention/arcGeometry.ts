export type Box = { x: number; y: number; w: number; h: number };
export type Curve = [number, number, number, number, number, number, number, number];

/**
 * Cubic bezier from `from`'s centre to `to`'s centre, leaving above (y - 3) or below (y + h + 3)
 * the token. Control points sit straight up/down from each end by a span-based lift (max 26 px).
 */
export function arcCurve(from: Box, to: Box, above: boolean): Curve {
  const x0 = from.x + from.w / 2;
  const x1 = to.x + to.w / 2;
  const y0 = above ? from.y - 3 : from.y + from.h + 3;
  const y1 = above ? to.y - 3 : to.y + to.h + 3;
  const span = Math.abs(x1 - x0) + Math.abs(y1 - y0);
  const lift = Math.min(26, 6 + span * 0.06);
  const d = above ? -lift : lift;
  return [x0, y0, x0, y0 + d, x1, y1 + d, x1, y1];
}
