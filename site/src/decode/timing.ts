export type DecodeMode = 'full' | 'fast';
export type Pass = { start: number; count: number; rejected: boolean };

export const T = {
  layerMs: 26,
  layers: 4,
  gapMs: 18,
  staggerMs: 14,
  rejectHoldMs: 1200,
  rejectFadeMs: 250,
  rejectCollapseMs: 350,
  replaceDelayMs: 160,
  boxDrawMs: 260,
  boxGreyAtMs: 280,
  boxGoneAtMs: 750,
  /** One forward pass per k tokens even when fast, so every pass event is honest (accepted ≤ k). */
  fastChunk: 4,
  /** Catching up with a reader: about 3x the normal pace, still visibly written. */
  fastPassMs: 60,
} as const;

/** Wall-clock time one forward pass occupies before the next pass starts. */
export function passDurationMs(p: Pass, mode: DecodeMode): number {
  if (mode === 'fast') return T.fastPassMs;
  return (
    T.layers * T.layerMs +
    p.count * T.staggerMs +
    T.gapMs +
    (p.rejected ? T.replaceDelayMs : 0)
  );
}
