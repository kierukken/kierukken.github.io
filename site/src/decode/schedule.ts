import { T, type DecodeMode, type Pass } from './timing.ts';

export function planPasses(
  tokenCount: number,
  rng: () => number,
  mode: DecodeMode,
  k = 4,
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
    passes.push({ start, count, rejected: count < k && start + count < tokenCount });
    start += count;
  }
  return passes;
}
