/** Two ways to write one sentence: a word per big-model step, or with a small model guessing ahead. */

/** Words the small model guesses at a time. */
export const AHEAD = 4;
/** Scripted wrong guesses, by word position. The page says they are scripted. */
export const SLIPS: Readonly<Record<number, string>> = { 6: 'good', 15: 'more.' };
const BIG_MS = 520;
const SMALL_MS = 90;
const STRUCK_MS = 330;

/** One big-model step: guesses for [from, to), of which those before `ok` are right. The step also writes word `ok`. */
export type Pass = { from: number; to: number; ok: number };

/** Every step speculative decoding takes to write `words` words when the guesses in `wrong` miss. */
export function planPasses(words: number, wrong: ReadonlySet<number>): Pass[] {
  const passes: Pass[] = [];
  for (let from = 0; from < words; ) {
    const to = Math.min(words, from + AHEAD);
    let ok = from;
    while (ok < to && !wrong.has(ok)) ok++;
    passes.push({ from, to, ok });
    from = ok + 1;
  }
  return passes;
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** The finished race is already in the page; this adds the button that runs it. */
export function mountRace(host: HTMLElement): void {
  const [slow, fast] = [...host.querySelectorAll<HTMLElement>('.race-text')];
  const [slowSteps, fastSteps] = [...host.querySelectorAll<HTMLElement>('.race-steps b')];
  const words = slow.textContent!.trim().split(/\s+/);
  const passes = planPasses(words.length, new Set(Object.keys(SLIPS).map(Number)));
  const spans = (p: HTMLElement) => {
    const made = words.map((w) => Object.assign(document.createElement('span'), { textContent: w }));
    p.replaceChildren(...made.flatMap((s) => [s, ' ']));
    return made;
  };
  const a = spans(slow);
  const b = spans(fast);
  const finish = () => {
    slowSteps.textContent = String(words.length);
    fastSteps.textContent = String(passes.length);
    for (const s of a) s.className = '';
    b.forEach((s, i) => {
      s.textContent = words[i];
      s.className = i in SLIPS ? 'fixed' : '';
    });
  };

  async function runSlow(): Promise<void> {
    for (const [i, s] of a.entries()) {
      await wait(BIG_MS);
      s.className = '';
      slowSteps.textContent = String(i + 1);
    }
  }
  async function runFast(): Promise<void> {
    for (const [n, { from, to, ok }] of passes.entries()) {
      for (let i = from; i < to; i++) {
        await wait(SMALL_MS);
        b[i].textContent = SLIPS[i] ?? words[i];
        b[i].className = 'guess';
      }
      await wait(BIG_MS);
      fastSteps.textContent = String(n + 1);
      for (let i = from; i < ok; i++) b[i].className = '';
      if (ok < to) {
        b[ok].className = 'miss';
        for (let i = ok + 1; i < to; i++) b[i].className = 'unwritten';
        await wait(STRUCK_MS);
      }
      if (ok < words.length) {
        b[ok].textContent = words[ok];
        b[ok].className = ok < to ? 'fixed' : '';
      }
    }
  }

  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'Race them';
  button.addEventListener('click', async () => {
    if (button.getAttribute('aria-disabled') === 'true') return;
    button.setAttribute('aria-disabled', 'true'); // not `disabled`: that would drop the keyboard's place
    for (const s of [...a, ...b]) s.className = 'unwritten';
    slowSteps.textContent = fastSteps.textContent = '0';
    await Promise.all([runSlow(), runFast()]);
    finish();
    button.removeAttribute('aria-disabled');
    button.textContent = 'Race again';
  });
  finish();
  host.querySelector('.race-note')!.before(button);
}
