export type Candidate = { token: string; p: number };

const FILLER = [' the', ' a', ' model', ' data', ' it', ' and', ' with', ' of', ' to', ' is'];

/** Re-apply the winner's leading-space convention to a pool token. */
function withConvention(winner: string, tok: string): string {
  const bare = tok.trim();
  return winner.startsWith(' ') ? ' ' + bare : bare;
}

function distinctOthers(winner: string, pool: string[], need: number, rng: () => number): string[] {
  const seen = new Set([winner.trim()]);
  const out: string[] = [];
  const add = (src: string[]) => {
    for (const raw of src) {
      const bare = raw.trim();
      if (!bare || seen.has(bare)) continue;
      seen.add(bare);
      out.push(withConvention(winner, raw));
      if (out.length >= need) return;
    }
  };
  // shuffle a copy of the pool (Fisher–Yates) so picks vary per seed
  const shuffled = pool.slice();
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  add(shuffled);
  if (out.length < need) add(FILLER);
  let n = 0;
  while (out.length < need) {
    const tok = withConvention(winner, `x${n++}`);
    if (!seen.has(tok.trim())) { seen.add(tok.trim()); out.push(tok); }
  }
  return out;
}

export function makeCandidates(winner: string, rng: () => number, pool: string[]): Candidate[] {
  const pw = 0.45 + rng() * 0.4;
  const others = distinctOthers(winner, pool, 4, rng);
  // geometric-ish descending weights, normalised to the remaining mass
  const w = [1];
  for (let i = 1; i < 4; i++) w.push(w[i - 1] * (0.3 + rng() * 0.4));
  const total = w.reduce((a, b) => a + b, 0);
  const rest = 1 - pw;
  const ps = w.map((x) => (x / total) * rest);
  const result: Candidate[] = [{ token: winner, p: pw }];
  others.forEach((token, i) => result.push({ token, p: ps[i] }));
  // absorb float drift into the winner so the sum is exact to ~1e-15
  const drift = 1 - result.reduce((a, c) => a + c.p, 0);
  result[0].p += drift;
  return result;
}

export function makeRejectedDraft(winner: string, rng: () => number, pool: string[]): string {
  const [pick] = distinctOthers(winner, pool, 1, rng);
  return pick;
}
