import { OPENING } from './timing.ts';

/** Diffusion step (0..50) at `ms` into the opening. */
export function stepAt(ms: number): number {
  return Math.max(0, Math.min(OPENING.steps, Math.floor((ms / OPENING.denoiseMs) * OPENING.steps)));
}

/** Cosine schedule: how much of the image is there at a step. 0 = all noise, 1 = the image. */
export function alphaBar(step: number): number {
  if (step >= OPENING.steps) return 1;
  return Math.cos((1 - step / OPENING.steps) * (Math.PI / 2) * 0.98) ** 2;
}

/** x_t = √ā·x₀ + √(1−ā)·ε, clamped. The dot shader does the same sum. */
export function dotValue(target: number, noise: number, abar: number): number {
  return Math.max(0, Math.min(1, Math.sqrt(abar) * target + Math.sqrt(1 - abar) * noise));
}
