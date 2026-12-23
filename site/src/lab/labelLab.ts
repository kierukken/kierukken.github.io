import dataUrl from '../assets/label-lab.bin?url';
import { createLab, GROUPS, parseLabData, type LabResult } from './confidentLearning.ts';

/** Furthest the slider goes either way, in percentage points. */
export const REACH = 15;
/** Start loading once the chart is this close to the screen. */
const NEAR = '200px';

type Run = (shift: number) => LabResult;

export async function loadLab(url: string = dataUrl): Promise<Run> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Label Lab data: ${res.status}`);
  let bytes = new Uint8Array(await res.arrayBuffer());
  // The file is gzipped. A server that also labels it as gzip has it unpacked by the browser already.
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
    const unpacked = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    bytes = new Uint8Array(await new Response(unpacked).arrayBuffer());
  }
  return createLab(parseLabData(bytes));
}

const points = (v: number) => `${Math.abs(v)} point${Math.abs(v) === 1 ? '' : 's'}`;

/**
 * Turns the published chart into one that can be re-run. The table in the page is the published result
 * and stays as it is until the slider moves; if anything here fails, it simply remains.
 */
export function mountLabelLab(figure: HTMLElement, load: () => Promise<Run> = loadLab): void {
  const rows = GROUPS.map((name) => {
    const row = [...figure.querySelectorAll('tr')].find((r) => r.querySelector('th')?.textContent === name);
    const bar = row?.querySelector<HTMLElement>('.bar-row');
    const pct = row?.querySelector<HTMLElement>('.pct');
    if (!bar || !pct) throw new Error(`Label Lab: no row for ${name}`);
    return { bar, pct, published: { v: bar.style.getPropertyValue('--v'), text: pct.textContent } };
  });

  const lab = document.createElement('div');
  lab.className = 'lab';
  lab.innerHTML = `
    <label for="lab-slider">How sure must the model be to flag a label?</label>
    <input id="lab-slider" type="range" min="${-REACH}" max="${REACH}" step="1" value="0" aria-describedby="lab-about" />
    <div class="lab-ends" aria-hidden="true"><span>more flags</span><span>fewer flags</span></div>
    <div class="lab-state"><p></p><button type="button" disabled>Reset</button></div>`;
  const about = document.createElement('p');
  about.id = 'lab-about';
  about.className = 'lab-about';
  about.textContent =
    "The slider re-runs Confident Learning in your browser on the model's saved predictions for all 19,229 posts. The highest and lowest groups stay the same at every setting.";
  figure.prepend(lab);
  figure.querySelector('figcaption')!.prepend(about);
  const slider = lab.querySelector('input')!;
  const state = lab.querySelector('p')!;
  const reset = lab.querySelector('button')!;

  let run: Run | null = null;
  let failed = false;
  let loading = false;

  /** Shows the slider's setting; the published one is put back exactly as the page had it. */
  function show(): void {
    const v = Number(slider.value);
    const exploring = v !== 0 && run !== null;
    figure.classList.toggle('is-exploring', exploring);
    reset.disabled = v === 0;
    if (!exploring) {
      for (const { bar, pct, published } of rows) {
        bar.style.setProperty('--v', published.v);
        pct.textContent = published.text;
      }
      state.textContent = failed
        ? "The live version didn't load. This is the published result."
        : v === 0
          ? 'Published result'
          : 'Loading the predictions…';
      slider.setAttribute('aria-valuetext', state.textContent);
      return;
    }
    const result = run!(v / 100);
    result.groups.forEach((g, i) => {
      const share = (100 * g.flagged) / g.posts;
      rows[i].bar.style.setProperty('--v', share.toFixed(2));
      const text = `${Math.round(share)}%`;
      if (rows[i].pct.textContent !== text) rows[i].pct.textContent = text;
    });
    state.textContent = `Exploring: ${points(v)} ${v > 0 ? 'surer' : 'less sure'}, ${result.flagged.toLocaleString('en')} posts flagged`;
    slider.setAttribute('aria-valuetext', state.textContent);
  }

  async function start(): Promise<void> {
    if (loading) return;
    loading = true;
    try {
      run = await load();
    } catch (e) {
      console.warn(e);
      failed = true;
      slider.value = '0';
      slider.disabled = true;
    }
    show();
  }

  // At most one run per frame, always for the latest position.
  let frame = 0;
  slider.addEventListener('input', () => {
    void start();
    frame ||= requestAnimationFrame(() => {
      frame = 0;
      show();
    });
  });
  reset.addEventListener('click', () => {
    slider.value = '0';
    slider.focus(); // the button is about to be disabled, which would drop the focus
    show();
  });
  for (const { bar, published } of rows) bar.style.setProperty('--published', published.v);
  show();

  if (typeof IntersectionObserver === 'undefined') return void start();
  const near = new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      near.disconnect();
      void start();
    },
    { rootMargin: NEAR },
  );
  near.observe(figure);
}
