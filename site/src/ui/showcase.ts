import { BloonsDemo } from '../demos/bloons.ts';
import { MinecraftDemo } from '../demos/minecraft.ts';
import { ScavengerDemo } from '../demos/scavenger.ts';
import { mountDemo } from '../demos/stage.ts';
import type { Demo } from '../demos/demo.ts';

const DEMOS: Record<string, () => Demo> = {
  bloons: () => new BloonsDemo(),
  minecraft: () => new MinecraftDemo(),
  scavenger: () => new ScavengerDemo(),
};
/** The panel starts fading this far before the projects reach it. */
const LEAD_PX = 140;

/** Call after mountView: on paper, the demos are redrawn once the page has turned light. */
export function mountShowcase(section: HTMLElement): void {
  for (const host of section.querySelectorAll<HTMLElement>('[data-demo]')) {
    try {
      mountDemo(host, DEMOS[host.dataset.demo!]());
    } catch (e) {
      console.error(e); // the text beside it says the same
      host.replaceChildren();
    }
  }
  fadePanel(section);
  openForPrint(section);
}

/** Projects use the full width, and have moving pictures of their own: the network panel steps aside. */
function fadePanel(section: HTMLElement): void {
  const rail = document.querySelector<HTMLElement>('.rail');
  let watch: IntersectionObserver | null = null;
  const look = () => {
    watch?.disconnect();
    const top = rail ? parseFloat(getComputedStyle(rail).top) || 0 : 0;
    const reach = Math.min(window.innerHeight, top + (rail?.offsetHeight || window.innerHeight / 2) + LEAD_PX);
    watch = new IntersectionObserver(([e]) => document.documentElement.classList.toggle('on-projects', e.isIntersecting), {
      rootMargin: `0px 0px ${Math.round(reach - window.innerHeight)}px 0px`,
    });
    watch.observe(section);
  };
  look();
  window.addEventListener('resize', look);
}

/** Paper can't be clicked. */
function openForPrint(section: HTMLElement): void {
  let opened: HTMLDetailsElement[] = [];
  window.addEventListener('beforeprint', () => {
    opened = [...section.querySelectorAll<HTMLDetailsElement>('details:not([open])')];
    for (const d of opened) d.open = true;
  });
  window.addEventListener('afterprint', () => {
    for (const d of opened) d.open = false;
    opened = [];
  });
}
