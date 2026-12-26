import { prefersReducedMotion } from '../core/motion.ts';

/** An opened card's top stays at least this far down the screen, clear of the slim bar. */
const CLEAR_PX = 90;

/** The smaller projects. Each card is a <details> that CSS lays out, so this only adds the movement. */
export function mountCards(host: HTMLElement): void {
  const all = [...host.querySelectorAll<HTMLDetailsElement>('.card details')];
  let running = 0;

  /** Open one card, or none. */
  function show(open: HTMLDetailsElement | null): void {
    const change = () => {
      for (const d of all) {
        d.open = d === open;
        if (!d.open) d.closest('.card')!.querySelector('video')?.pause();
      }
      const top = open?.closest('.card')!.getBoundingClientRect().top ?? CLEAR_PX;
      if (top < CLEAR_PX) window.scrollBy({ top: top - CLEAR_PX, behavior: 'instant' });
    };
    if (prefersReducedMotion() || !document.startViewTransition) return change();
    const mine = ++running;
    host.classList.add('is-moving'); // names the cards, so each one glides to its new place
    const t = document.startViewTransition(change);
    t.ready.catch(() => {}); // another change came first; the cards are still right
    void t.finished.catch(() => {}).then(() => mine === running && host.classList.remove('is-moving'));
  }

  for (const d of all) {
    d.querySelector('summary')!.addEventListener('click', (e) => {
      e.preventDefault();
      show(d.open ? null : d);
    });
  }
  host.addEventListener('keydown', (e) => {
    const open = all.find((d) => d.open);
    if (e.key !== 'Escape' || !open || document.fullscreenElement) return;
    show(null);
    open.querySelector('summary')!.focus();
  });
}
