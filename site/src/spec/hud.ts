import type { SpecScript } from './script.ts';

export function formatSpecHud(acceptedTotal: number, proposedTotal: number, s: SpecScript): string {
  const h = s.hud;
  return `draft ${h.draft} · target ${h.target} · k=${h.k} · accepted ${acceptedTotal}/${proposedTotal} · ${h.speedup.toFixed(1)}× speedup`;
}

/** Decorative scripted readout: aria-hidden, accent only on the live values. */
export class SpecHud {
  readonly el: HTMLElement;
  constructor(parent: HTMLElement) {
    this.el = document.createElement('span');
    this.el.className = 'spec-hud';
    this.el.setAttribute('aria-hidden', 'true');
    parent.append(this.el);
  }
  update(accepted: number, proposed: number, s: SpecScript): void {
    const h = s.hud;
    const part = (cls: string, text: string): HTMLElement => {
      const e = document.createElement('span');
      e.className = cls;
      e.textContent = text;
      return e;
    };
    this.el.replaceChildren(
      part('hud-k', `draft ${h.draft} · target ${h.target} · k=${h.k} · accepted `),
      part('hud-v', `${accepted}/${proposed}`),
      part('hud-k', ' · '),
      part('hud-v', `${h.speedup.toFixed(1)}×`),
      part('hud-k', ' speedup'),
    );
    this.el.classList.add('is-on');
  }
}
