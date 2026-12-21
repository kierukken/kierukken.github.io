import { T, type DecodeMode, type Pass } from './timing.ts';

export function planPasses(
  tokenCount: number,
  rng: () => number,
  mode: DecodeMode,
  k = 4,
  /** Whether the draft for token i may be struck (it sits right before token i). Never consumes rng. */
  canReject: (i: number) => boolean = () => true,
): Pass[] {
  const passes: Pass[] = [];
  let start = 0;
  while (start < tokenCount) {
    const remaining = tokenCount - start;
    if (mode === 'fast') {
      const count = Math.min(T.fastChunk, remaining);
      passes.push({ start, count, rejected: false });
      start += count;
      continue;
    }
    let want = k;
    if (rng() >= 0.7) want = rng() < 0.5 ? 2 : 3;
    const count = Math.min(want, remaining);
    passes.push({
      start,
      count,
      rejected: count < k && start + count < tokenCount && canReject(start + count - 1),
    });
    start += count;
  }
  return passes;
}
