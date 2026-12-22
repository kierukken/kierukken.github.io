import { onSkip } from '../core/skip.ts';
import { prefersReducedMotion } from '../core/motion.ts';
import type { SpecLike } from '../decode/director.ts';

/** How long a block holds the queue: long enough for its last bar to grow. */
export const REVEAL_MS = 900;

/** A block that isn't prose (details line, chart, link): waits its turn in the director's queue, then fades in. */
export class Reveal implements SpecLike {
  state: SpecLike['state'] = 'idle';
  private timer = 0;

  constructor(readonly el: HTMLElement) {
    el.classList.add('reveal', 'is-waiting');
    // Never leave keyboard focus on something invisible.
    el.addEventListener('focusin', () => this.complete());
    onSkip(() => this.complete());
    if (prefersReducedMotion()) this.complete();
  }

  play(): void {
    if (this.state !== 'idle') return;
    this.state = 'generating';
    this.el.classList.remove('is-waiting');
    this.timer = window.setTimeout(() => this.finish(), REVEAL_MS);
  }

  /** Everything shown at once, no animation. */
  complete(): void {
    if (this.state === 'done') return;
    clearTimeout(this.timer);
    this.el.classList.add('is-instant');
    this.el.classList.remove('is-waiting');
    this.finish();
  }

  private finish(): void {
    this.state = 'done';
    this.el.classList.add('is-complete');
  }
}
