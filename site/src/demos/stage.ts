import { prefersReducedMotion } from '../core/motion.ts';
import type { Demo, Pen } from './demo.ts';

/** A tab that was asleep must not play its whole absence in one frame. */
const MAX_STEP_S = 0.05;

/** Puts a demo on the page. It runs only while it is on screen in a visible tab. */
export function mountDemo(host: HTMLElement, demo: Demo): void {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return; // the empty stage stays hidden (projects.css)
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', demo.label);
  const bar = document.createElement('div');
  bar.className = 'stage-bar';
  const status = document.createElement('p');
  status.setAttribute('aria-live', 'polite');
  const button = document.createElement('button');
  button.type = 'button';
  bar.append(status, button);
  const note = document.createElement('p');
  note.className = 'stage-note';
  note.textContent = demo.note;
  host.append(canvas, bar, note);

  const relabel = () => {
    if (status.textContent !== demo.status()) status.textContent = demo.status();
    if (button.textContent !== demo.button()) button.textContent = demo.button();
  };
  const draw = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const [pw, ph] = [Math.round(w * dpr), Math.round(h * dpr)];
    if (canvas.width !== pw || canvas.height !== ph) Object.assign(canvas, { width: pw, height: ph });
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const css = getComputedStyle(host);
    const colour = (name: string) => css.getPropertyValue(name).trim();
    const pen: Pen = { ctx, w, h, ink: colour('--ink'), faint: colour('--pencil'), acc: colour('--demo'), fail: colour('--fail') };
    demo.draw(pen);
  };

  const still = prefersReducedMotion();
  let seen = false;
  let frame = 0;
  let last = 0;
  const tick = (now: number) => {
    demo.step(Math.min(MAX_STEP_S, Math.max(0, (now - last) / 1000)));
    last = now;
    relabel();
    draw();
    frame = requestAnimationFrame(tick);
  };
  const run = () => {
    const on = seen && !document.hidden && !still;
    host.toggleAttribute('data-running', on);
    if (on && !frame) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    } else if (!on && frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  };
  const act = () => {
    demo.act();
    if (still) demo.settle();
    relabel();
    draw();
  };
  button.addEventListener('click', act);
  if (demo.hits) {
    const over = (e: MouseEvent) => {
      const r = canvas.getBoundingClientRect();
      return demo.hits!(e.clientX - r.left, e.clientY - r.top);
    };
    canvas.addEventListener('click', (e) => over(e) && act());
    canvas.addEventListener('pointermove', (e) => (canvas.style.cursor = over(e) ? 'pointer' : ''));
  }
  new IntersectionObserver(([e]) => {
    seen = e.isIntersecting;
    run();
  }).observe(canvas);
  document.addEventListener('visibilitychange', run);
  new ResizeObserver(draw).observe(canvas);
  window.addEventListener('beforeprint', draw); // in the light page's colours
  relabel();
  draw();
}
