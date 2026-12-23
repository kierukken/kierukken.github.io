/** Everything about the opening's pace. Times are ms from its start; all of it is over within 2 s. */
export const OPENING = {
  steps: 50,
  /** Noise → portrait and name, both already in place. */
  denoiseMs: 700,
  /** The finished picture holds for a moment, then the name's dots turn into letters. The portrait stays. */
  nameAtMs: 850,
  letterGapMs: 45,
  letterMs: 200,
  flickers: 5,
  /** The hero tagline starts this long before the last letter locks. */
  heroLeadMs: 555,
} as const;

export function nameDurationMs(letters: number): number {
  return letters === 0 ? 0 : (letters - 1) * OPENING.letterGapMs + OPENING.letterMs;
}
