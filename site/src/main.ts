import '@fontsource-variable/playfair/standard.css';
import '@fontsource-variable/jetbrains-mono';
import './styles/tokens.css';
import './styles/base.css';
import './styles/net.css';
import './styles/spec.css';
import { isSkipped, onSkip } from './core/skip.ts';
import { prefersReducedMotion } from './core/motion.ts';
import { SCRIPTS } from './spec/scripts.ts';
import { SpecLine } from './spec/specLine.ts';

function initSpec(): void {
  const lines: { line: SpecLine; el: HTMLElement }[] = [];
  document.querySelectorAll<HTMLElement>('[data-spec]').forEach((el) => {
    const script = SCRIPTS[el.dataset.spec ?? ''];
    if (!script) throw new Error(`No speculative script for data-spec="${el.dataset.spec}"`);
    if (import.meta.env.DEV && (el.textContent ?? '').trim() !== script.final) {
      throw new Error(`data-spec="${script.id}" text differs from its script: "${el.textContent}" vs "${script.final}"`);
    }
    lines.push({ line: new SpecLine(el, script), el });
  });

  const instant = isSkipped() || prefersReducedMotion() || typeof IntersectionObserver !== 'function';
  onSkip(() => lines.forEach((l) => l.line.complete()));
  if (instant) {
    lines.forEach((l) => l.line.complete());
    return;
  }

  const hero = lines.filter((l) => l.el.classList.contains('hero-line'));
  void hero.reduce((p, l) => p.then(() => l.line.play()), Promise.resolve());

  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        io.unobserve(e.target);
        lines.find((l) => l.el === e.target)?.line.play();
      }
    },
    { rootMargin: '0px 0px -33% 0px' },
  );
  lines.filter((l) => !l.el.classList.contains('hero-line')).forEach((l) => io.observe(l.el));
}

initSpec();
