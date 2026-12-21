# Portfolio Plan 2: Diffusion Intro and Sampled Name — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Open the site with a dot grid that denoises into a rough portrait of Charlie (perm, square glasses) with the name under it; the name's dots glide up to the heading, whose letters are then sampled one by one into real type, running straight into the hero tagline.

**Architecture:** Pure modules (opening mode, noise schedule, dot targets, letter plan) are unit-tested. Two thin renderers consume them: a raw-WebGL points canvas and a DOM name layer. `opening.ts` owns the clock and is the only thing `main.ts` talks to. The existing director already holds the page's queue until the hero lines are written, so it needs no change.

**Tech Stack:** Existing stack (Vite 8, TypeScript, Vitest + jsdom, Playwright). Raw WebGL1; no new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-21-portfolio-design.md` §7.1, §7.2, §7.4 rules 4, 6, 7.

**Series:** Plan 2 of 4.

## Revision: portrait intro (Charlie, at the build handoff)

Where this section and a task disagree, this section wins.

- The source image is `introImage()`: a drawn portrait (`portrait.ts`) centred on screen, name centred beneath it at the heading's own size.
- `OPENING = { steps: 50, denoiseMs: 1600, holdMs: 200, glideMs: 350, nameAtMs: 2050, letterGapMs: 65, letterMs: 250, flickers: 5, heroLeadMs: 500 }` (trimmed after measuring 6.1 s with slow fonts). Hero cue at 2385 ms; the intro ends at 2885 ms, so its cap becomes 3000 ms. The 6000 ms hero limit stands.
- From 1800 ms the portrait's dots dissolve while the name's dots glide to the real heading (one translation for all letters).
- A letter's dots fade as its sampling starts (`onSample`, replacing `onLock`), so guesses never pile up on dots.
- Grid gap 5 px (4 px on phones), so the glasses and curls read.
- A tab opened in the background waits and plays when first shown; one hidden mid-intro finishes at once.

## Decisions made here

| Decision | Why |
|---|---|
| The three parts overlap: dots 0–1800 ms, letters 1600–2435 ms, hero from 2235 ms | Played end to end they would miss the 6 s budget with slow fonts |
| The name stays "Charlie Qiu", not capitals | It is what the prototype shows, and capitals would overflow the text column at this size |
| Any scroll, key, tap or resize finishes dots **and** name together, then the hero plays | They are one continuous moment (§7.1) |
| The intro is skipped if the name is off-screen at load (restored scroll position) | Otherwise the reader waits for something they can't see |

## Global Constraints

- Colours: bg `#050505`, ink `#E9E7E2`, dim `#8A8A86`, faint `#2E2E2C`, pencil `#6C6C69`, accent `#FFB000`. In this plan the accent is ONLY for a letter's winning probability bar. Dots are ink. No gradients.
- Name in Playfair (`'Playfair Variable'`), `font-stretch: 87.5%`, weight 900. Labels in JetBrains Mono, tabular numerals, at least 14 px below 820 px.
- Intro ≤ 2500 ms including the letters. Label reads `step 12/50`; 50 steps. Corner label on the name reads `temperature 0.7`.
- Hero text final within 6000 ms of navigation on a first load, also with webfonts 600 ms late. Return visits: 4500 ms.
- Intro plays once per browser session (`sessionStorage`); later loads start at the name. A URL anchor, "Skip to output" and `prefers-reduced-motion` render the name instantly with no intro.
- The name is real text in the `<h1>` before JS runs; its accessible name and copied text are exactly `Charlie Qiu` at every moment.
- Dot targets come from one source image, so a photo can replace the name later without touching the renderer.
- Phone breakpoint: below 820 px. Commits carry no AI attribution trailers. The root `index.html` test page and Pages settings are not touched.

## Review Focus

1. **WebGL missing or its context lost mid-intro:** the name still appears and the hero still plays. Pinned in Task 4.
2. **Main script fails or is very slow to load:** the name must not stay hidden. Pinned in Task 1 (failsafe).
3. **Tab opened in the background:** everything is final when the reader switches to it, not stuck at step 3. Pinned in Task 5.
4. **`sessionStorage` blocked (strict privacy settings):** the page works; the intro just plays each time. Pinned in Task 1.
5. **Keyboard user pressing Tab during the intro:** the intro ends and focus still moves to the first link. Pinned in Task 5.

