import type { SpecScript } from './script.ts';

// All numbers are scripted for effect; labels are generic.
export const SCRIPTS: Record<string, SpecScript> = {
  'hero-1': {
    id: 'hero-1',
    final: 'I did ML research on mislabeled data.',
    passes: [
      {
        // Reads "I did ML research on clean" before the verifier strikes "clean" and writes "mislabeled".
        drafts: ['I did', ' ML research', ' on', ' clean'],
        accept: 3,
        correction: ' mislabeled',
        ghosts: [[' labeled'], [' public'], [' text']],
        story: true,
      },
      { drafts: [' data.'], accept: 1 },
    ],
    hud: { draft: '125M', target: '7B', k: 4, speedup: 2.3 },
  },
  'hero-2': {
    id: 'hero-2',
    final: 'CS at Western · looking for a 2027 co-op.',
    passes: [
      // Longer drafts than single words keep the hero inside its time budget.
      { drafts: ['CS', ' at Western ·'], accept: 2 },
      // "looking for a job" becomes the actual ask.
      { drafts: [' looking for', ' a', ' job'], accept: 2, correction: ' 2027 co-op.', story: true },
    ],
    hud: { draft: '125M', target: '7B', k: 4, speedup: 2.1 },
  },
  about: {
    id: 'about',
    final: 'About',
    passes: [{ drafts: ['About'], accept: 1 }],
    hud: { draft: '125M', target: '7B', k: 4, speedup: 2.6 },
  },
  research: {
    id: 'research',
    final: 'Research',
    passes: [{ drafts: ['Research'], accept: 1 }],
    hud: { draft: '125M', target: '7B', k: 4, speedup: 2.5 },
  },
  skills: {
    id: 'skills',
    final: 'Skills',
    passes: [{ drafts: ['Skills'], accept: 1 }],
    hud: { draft: '125M', target: '7B', k: 4, speedup: 2.5 },
  },
  education: {
    id: 'education',
    final: 'Education',
    passes: [{ drafts: ['Education'], accept: 1 }],
    hud: { draft: '125M', target: '7B', k: 4, speedup: 2.4 },
  },
  contact: {
    id: 'contact',
    final: 'Contact',
    passes: [{ drafts: ['Contact'], accept: 1 }],
    hud: { draft: '125M', target: '7B', k: 4, speedup: 2.6 },
  },
  projects: {
    id: 'projects',
    final: 'Selected projects',
    passes: [{ drafts: ['Selected', ' work'], accept: 1, correction: ' projects' }],
    hud: { draft: '125M', target: '7B', k: 4, speedup: 2.4 },
  },
};
