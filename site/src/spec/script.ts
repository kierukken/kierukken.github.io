/** One verification round: k drafts, the first `accept` pass, the next is replaced by `correction`. */
export type SpecPass = {
  drafts: string[];
  accept: number;
  correction?: string;
  /** MTP-style guesses stacked faintly above the draft the verifier will reject. Default: later drafts. */
  ghosts?: string[][];
  /** Hero story correction: hold the struck draft long enough to read it. */
  story?: boolean;
};

export type SpecScript = {
  id: string;
  final: string;
  passes: SpecPass[];
  hud: { draft: '125M'; target: '7B'; k: 4; speedup: number };
};

/** Accepted drafts and corrections, in order. */
export function scriptOutput(s: SpecScript): string {
  return s.passes
    .map((p) => p.drafts.slice(0, p.accept).join('') + (p.accept < p.drafts.length ? (p.correction ?? '') : ''))
    .join('');
}

/** Ghost guesses for a pass: explicit, else the drafts that would follow the mismatch. */
export function ghostsFor(p: SpecPass): string[][] {
  if (p.ghosts) return p.ghosts;
  if (p.accept >= p.drafts.length) return [];
  return p.drafts.slice(p.accept + 1, p.accept + 4).map((d) => [d]);
}