## File Structure

| File | Responsibility |
|---|---|
| `site/src/intro/mode.ts` | Which opening to play; the once-per-session flag |
| `site/src/intro/timing.ts` | Every opening duration |
| `site/src/intro/letters.ts` | Pure letter plan: order, candidates, probabilities, flicker frames |
| `site/src/intro/nameSampler.ts` | DOM name layer driven by the letter plan |
| `site/src/intro/denoise.ts` | Pure noise schedule and dot values |
| `site/src/intro/source.ts` | Dot grid, name image, image → dot targets |
| `site/src/intro/dotField.ts` | WebGL points renderer |
| `site/src/intro/opening.ts` | Clock: dots → letters → hero cue; finish on input |
| `site/src/styles/intro.css` | Canvas, labels, probability bars, hidden-until-ready rule |

---

### Task 1: Opening mode and no flash of the finished name

**Files:**
- Create: `site/src/intro/mode.ts`, `site/src/styles/intro.css`
- Modify: `site/index.html` (inline head script)
- Test: `tests/unit/introMode.test.ts`, `tests/e2e/intro.spec.ts`

**Interfaces:**
- Produces:
  - `type OpeningMode = 'full' | 'name' | 'none'`
  - `openingMode(c: { reduced: boolean; skipped: boolean; hash: string; hidden: boolean; nameVisible: boolean; seen: boolean }): OpeningMode`
  - `introSeen(): boolean`, `markIntroSeen(): void` (key `intro-seen`, value `1`)
  - Class `opening-pending` on `<html>`: hides the `h1` text visually only (`color: transparent`), so it stays accessible.

- [ ] **Step 1: Write failing unit tests**

```ts
const base = { reduced: false, skipped: false, hash: '', hidden: false, nameVisible: true, seen: false };
test('first load plays everything; later loads start at the name', () => {
  expect(openingMode(base)).toBe('full');
  expect(openingMode({ ...base, seen: true })).toBe('name');
});
test.each([{ reduced: true }, { skipped: true }, { hash: '#about' }, { hidden: true }, { nameVisible: false }])(
  '%o renders the name at once', (o) => expect(openingMode({ ...base, ...o })).toBe('none'));
test('blocked sessionStorage reads as not seen and never throws', () => {
  vi.stubGlobal('sessionStorage', { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } });
  expect(introSeen()).toBe(false);
  expect(() => markIntroSeen()).not.toThrow();
});
```

- [ ] **Step 2: Run — FAIL** (`npx vitest run tests/unit/introMode.test.ts`): module not found.
- [ ] **Step 3: Implement `mode.ts`.** `hash` counts when longer than `#`.
- [ ] **Step 4: Run — PASS.**
- [ ] **Step 5: Write failing e2e test** (`intro.spec.ts`): abort requests to `**/src/main.ts`, go to `/`, and expect the `h1` computed colour to become `rgb(233, 231, 226)` within 4000 ms.

```ts
test('the name still shows if the script never loads', async ({ page }) => {
  await page.route('**/src/main.ts', (r) => r.abort());
  await page.goto('/');
  await expect(page.locator('html')).toHaveClass(/opening-pending/);
  await expect(page.locator('h1')).toHaveCSS('color', 'rgb(233, 231, 226)', { timeout: 4000 });
});
```

- [ ] **Step 6: Run — FAIL**, then add the inline head script: add `opening-pending` to `<html>` unless reduced motion is preferred or the URL has a hash; remove it after 3000 ms as a failsafe. The hiding rule goes in a `<style>` in the head, since `intro.css` arrives with the script.
- [ ] **Step 7: Run — PASS**, then commit: `"Decide the opening per visit; keep the name from flashing"`.

---

### Task 2: Name sampled letter by letter

**Files:**
- Create: `site/src/intro/timing.ts`, `site/src/intro/letters.ts`, `site/src/intro/nameSampler.ts`
- Modify: `site/src/styles/intro.css`
- Test: `tests/unit/letters.test.ts`, `tests/unit/nameSampler.test.ts`

