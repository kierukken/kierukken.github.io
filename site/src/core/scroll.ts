import Lenis from 'lenis';
import { gsap } from 'gsap';
import { prefersReducedMotion } from './motion.ts';

let velocityFn: () => number = () => 0;

/** Signed scroll velocity in px/s (+ = down). 0 until initScroll runs. */
export function getVelocity(): number {
  return velocityFn();
}

/** Smooth scroll via Lenis + GSAP ticker when motion is allowed; native scroll otherwise. */
export function initScroll(): { velocity(): number; lenis: Lenis | null } {
  if (!prefersReducedMotion()) {
    const lenis = new Lenis({ autoRaf: false });
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
    velocityFn = () => lenis.velocity * 60; // lenis reports px per frame at ~60fps
    return { velocity: getVelocity, lenis };
  }
  let lastY = window.scrollY;
  let lastT = performance.now();
  let v = 0;
  window.addEventListener(
    'scroll',
    () => {
      const now = performance.now();
      const dt = now - lastT;
      if (dt > 0) v = ((window.scrollY - lastY) / dt) * 1000;
      lastY = window.scrollY;
      lastT = now;
    },
    { passive: true },
  );
  // decay to 0 when scrolling stops
  setInterval(() => {
    if (performance.now() - lastT > 100) v = 0;
  }, 100);
  velocityFn = () => v;
  return { velocity: getVelocity, lenis: null };
}
