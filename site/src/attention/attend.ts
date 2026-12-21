export type Attn = { j: number; w: number };

const PUNCT = /[.,;:]/;

function primary(head: number, t: number, tokens: string[], rng: () => number): number {
  switch (head) {
    case 0:
      return t - 1;
    case 1:
      return 0;
    case 2: {
      const me = tokens[t].trim();
      for (let j = t - 1; j >= 0; j--) if (tokens[j].trim() === me) return j;
      return t - 1;
    }
    case 3:
      for (let j = t - 1; j >= 0; j--) if (PUNCT.test(tokens[j])) return j;
      return 0;
    case 4:
      return Math.max(0, t - 2);
    default:
      return Math.floor(rng() * t);
  }
}

export function attend(head: number, t: number, tokens: string[], rng: () => number): Attn[] {
  if (t <= 0) return [{ j: 0, w: 1 }];
  const j0 = primary(head, t, tokens, rng);
  const out: Attn[] = [{ j: j0, w: 0.55 + rng() * 0.3 }];
  if (t > 1 && rng() < 0.5) {
    let j = Math.floor(rng() * t);
    if (j === j0) j = (j + 1) % t;
    out.push({ j, w: 0.1 + rng() * 0.2 });
  }
  return out;
}

export function headsFor(viewportWidth: number): number[] {
  return viewportWidth >= 820 ? [0, 1, 2, 3, 4, 5, 6, 7] : [0, 1, 4, 5];
}

export function isAbove(head: number): boolean {
  return head <= 3;
}