**Interfaces:**
- Consumes: `createRng(seed)` from `core/rng.ts`.
- Produces:
  - `OPENING = { steps: 50, denoiseMs: 1800, nameAtMs: 1600, letterGapMs: 65, letterMs: 250, flickers: 5, heroLeadMs: 200 } as const` and `nameDurationMs(letters: number): number`
  - `type LetterPlan = { char: string; index: number; at: number; frames: string[]; candidates: { char: string; p: number }[] }` (`index` is the position in the text, spaces included)
  - `planLetters(text: string, rng: () => number): LetterPlan[]`
  - `class NameSampler { constructor(el: HTMLElement, opts: { seed: number }); readonly letters: LetterPlan[]; play(): Promise<void>; complete(): void; onLock(cb: (letter: number) => void): void }` (`letter` indexes `letters`; `play` resolves when the last letter locks)

- [ ] **Step 1: Write failing tests**

```ts
const plan = planLetters('Charlie Qiu', createRng(3));
test('samples the ten letters in order, skipping the space', () => {
  expect(plan.map((l) => l.char).join('')).toBe('CharlieQiu');
  expect(plan.map((l) => l.at)).toEqual(Array.from({ length: 10 }, (_, i) => i * 65));
});
test('each letter flickers through other characters and locks on the argmax', () => {
  for (const l of plan) {
    expect(l.frames).toHaveLength(5);
    expect(l.frames.at(-1)).toBe(l.char);
    expect(l.frames.slice(0, -1)).not.toContain(l.char);
    expect(l.candidates).toHaveLength(3);
    expect(l.candidates[0].char).toBe(l.char);
    expect(l.candidates[0].p).toBeGreaterThanOrEqual(0.45);
    expect(l.candidates[0].p).toBeLessThanOrEqual(0.85);
    expect(l.candidates[1].p).toBeLessThan(l.candidates[0].p);
    expect(l.candidates.reduce((a, c) => a + c.p, 0)).toBeLessThanOrEqual(1);
  }
});
test('dots and letters together fit the intro budget', () => {
  expect(nameDurationMs(10)).toBe(835);
  expect(OPENING.nameAtMs + nameDurationMs(10)).toBeLessThanOrEqual(2500);
});
```

`nameSampler.test.ts`, with fake timers and an `<h1>Charlie Qiu</h1>`:
  - before, during and after `play()`, `.sr-text` is exactly `Charlie Qiu`, and every other child of the `h1` is `aria-hidden`;
  - after 835 ms `.name-layer` text is `Charlie Qiu`, no `.name-bars` remain, and `onLock` fired 0…9 in order;
  - `complete()` at 300 ms gives the same final DOM, resolves the `play()` promise, and no later timer changes it;
  - `complete()` before `play()`, and twice in a row, is safe, and a later `play()` resolves at once.

- [ ] **Step 2: Run — FAIL.**
- [ ] **Step 3: Implement.** Follow `SpecLine`'s structure: `.sr-text`, an invisible sizer that reserves the layout, and an `aria-hidden` layer. While playing, each letter is a span positioned at its glyph's rectangle, read from the sizer with a `Range`, so kerning is right and nothing shifts. On finish the layer is replaced by plain text and becomes the selectable copy. Frame length is `letterMs / flickers`. Bars: three 2 px bars above the active letter, width proportional to `p`, pencil while sampling; the winner turns accent on lock and fades over 200 ms. `temperature 0.7` sits at the top-right corner of the name, dim, and stays after finishing.
- [ ] **Step 4: Run — PASS**, then commit: `"Sample the name letter by letter"`.

---

### Task 3: Noise schedule and dot targets

**Files:**
- Create: `site/src/intro/denoise.ts`, `site/src/intro/source.ts`
- Test: `tests/unit/denoise.test.ts`, `tests/unit/introSource.test.ts`

**Interfaces:**
- Consumes: `OPENING`, `createRng`.
- Produces:
  - `stepAt(ms: number): number` (0…50), `alphaBar(step: number): number`, `dotValue(target: number, noise: number, abar: number): number` (clamped 0…1)
  - `type Grid = { cols: number; rows: number; gap: number }`, `makeGrid(w: number, h: number): Grid` (gap 6 px; 4 px when `w < 820`)
  - `type Pixels = { width: number; height: number; data: Uint8ClampedArray }`
  - `sampleTargets(px: Pixels, grid: Grid): Float32Array` — mean alpha of the pixels in each cell, 0…1
  - `letterOf(grid: Grid, rects: { left: number; right: number; top: number; bottom: number }[]): Float32Array` — index of the letter whose rectangle holds the dot, else −1
  - `nameImage(el: HTMLElement, w: number, h: number): { px: Pixels; rects: DOMRect[] } | null` (null without a 2D context)

