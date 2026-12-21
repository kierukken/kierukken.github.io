/** Layer sizes: embedding, three hidden, five outputs. */
export const SIZES = [6, 9, 9, 9, 5] as const;

/** W[l][i][j]: weight from node i of layer l to node j of layer l+1, in [-1, 1]. ~30% large. */
export function makeWeights(rng: () => number): number[][][] {
  const W: number[][][] = [];
  for (let l = 0; l < SIZES.length - 1; l++) {
    const layer: number[][] = [];
    for (let i = 0; i < SIZES[l]; i++) {
      const row: number[] = [];
      for (let j = 0; j < SIZES[l + 1]; j++) {
        const mag = rng() < 0.3 ? 0.6 + rng() * 0.4 : rng() * 0.35;
        row.push(rng() < 0.5 ? -mag : mag);
      }
      layer.push(row);
    }
    W.push(layer);
  }
  return W;
}

/** Activations for layers 0..3 (input + three hidden). Hidden layers are relu then max-normalised. */
export function forward(W: number[][][], input: number[]): number[][] {
  const acts: number[][] = [input.slice()];
  for (let l = 0; l < 3; l++) {
    const prev = acts[l];
    const out = new Array<number>(W[l][0].length).fill(0);
    for (let j = 0; j < out.length; j++) {
      let s = 0;
      for (let i = 0; i < prev.length; i++) s += prev[i] * W[l][i][j];
      out[j] = Math.max(0, s);
    }
    const max = Math.max(...out);
    acts.push(max > 0 ? out.map((v) => v / max) : out);
  }
  return acts;
}

/** Node positions: columns from x=34 to w-118, rows from y=18 to h-24. */
export function layoutNodes(
  sizes: readonly number[],
  w: number,
  h: number,
): Array<Array<[number, number]>> {
  const x0 = 34;
  const x1 = w - 118;
  const y0 = 18;
  const y1 = h - 24;
  return sizes.map((n, c) => {
    const x = sizes.length > 1 ? x0 + ((x1 - x0) * c) / (sizes.length - 1) : x0;
    return Array.from({ length: n }, (_, r): [number, number] => [
      x,
      n > 1 ? y0 + ((y1 - y0) * r) / (n - 1) : (y0 + y1) / 2,
    ]);
  });
}
