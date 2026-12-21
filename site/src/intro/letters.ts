import { OPENING } from './timing.ts';

export type LetterPlan = {
  char: string;
  /** Position in the text, spaces included. */
  index: number;
  at: number;
  /** What the slot shows while sampling; the last frame is the letter itself. */
  frames: string[];
  /** Best first; scripted for effect. */
  candidates: { char: string; p: number }[];
};

const LOWER = 'abcdefghijklmnopqrstuvwxyz';

export function planLetters(text: string, rng: () => number): LetterPlan[] {
  const plan: LetterPlan[] = [];
  [...text].forEach((char, index) => {
    if (/\s/.test(char)) return;
    const pool = char === char.toLowerCase() ? LOWER : LOWER.toUpperCase();
    const others = [...pool].filter((c) => c !== char);
    const pick = () => others.splice(Math.floor(rng() * others.length), 1)[0];
    const frames = Array.from({ length: OPENING.flickers - 1 }, pick);
    const p0 = 0.45 + rng() * 0.4;
    const p1 = (1 - p0) * (0.55 + rng() * 0.2);
    const p2 = (1 - p0 - p1) * (0.5 + rng() * 0.3);
    plan.push({
      char,
      index,
      at: plan.length * OPENING.letterGapMs,
      frames: [...frames, char],
      candidates: [{ char, p: p0 }, { char: frames[0], p: p1 }, { char: frames[1], p: p2 }],
    });
  });
  return plan;
}
