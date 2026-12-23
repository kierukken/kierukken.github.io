/** Everything about the opening's pace. Times are ms from its start. */
export const OPENING = {
  steps: 50,
  /** Noise → portrait and name. */
  denoiseMs: 1000,
  /** The finished picture holds this long, then the portrait dissolves and the name glides to the heading. */
  holdMs: 250,
  glideMs: 300,
  /** The first letter is sampled as the name's dots land. */
  nameAtMs: 1550,
  letterGapMs: 65,
  letterMs: 250,
  flickers: 5,
  /** The hero tagline starts this long before the last letter locks. */
  heroLeadMs: 700,
} as const;

export function nameDurationMs(letters: number): number {
  return letters === 0 ? 0 : (letters - 1) * OPENING.letterGapMs + OPENING.letterMs;
}
