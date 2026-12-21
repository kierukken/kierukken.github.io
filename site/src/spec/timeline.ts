import type { SpecScript } from './script.ts';
import { ghostsFor } from './script.ts';

export type SpecEvent = {
  at: number;
  kind: 'draft' | 'ghosts' | 'scan' | 'accept' | 'reject' | 'dissolve' | 'hud';
  pass: number;
  index?: number;
  text?: string;
};

export const TL = {
  draftGapMs: 40,
  scanMs: 220,
  scanLeadMs: 40,
  acceptGapMs: 50,
  rejectMs: 260,
  dissolveMs: 180,
  storyHoldMs: 500,
  /** Delay from the strike to the correction appearing. */
  replaceDelayMs: 110,
} as const;

/** How long an event keeps animating. Reject covers strike, optional hold, replace. */
export function eventSpan(e: SpecEvent, s: SpecScript): number {
  switch (e.kind) {
    case 'draft':
    case 'ghosts':
      return TL.draftGapMs;
    case 'scan':
      return TL.scanMs;
    case 'accept':
      return TL.acceptGapMs;
    case 'reject':
      return TL.rejectMs + (s.passes[e.pass].story ? TL.storyHoldMs : 0);
    case 'dissolve':
      return TL.dissolveMs;
    case 'hud':
      return 0;
  }
}

export function buildTimeline(s: SpecScript): SpecEvent[] {
  const ev: SpecEvent[] = [];
  let start = 0;
  s.passes.forEach((p, pass) => {
    const n = p.drafts.length;
    p.drafts.forEach((d, i) => ev.push({ at: start + i * TL.draftGapMs, kind: 'draft', pass, index: i, text: d }));
    const ghosts = ghostsFor(p);
    if (ghosts.length > 0 && p.accept < n) {
      ev.push({
        at: start + p.accept * TL.draftGapMs,
        kind: 'ghosts',
        pass,
        index: p.accept,
        text: ghosts.map((g) => g.join('')).join('|'),
      });
    }
    const scanAt = start + (n - 1) * TL.draftGapMs;
    ev.push({ at: scanAt, kind: 'scan', pass });
    const first = scanAt + TL.scanLeadMs;
    for (let i = 0; i < p.accept; i++) {
      ev.push({ at: first + i * TL.acceptGapMs, kind: 'accept', pass, index: i, text: p.drafts[i] });
    }
    const verdictAt = first + p.accept * TL.acceptGapMs;
    ev.push({ at: verdictAt, kind: 'hud', pass, text: `${p.accept}/${n}` });
    if (p.accept < n) {
      ev.push({ at: verdictAt, kind: 'reject', pass, index: p.accept, text: p.drafts[p.accept] });
      for (let i = p.accept + 1; i < n; i++) {
        ev.push({ at: verdictAt, kind: 'dissolve', pass, index: i, text: p.drafts[i] });
      }
      // The next round is conditioned on the correction, so it starts once the correction is on screen.
      start = verdictAt + (p.story ? TL.storyHoldMs : 0) + TL.replaceDelayMs;
    } else {
      start = verdictAt;
    }
  });
  return ev.sort((a, b) => a.at - b.at);
}

export function timelineDuration(s: SpecScript): number {
  return buildTimeline(s).reduce((m, e) => Math.max(m, e.at + eventSpan(e, s)), 0);
}
