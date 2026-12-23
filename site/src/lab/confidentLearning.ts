/** Confident Learning on saved out-of-fold predictions: which labels are likely wrong, and how often per group. */

/** In the order of the group bits written by build/makeLabData.mjs. */
export const GROUPS = ['Caucasian', 'Refugee', 'Homosexual', 'Asian', 'Islam', 'Women', 'Arab', 'African', 'Hispanic', 'Jewish'] as const;
const CLASSES = 3; // hate, offensive, normal
const MAX = 65535;
/** Same tolerance as CleanLab. */
const EPS = 1e-6;

export type LabData = {
  /** posts × 3 probabilities, row by row */
  probs: Float64Array;
  labels: Uint8Array;
  /** One bit per entry of GROUPS; a post can target several. */
  groups: Uint16Array;
};
export type GroupCount = { posts: number; flagged: number };
export type LabResult = { posts: number; flagged: number; groups: GroupCount[] };

export function parseLabData(bytes: Uint8Array): LabData {
  const n = bytes.length / 6;
  if (n === 0 || !Number.isInteger(n)) throw new Error(`Label Lab data has an unexpected length: ${bytes.length}`);
  const column = (c: number, i: number) => bytes[c * 2 * n + i] * 256 + bytes[(c * 2 + 1) * n + i];
  const probs = new Float64Array(n * CLASSES);
  const labels = new Uint8Array(n);
  const groups = new Uint16Array(n);
  for (let i = 0; i < n; i++) {
    const offensive = column(0, i);
    const normal = column(1, i);
    probs[i * 3] = (MAX - offensive - normal) / MAX;
    probs[i * 3 + 1] = offensive / MAX;
    probs[i * 3 + 2] = normal / MAX;
    const packed = column(2, i);
    labels[i] = packed & 3;
    groups[i] = packed >> 2;
  }
  return { probs, labels, groups };
}

/**
 * Prepares everything that doesn't depend on the setting, so each run is quick enough for a slider.
 * `shift` is added to every class's threshold: above 0 the model must be surer before a label counts as
 * suspicious. 0 is the published analysis.
 */
export function createLab({ probs, labels, groups }: LabData): (shift: number) => LabResult {
  const n = labels.length;
  const members: number[][] = Array.from({ length: CLASSES }, () => []);
  const threshold = new Array<number>(CLASSES).fill(0);
  for (let i = 0; i < n; i++) {
    members[labels[i]].push(i);
    threshold[labels[i]] += probs[i * CLASSES + labels[i]];
  }
  // A class's threshold: how sure the model is, on average, of the posts that carry its label.
  for (let k = 0; k < CLASSES; k++) threshold[k] /= members[k].length;

  /** Posts the model would label as they are labelled now: never flagged. */
  const agrees = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    let best = 0;
    for (let k = 1; k < CLASSES; k++) if (probs[i * CLASSES + k] > probs[i * CLASSES + best]) best = k;
    agrees[i] = best === labels[i] ? 1 : 0;
  }
  /** Posts labelled `from`, those the model would most like to call `to` first. */
  const pairs = members.flatMap((posts, from) =>
    members.flatMap((_, to) => {
      if (from === to) return [];
      const margin = (i: number) => probs[i * CLASSES + to] - probs[i * CLASSES + from];
      return [{ from, to, order: [...posts].sort((a, b) => margin(b) - margin(a)) }];
    }),
  );
  const sizes = GROUPS.map((_, g) => groups.reduce((sum, mask) => sum + ((mask >> g) & 1), 0));
  const flags = new Uint8Array(n);

  return (shift) => {
    // Count posts by their label and by the class the model is confident about, if any.
    const joint = members.map(() => new Array<number>(CLASSES).fill(0));
    const t = threshold.map((v) => v + shift - EPS);
    for (let i = 0; i < n; i++) {
      let best = -1;
      let bestP = -1;
      for (let k = 0; k < CLASSES; k++) {
        const v = probs[i * CLASSES + k];
        if (v >= t[k] && v > bestP) {
          best = k;
          bestP = v;
        }
      }
      if (best >= 0) joint[labels[i]][best]++;
    }
    // Scale each row up to all the posts with that label: the estimated number of mix-ups.
    const estimate = joint.map((row, k) => {
      row[k] ||= 1;
      const scale = members[k].length / row.reduce((a, b) => a + b);
      return row.map((v) => Math.round(v * scale));
    });
    flags.fill(0);
    for (const { from, to, order } of pairs) {
      const count = estimate[from][to];
      for (let j = 0; j < count; j++) if (!agrees[order[j]]) flags[order[j]] = 1;
    }
    const inGroup = new Array<number>(GROUPS.length).fill(0);
    let flagged = 0;
    for (let i = 0; i < n; i++) {
      if (!flags[i]) continue;
      flagged++;
      for (let g = 0; g < GROUPS.length; g++) inGroup[g] += (groups[i] >> g) & 1;
    }
    return { posts: n, flagged, groups: inGroup.map((f, g) => ({ posts: sizes[g], flagged: f })) };
  };
}
