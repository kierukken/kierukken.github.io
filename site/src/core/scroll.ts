import Lenis from 'lenis';
import { gsap } from 'gsap';
import { prefersReducedMotion } from './motion.ts';

let velocityFn: () => number = () => 0;

/** Signed scroll velocity in px/s (+ = down). 0 until initScroll runs. */
export function getVelocity(): number {
  return velocityFn();
}

const MIN_DT_MS = 4;
const IDLE_MS = 100;
const SMOOTH = 0.5;

/** Pure px/s velocity from (scrollY, time) samples; independent of sample spacing. */
export function createVelocityTracker(now: number, y = 0): {
  sample(y: number, t: number): void;
  value(t: number): number;
} {
  let lastY = y;
  let lastT = now;
  let lastMoveT = now;
  let v = 0;
  return {
    sample(y, t) {
      const dt = t - lastT;
      if (dt < MIN_DT_MS) return; // too small: accumulate into the next sample
      if (t - lastMoveT > IDLE_MS) {
        // after a pause: drop stale smoothing and re-baseline so the gap isn't one slow move
        if (y !== lastY) lastMoveT = t;
        v = 0;
        lastY = y;
        lastT = t;
        return;
      }
      const inst = ((y - lastY) / dt) * 1000;
      v = v * (1 - SMOOTH) + inst * SMOOTH;
      if (y !== lastY) lastMoveT = t;
      lastY = y;
      lastT = t;
    },
    value(t) {
      return t - lastMoveT > IDLE_MS ? 0 : v;
    },
  };
}

/** Smooth scroll via Lenis + GSAP ticker when motion is allowed; native scroll otherwise. */
export function initScroll(): { velocity(): number; lenis: Lenis | null } {
  const tracker = createVelocityTracker(performance.now(), window.scrollY);
  velocityFn = () => {
    const t = performance.now();
    tracker.sample(window.scrollY, t);
    return tracker.value(t);
  };
  let lenis: Lenis | null = null;
  if (!prefersReducedMotion()) {
    lenis = new Lenis({ autoRaf: false });
    const l = lenis;
    gsap.ticker.add((t) => l.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }
  return { velocity: getVelocity, lenis };
}
