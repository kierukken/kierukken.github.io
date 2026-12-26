import type { SpecScript } from './script.ts';

// The drafts and rejections are scripted for effect, so no numbers are shown for them.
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
  },
  about: {
    id: 'about',
    final: 'About',
    passes: [{ drafts: ['About'], accept: 1 }],
  },
  research: {
    id: 'research',
    final: 'Research',
    passes: [{ drafts: ['Research'], accept: 1 }],
  },
  skills: {
    id: 'skills',
    final: 'Skills',
    passes: [{ drafts: ['Skills'], accept: 1 }],
  },
  education: {
    id: 'education',
    final: 'Education',
    passes: [{ drafts: ['Education'], accept: 1 }],
  },
  contact: {
    id: 'contact',
    final: 'Contact',
    passes: [{ drafts: ['Contact'], accept: 1 }],
  },
  flicker: {
    id: 'flicker',
    final: 'Why the headings flicker',
    passes: [{ drafts: ['Why', ' the headings', ' blink'], accept: 2, correction: ' flicker' }],
  },
  lap: {
    id: 'lap',
    final: 'Your lap of the page',
    passes: [{ drafts: ['Your lap', ' of', ' the track'], accept: 2, correction: ' the page' }],
  },
  projects: {
    id: 'projects',
    final: 'Selected projects',
    passes: [{ drafts: ['Selected', ' work'], accept: 1, correction: ' projects' }],
  },
};
