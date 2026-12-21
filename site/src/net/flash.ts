/** Sets of weights between the net's five columns. */
export const WEIGHT_LAYERS = 4;
/** One token's flash runs input → output in this long: well inside a pass (~180 ms). */
export const SWEEP_MS = 90;
/** Then the whole net fades together. */
export const FADE_MS = 160;

/** Brightness (0..1) of weight layer `l`, `age` ms into a flash. Lit layers stay lit until the sweep ends. */
export function layerGlow(age: number, l: number): number {
  if (age < (l / WEIGHT_LAYERS) * SWEEP_MS) return 0;
  return Math.max(0, Math.min(1, 1 - (age - SWEEP_MS) / FADE_MS));
}

/** Start times for one flash per token, spread evenly over the pass. */
export function flashTimes(t0: number, count: number, passMs: number): number[] {
  return Array.from({ length: count }, (_, j) => t0 + (j * passMs) / count);
}