- [ ] **Step 1: Write failing tests**

```ts
test('50 steps across the denoise, then it holds', () => {
  expect(stepAt(-10)).toBe(0); expect(stepAt(900)).toBe(25);
  expect(stepAt(1800)).toBe(50); expect(stepAt(9000)).toBe(50);
});
test('starts as noise, ends exactly on the image, and only ever gets cleaner', () => {
  expect(alphaBar(0)).toBeLessThan(0.01);
  expect(alphaBar(50)).toBe(1);
  for (let s = 1; s <= 50; s++) expect(alphaBar(s)).toBeGreaterThan(alphaBar(s - 1));
  expect(dotValue(0.8, 0.1, 1)).toBeCloseTo(0.8);
  expect(dotValue(0, 1, 1)).toBe(0);
});
test('targets are the mean coverage of each cell', () => {
  // 12×6 px, gap 6: left cell opaque, right cell half covered
  const data = new Uint8ClampedArray(12 * 6 * 4);
  for (let y = 0; y < 6; y++) for (let x = 0; x < 9; x++) data[(y * 12 + x) * 4 + 3] = 255;
  expect([...sampleTargets({ width: 12, height: 6, data }, { cols: 2, rows: 1, gap: 6 })]).toEqual([1, 0.5]);
});
test('grid is finer on phones', () => {
  expect(makeGrid(1440, 900)).toEqual({ cols: 240, rows: 150, gap: 6 });
  expect(makeGrid(390, 844).gap).toBe(4);
});
test('dots know their letter', () => {
  const r = [{ left: 0, right: 6, top: 0, bottom: 6 }];
  expect([...letterOf({ cols: 2, rows: 1, gap: 6 }, r)]).toEqual([0, -1]);
});
```

- [ ] **Step 2: Run — FAIL.**
- [ ] **Step 3: Implement.** `alphaBar` is the cosine schedule `cos²((1 − step/50) · π/2 · 0.98)`, with step 50 pinned to 1. `dotValue` is `√ā · target + √(1 − ā) · noise`. `nameImage` draws each letter at its DOM rectangle, scaled horizontally to that rectangle's width: canvas text has no reliable `font-stretch` across browsers, and this keeps the dots under the real glyphs.
- [ ] **Step 4: Run — PASS**, then commit: `"Add the denoise schedule and dot targets from a source image"`.

---

### Task 4: WebGL dots and the opening clock

**Files:**
- Create: `site/src/intro/dotField.ts`, `site/src/intro/opening.ts`
- Modify: `site/src/styles/intro.css`
- Test: `tests/unit/opening.test.ts`

**Interfaces:**
- Consumes: everything Tasks 2 and 3 produce; `onSkip` from `core/skip.ts`.
- Produces:
  - `interface Dots { draw(step: number, now: number): void; resolveLetter(i: number, now: number): void; destroy(): void }`
  - `createDotField(d: { grid: Grid; targets: Float32Array; letters: Float32Array; seed: number; onLost: () => void }): Dots | null` (null when WebGL or shader setup fails)
  - `playOpening(o: { mode: OpeningMode; name: Pick<NameSampler, 'letters' | 'play' | 'complete' | 'onLock'>; makeDots: (onLost: () => void) => Dots | null }): { heroCue: Promise<void>; finish(): void }`

- [ ] **Step 1: Write failing tests** with fake timers, a fake `name` and fake dots:
  - mode `none`: `complete()` called at once, `makeDots` never called, `heroCue` already resolved;
  - mode `name`: `makeDots` never called, `play()` called at 0 ms, `heroCue` resolves at 635 ms;
  - mode `full`: `play()` not yet called at 1599 ms, called at 1600; `heroCue` pending at 2234 ms, resolved at 2235; dots destroyed once the last letter has resolved;
  - each `onLock(i)` calls `resolveLetter(i, …)`;
  - `makeDots` returning null: behaves exactly like mode `name`;
  - `onLost()` at 500 ms: `play()` starts at once and `heroCue` still resolves;
  - each of `wheel`, `touchstart`, `pointerdown`, `keydown`, `scroll`, `resize`, `visibilitychange` to hidden, and `triggerSkip()` at 500 ms: `complete()` called, dots destroyed, `heroCue` resolved, and all listeners removed;
  - `finish()` twice is safe.
