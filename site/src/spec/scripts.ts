import type { SpecScript } from './script.ts';

// All numbers are scripted for effect; labels are generic.
export const SCRIPTS: Record<string, SpecScript> = {
  'hero-1': {
    id: 'hero-1',
    final: 'Charlie is an ML engineer.',
    passes: [
      {
        // Reads "Charlie is a web" before the verifier strikes "a web" and writes "an ML".
        drafts: ['Charlie', ' is', ' a web'],
        accept: 2,
        correction: ' an ML',
        ghosts: [[' developer'], [' designer'], [' dev']],
        story: true,
      },
      { drafts: [' engineer', '.'], accept: 2 },
    ],
    hud: { draft: '125M', target: '7B', k: 4, speedup: 2.3 },
  },
  'hero-2': {
    id: 'hero-2',
    final: 'Speaks English · 中文 (intermediate).',
    passes: [
      { drafts: ['Speaks', ' English', '.'], accept: 2, correction: ' ·', story: true },
      { drafts: [' 中文', ' (', 'intermediate', ').'], accept: 4 },
    ],
    hud: { draft: '125M', target: '7B', k: 4, speedup: 2.1 },
  },
  about: {
    id: 'about',
    final: 'About',
    passes: [{ drafts: ['About'], accept: 1 }],
    hud: { draft: '125M', target: '7B', k: 4, speedup: 2.6 },
  },
  projects: {
    id: 'projects',
    final: 'Selected projects',
    passes: [{ drafts: ['Selected', ' work'], accept: 1, correction: ' projects' }],
    hud: { draft: '125M', target: '7B', k: 4, speedup: 2.4 },
  },
};