- [ ] **Step 2: Run — FAIL.**
- [ ] **Step 3: Implement `opening.ts`.** Input listeners are passive and never call `preventDefault`, so the scroll or key still does its normal job. `opening-pending` is removed as soon as the opening takes over the name. While dots are up `<html>` has class `intro-on`, which holds `.rail` at opacity 0 and fades it in over 300 ms afterwards.
- [ ] **Step 4: Implement `dotField.ts`.** One `gl.POINTS` draw call on a fixed, full-window, `aria-hidden` canvas with `pointer-events: none`, below the buttons; device pixel ratio capped at 2. Per-dot attributes: position, target, noise, letter. The vertex shader mirrors `dotValue`; value drives both point size (0 to the grid gap) and alpha. Noise is re-drawn slightly each step so it shimmers. A resolved letter's dots shrink to zero over 200 ms. The `step 12/50` label is a DOM element at the top left, 24 px in, mono and dim. `destroy()` removes canvas and label and releases the context.
- [ ] **Step 5: Run — PASS**, plus `npx tsc --noEmit`, then commit: `"Denoise a dot field into the name"`.

---

### Task 5: Wire it in and verify

**Files:**
- Modify: `site/src/main.ts`, `tests/e2e/decode.spec.ts`, `tests/e2e/screens.spec.ts`, `tests/e2e/smoke.spec.ts`
- Create: `tests/e2e/helpers.ts`
- Test: `tests/e2e/intro.spec.ts`

**Interfaces:**
- Consumes: `openingMode`, `introSeen`, `markIntroSeen`, `NameSampler`, `playOpening`, `createDotField`, `nameImage`, `makeGrid`, `sampleTargets`, `letterOf`.
- Produces: `returningVisitor(page: Page): Promise<void>` in `helpers.ts` (init script setting `intro-seen`).

- [ ] **Step 1: Write failing e2e tests** (desktop and mobile)
  - `first load`: `.intro-canvas` appears, the label matches `/^step \d+\/50$/`, then the canvas is gone and `h1 .name-layer` is `Charlie Qiu`, all within 3500 ms of navigation;
  - `hero text is final within 6000 ms on a first load`, with normal fonts and with fonts 600 ms late: `heroBudget` gains a limit argument;
  - `return visit`: reload in the same tab, no `.intro-canvas` ever appears, hero text final within 4500 ms;
  - `/#next`, and reduced motion: no canvas, the name complete at once;
  - `wheel during the intro`: canvas gone within 100 ms, the name complete, and the page has scrolled;
  - `Tab during the intro`: canvas gone, and the focused element is the `About` link;
  - `opened in the background`: with `document.hidden` stubbed true, name and hero are final when shown;
  - `the name does not move`: the `h1` bounding box is identical during the intro and after it;
  - `no WebGL`: with `HTMLCanvasElement.prototype.getContext` stubbed to return null for `webgl`, the name and hero complete.
- [ ] **Step 2: Run — FAIL.**
- [ ] **Step 3: Wire `main.ts`.** Build the `NameSampler` with the other lines, before the font wait. After fonts, compute the mode, call `markIntroSeen()` when it is `full`, then `playOpening`. Hero lines start on `heroCue` instead of immediately; the director is created right away and keeps holding the queue.
- [ ] **Step 4: Move existing tests that aren't about the intro to `returningVisitor`**, keeping every assertion. Their hero limit becomes 4500 ms, since the name now comes first.
- [ ] **Step 5: Run everything — PASS:** `npx vitest run`, `npx tsc --noEmit`, `npm run build`, and the full Playwright suite on both projects.
- [ ] **Step 6: Look at it.** Add screenshots to `screens.spec.ts` at steps 5, 25 and 45, mid-letters, and settled, on both sizes. Check that the name reads in the dots by step 45, dots line up under the letters, labels clear the buttons, and the accent appears only on winning bars. Fix and re-run until clean.
- [ ] **Step 7: Frame rate.** Sample `requestAnimationFrame` over the denoise on desktop. Record the average in the commit message; investigate below 55 fps.
- [ ] **Step 8: Commit** — `"Open with the diffusion intro and sampled name"`.

---

## After Plan 2

Charlie watches the opening on desktop and at phone size before Plan 3 is written. Changes to feel go into `intro/timing.ts`.
