# Portfolio Plan 1: Foundation, Speculative-Decoding Hero, Scroll-Decoded Body — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stand up the site's build and visual system, then build the two make-or-break interactions: the speculative-decoding hero/headings and the scroll-driven body decode (token boxes, rejections, forward-pass net panel, attention arcs, scroll rules, skip and reduced motion).

**Architecture:** A Vite + TypeScript static site rooted in `site/`. Content is real HTML; a build-time Vite plugin attaches BPE token splits to every `[data-decode]` paragraph. At runtime, pure modules (scheduling, attention, candidates, forward pass, timelines, scroll decisions) are unit-tested; thin DOM/canvas renderers consume them and are checked with Playwright at desktop and mobile widths.

**Tech Stack:** Vite 8, TypeScript, Vitest + jsdom, Playwright, GSAP 3 (ScrollTrigger), Lenis, js-tiktoken (build time only), node-html-parser (build time only), `@fontsource-variable/playfair`, `@fontsource-variable/jetbrains-mono`.

**Spec:** `docs/superpowers/specs/2026-12-21-portfolio-design.md`

**Series:** Plan 1 of 4. Plan 2: intro denoise + name sampling. Plan 3: projects map, sketch transitions, project sections, experience, skills. Plan 4: 2.5D dive, contact, easter egg, Pages deploy via Actions. Each is written after the previous one ships.

## Global Constraints

- Colours: bg `#050505`, ink `#E9E7E2`, dim `#8A8A86`, faint `#2E2E2C`, pencil `#6C6C69` / dashed `#4A4A47`, accent `#FFB000`. Accent ONLY for accepted tokens, winning probability, attention arcs/heads, current-token box, active HUD values. No gradients.
- Display face: Playfair (`'Playfair Variable'`), `font-stretch: 87.5%`, weight 900, `font-optical-sizing: auto`, for name, hero display text and section headings only. Everything else: JetBrains Mono (`'JetBrains Mono Variable'`), tabular numerals in HUDs.
- Background texture: 9 px dot grid. 1 px linework.
- Honesty: all HUD numbers scripted; acceptance 2–4 of k=4; speedup 2–3×; labels generic (`draft 125M · target 7B · k=4`). Never say or imply the draft model is Charlie's distilled student.
- Story corrections only on hero and headings, never body text.
- All text is real HTML in the DOM before JS runs; animation reveals it. Final rendered text must equal the source text exactly.
- `prefers-reduced-motion: reduce` and "Skip to output" render everything final instantly.
- Name and hero tagline readable within ~6 s of first load (this plan's hero budget: ≤ 2500 ms, leaving room for Plan 2's intro and name).
- Breakpoint for the right rail / mobile mode: 820 px.
- Commits carry no AI attribution trailers.
- The live site keeps serving the root `index.html` test page; this plan never touches it or the Pages settings.

## Review Focus

1. **Copy/paste and screen readers get exact text.** After any path (full decode, fast regen, skip, rewind-then-regen), the decode layer's text equals the source; no leftover struck words or doubled spaces (the mockup's `loss .` bug). Pinned in Task 5.
2. **Fast scroll, flick or anchor jump past a paragraph** leaves it fully written, never half-written. Pinned in Task 6.
3. **Window resize or phone rotation mid-generation** keeps arcs and boxes on their words. Pinned in Task 8 (geometry reads live rects at draw time).
4. **Background tab** (timers throttled) still ends with complete, exact text when the user returns. Pinned in Task 6 (`visibilitychange` re-evaluates).
5. **Skip pressed mid-rejection** (while a struck word is lingering) leaves no struck word behind. Pinned in Task 5 and checked end-to-end in Task 10.

---

### Task 1: Project scaffold, visual system, CI

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `playwright.config.ts`, `.github/workflows/ci.yml`
- Create: `site/index.html`, `site/src/main.ts`, `site/src/styles/tokens.css`, `site/src/styles/base.css`
- Modify: `.gitignore` (add `node_modules/`, `dist/`, `test-results/`, `playwright-report/`; keep `.superpowers/`)
- Test: `tests/e2e/smoke.spec.ts`

**Interfaces:**
- Produces: `npm run dev | build | test | e2e`. Layout classes `.page`, `.main-col`, `.rail` (rail present ≥ 820 px). CSS custom properties `--bg --ink --dim --faint --pencil --pencil-dash --acc --display --mono`.

- [ ] **Step 1: Init and install**

`npm init -y`; set `"type": "module"`; scripts: `dev: vite`, `build: vite build`, `test: vitest run`, `e2e: playwright test`. Install dev deps at the versions checked on 2026-12-21: `vite@8 typescript@7 vitest@5 jsdom@31 @playwright/test@1.66 js-tiktoken@1 node-html-parser@9`; deps: `gsap@3 lenis@1 @fontsource-variable/playfair@5 @fontsource-variable/jetbrains-mono@5`. Run `npx playwright install chromium`.

`vite.config.ts`: `root: 'site'`, `build.outDir: '../dist'`, `build.emptyOutDir: true`, vitest `environment: 'jsdom'`, `include: ['tests/unit/**/*.test.ts']`. `playwright.config.ts`: `webServer` runs `npm run dev -- --port 5180`, projects `desktop` (1440×900) and `mobile` (390×844, `isMobile: true`), testDir `tests/e2e`.

- [ ] **Step 2: Write the failing smoke test** (`tests/e2e/smoke.spec.ts`)

```ts
test('page renders with the visual system', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('h1')).toHaveText('Charlie Qiu');
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(bg).toBe('rgb(5, 5, 5)');
  const h1Font = await page.locator('h1').evaluate(el => getComputedStyle(el).fontFamily);
  expect(h1Font).toContain('Playfair Variable');
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.fonts.check('16px "JetBrains Mono Variable"'))).toBe(true);
});
```

- [ ] **Step 3: Run it — expect FAIL** (`npm run e2e -- smoke`).

- [ ] **Step 4: Build the shell**

`site/index.html`: `<html lang="en">`, title "Charlie Qiu", a `.page` grid (`.main-col` + `.rail`), a `<header class="hero">` with `<h1>Charlie Qiu</h1>` and two hero lines `<p class="hero-line" data-spec="hero-1">Charlie is an ML engineer.</p>` and `<p class="hero-line" data-spec="hero-2">Speaks English · 中文 (intermediate).</p>`, then `<section id="about"><h2 data-spec="about">About</h2>` with the two About paragraphs below, then `<section id="next">` with `<h2 data-spec="projects">Selected projects</h2>` and one paragraph (stand-in so scroll behaviour can be tested; Plan 3 replaces it). Body paragraphs carry `data-decode` and contain plain text only.

About copy (draft from the spec; Charlie approves later):
- "I'm a second-year Honours Specialization Computer Science student at Western University, minoring in Math. I work on machine learning and security: how models learn, where they fail, and how to make them smaller and more trustworthy."
- "Lately that means distilling a 7B model into a 125M student, cleaning noisy labels with confident learning in research with Dr. Milani, and predicting League of Legends games from the draft."
- Stand-in projects paragraph: "Below is a map of what I've built, grouped by how similar the projects are. The machine learning work clusters on the left; systems and products sit on the right."

`tokens.css`: the Global Constraints colours as custom properties; import `@fontsource-variable/playfair/standard.css` and `@fontsource-variable/jetbrains-mono` in `main.ts`. `base.css`: body bg/ink, mono 16px/1.8, dot-grid background (`radial-gradient` 1px dots on a 9px grid in `#141413`), `.main-col` max-width 68ch, `.rail` sticky `top: 12vh`, width 360px, hidden below 820px; headings in Playfair per constraints, h1 `clamp(56px, 9vw, 120px)`, h2 `clamp(36px, 5vw, 56px)`.

`.github/workflows/ci.yml`: on push and pull_request: checkout, setup-node 26, `npm ci`, `npm test`, `npm run build`.

- [ ] **Step 5: Run it — expect PASS** on both projects. `npm run build` succeeds.
- [ ] **Step 6: Commit** — `git add` the files above; `git commit -m "Scaffold Vite site with visual system and CI"`.

---

### Task 2: Build-time tokenization plugin

**Files:**
- Create: `build/tokenize.ts`, `build/tokenizePlugin.ts`
- Modify: `vite.config.ts` (register plugin)
- Test: `tests/unit/tokenize.test.ts`

**Interfaces:**
- Produces: `tokenizeText(text: string): string[]` (cl100k_base via `js-tiktoken`'s `getEncoding`, each token decoded back to its string). `tokenizePlugin(): Plugin` — in `transformIndexHtml`, every element with `data-decode` gets `data-tokens` = JSON array of token strings. Runtime reads `JSON.parse(el.dataset.tokens!)`.

- [ ] **Step 1: Write failing tests**

```ts
test('tokens join back to the exact text', () => {
  const t = "Lately that means distilling a 7B model into a 125M student.";
  expect(tokenizeText(t).join('')).toBe(t);
});
test('splits are real BPE pieces, leading spaces attached', () => {
  const toks = tokenizeText('into a 125M student');
  expect(toks[0]).toBe('into');
  expect(toks.slice(1).every(s => s.startsWith(' ') || /^[0-9A-Za-z]/.test(s))).toBe(true);
  expect(toks.length).toBeGreaterThan(4);
});
test('plugin annotates data-decode paragraphs only', () => {
  const html = '<p data-decode>I build models.</p><p>plain</p>';
  const out = transformHtml(html);
  expect(out).toContain('data-tokens=');
  expect(out).toContain('<p>plain</p>');
});
test('non-ASCII and entities round-trip', () => {
  const out = transformHtml('<p data-decode>English &amp; 中文</p>');
  const tokens = JSON.parse(parse(out).querySelector('p')!.getAttribute('data-tokens')!);
  expect(tokens.join('')).toBe('English & 中文');
});
test('build fails loudly on markup inside a decode paragraph', () => {
  expect(() => transformHtml('<p data-decode>see <a href="#">this</a></p>')).toThrow(/plain text only/);
});
```

`transformHtml(html: string): string` is exported from `tokenizePlugin.ts` and used by the plugin hook.

- [ ] **Step 2: Run — expect FAIL.**
- [ ] **Step 3: Implement** `tokenizeText`, `transformHtml` (parse with node-html-parser, read decoded text of each `[data-decode]`, throw `"data-decode paragraphs must be plain text only"` if it has element children, set `data-tokens` with HTML-escaped JSON), and `tokenizePlugin`. Cache the encoding at module scope.
- [ ] **Step 4: Run — expect PASS.** `npm run build` then confirm `dist/index.html` contains `data-tokens` on the three paragraphs.
- [ ] **Step 5: Commit** — `"Add build-time BPE tokenization for decode paragraphs"`.

---

### Task 3: Core utilities: seeded RNG, motion preference, skip bus

**Files:**
- Create: `site/src/core/rng.ts`, `site/src/core/motion.ts`, `site/src/core/skip.ts`
- Test: `tests/unit/core.test.ts`

**Interfaces:**
- Produces:
  - `createRng(seed: number): () => number` — mulberry32, returns [0, 1).
  - `prefersReducedMotion(): boolean` — `matchMedia('(prefers-reduced-motion: reduce)').matches`.
  - `onSkip(cb: () => void): () => void` (returns unsubscribe), `triggerSkip(): void`, `isSkipped(): boolean`. `triggerSkip` is idempotent; callbacks registered after a skip run immediately.

- [ ] **Step 1: Write failing tests** — same seed gives the same first 5 values; values in [0,1); `triggerSkip()` calls each subscriber once even if called twice; a subscriber added after skip is called immediately; unsubscribe works; `prefersReducedMotion()` reflects a stubbed `matchMedia`.
- [ ] **Step 2: Run — expect FAIL.**  **Step 3: Implement.**  **Step 4: Run — expect PASS.**
- [ ] **Step 5: Commit** — `"Add seeded RNG, reduced-motion check and skip bus"`.

---

### Task 4: Pure decode logic: pass schedule, candidates, attention, timing

**Files:**
- Create: `site/src/decode/timing.ts`, `site/src/decode/schedule.ts`, `site/src/decode/candidates.ts`, `site/src/attention/attend.ts`
- Test: `tests/unit/schedule.test.ts`, `tests/unit/attend.test.ts`

**Interfaces:**
- Produces:
  - `timing.ts`: `export const T = { layerMs: 26, layers: 4, gapMs: 18, staggerMs: 14, rejectHoldMs: 1200, rejectFadeMs: 250, rejectCollapseMs: 350, replaceDelayMs: 160, boxDrawMs: 260, boxGreyAtMs: 280, boxGoneAtMs: 750, fastChunk: 8, fastPassMs: 40 }` and `passDurationMs(p: Pass, mode: DecodeMode): number`.
  - `type DecodeMode = 'full' | 'fast'`; `type Pass = { start: number; count: number; rejected: boolean }`.
  - `planPasses(tokenCount: number, rng: () => number, mode: DecodeMode, k = 4): Pass[]` — full: 70% of passes take k, otherwise 2 or 3 (equal odds), clipped to remaining tokens; `rejected = count < k && start + count < tokenCount` (a short pass means its last token is the target's correction). fast: passes of `T.fastChunk`, never rejected.
  - `makeCandidates(winner: string, rng: () => number, pool: string[]): Candidate[]` with `type Candidate = { token: string; p: number }` — 5 items, winner first with p in [0.45, 0.85], others descending, sum within 1e-9 of 1, no duplicates.
  - `makeRejectedDraft(winner: string, rng: () => number, pool: string[]): string` — a pool token ≠ winner, keeping the winner's leading-space convention.
  - `attend(head: number, t: number, tokens: string[], rng: () => number): Array<{ j: number; w: number }>` — roles: 0 → t−1; 1 → 0 (sink); 2 → nearest earlier j with `tokens[j].trim() === tokens[t].trim()`, else t−1; 3 → nearest earlier token matching `/[.,;:]/`, else 0; 4 → max(0, t−2); 5–7 → random earlier. First entry weight in [0.55, 0.85]; 0–1 extra low-weight entries (0.1–0.3). All `j < t` except t = 0 → `[{ j: 0, w: 1 }]`.
  - `headsFor(viewportWidth: number): number[]` — `[0..7]` at ≥ 820, else `[0, 1, 4, 5]` (two above, two below).
  - `isAbove(head: number): boolean` — heads 0–3 above the line.

- [ ] **Step 1: Write failing tests**

```ts
test('passes cover every token exactly once', () => {
  const ps = planPasses(137, createRng(1), 'full');
  expect(ps.reduce((a, p) => a + p.count, 0)).toBe(137);
  ps.forEach((p, i) => i && expect(p.start).toBe(ps[i - 1].start + ps[i - 1].count));
});
test('about 70% of full passes accept k', () => {
  const ps = planPasses(4000, createRng(2), 'full');
  const share = ps.filter(p => p.count === 4).length / ps.length;
  expect(share).toBeGreaterThan(0.6); expect(share).toBeLessThan(0.8);
});
test('rejected iff short and not the final remainder', () => {
  planPasses(500, createRng(3), 'full').forEach((p, i, a) =>
    expect(p.rejected).toBe(p.count < 4 && i < a.length - 1));
});
test('a 40-token paragraph takes 2.0–3.2 s in full mode and < 1 s fast', () => {
  const sum = (m: DecodeMode) => planPasses(40, createRng(4), m).reduce((a, p) => a + passDurationMs(p, m), 0);
  expect(sum('full')).toBeGreaterThan(2000); expect(sum('full')).toBeLessThan(3200);
  expect(sum('fast')).toBeLessThan(1000);
});
test('candidates are a valid distribution with the winner first', () => {
  const c = makeCandidates(' student', createRng(5), POOL);
  expect(c[0].token).toBe(' student'); expect(c).toHaveLength(5);
  expect(c[0].p).toBeGreaterThanOrEqual(0.45); expect(c[0].p).toBeLessThanOrEqual(0.85);
  expect(Math.abs(c.reduce((a, x) => a + x.p, 0) - 1)).toBeLessThan(1e-9);
  expect(new Set(c.map(x => x.token)).size).toBe(5);
});
```

`attend.test.ts`: head 0 at t=5 → j=4; head 1 → j=0; head 2 on `['the',' cat',' saw',' the']` at t=3 → j=0; head 3 on `['Hi','.',' I',' am']` at t=3 → j=1; every head at t=0 → `[{j:0,w:1}]`; all `j < t`; `headsFor(1440)` length 8, `headsFor(390)` equals `[0,1,4,5]`; `isAbove(3)` true, `isAbove(4)` false.

- [ ] **Step 2: Run — FAIL.**  **Step 3: Implement.**  **Step 4: Run — PASS.**
- [ ] **Step 5: Commit** — `"Add pure decode scheduling, candidates and attention roles"`.

---

### Task 5: Paragraph decoder (DOM): token boxes, rejections, events

**Files:**
- Create: `site/src/decode/paragraph.ts`, `site/src/styles/decode.css`
- Test: `tests/unit/paragraph.test.ts`

**Interfaces:**
- Consumes: Task 4 (`planPasses`, `passDurationMs`, `T`, `makeCandidates`, `makeRejectedDraft`), Task 3 (`createRng`).
- Produces:
  - `type ParaState = 'idle' | 'generating' | 'done' | 'rewound'`
  - `type PassEvent = { para: DecodeParagraph; indices: number[]; last: number; count: number; k: 4; rejected: boolean; candidates: Candidate[] }`
  - `class DecodeParagraph { constructor(el: HTMLElement, opts?: { seed?: number; pool?: string[] }); readonly el: HTMLElement; readonly tokens: string[]; readonly state: ParaState; generate(mode: DecodeMode): Promise<void>; hurry(): void; complete(): void; rewind(): void; onPass(cb: (e: PassEvent) => void): () => void; tokenEl(i: number): HTMLElement | null }`
  - DOM: on construct, the element keeps its text in a visually hidden `.sr-text` span and gets an `aria-hidden="true"` `.decode-layer` sibling for the animation. Token spans: `.tok` (with `.tok-box` SVG `rect pathLength="1"` for the self-drawing outline), state classes `.is-current` (amber box), `.is-done` (grey), `.is-gone` (box faded). Rejected draft: `.tok-rej` → `.is-struck` → `.is-out` → `.is-shut` (max-width 0), removed after `rejectHoldMs + rejectCollapseMs`.
  - `hurry()` switches the rest of a running generation to fast mode. `complete()` cancels timers, removes every `.tok-rej`, renders all tokens as finished text. `rewind()` empties the decode layer and sets state `rewound`.

- [ ] **Step 1: Write failing tests** (Vitest fake timers; build the element from a tokens array via `data-tokens`)

```ts
const TOKS = ['I',' distilled',' a',' 7','B',' teacher',' into',' a',' 125','M',' student','.'];
const text = TOKS.join('');
const layer = (el: HTMLElement) => el.querySelector('.decode-layer')!;

test('full decode ends with exact text and no leftovers', async () => {
  const p = new DecodeParagraph(make(TOKS), { seed: 7 });
  const done = p.generate('full'); await vi.runAllTimersAsync(); await done;
  expect(layer(p.el).textContent).toBe(text);
  expect(p.el.querySelectorAll('.tok-rej')).toHaveLength(0);
  expect(p.state).toBe('done');
});
test('screen readers always get the full text', () => {
  const p = new DecodeParagraph(make(TOKS));
  expect(p.el.querySelector('.sr-text')!.textContent).toBe(text);
  expect(layer(p.el).getAttribute('aria-hidden')).toBe('true');
});
test('complete() during a lingering rejection leaves no struck word', async () => {
  const p = new DecodeParagraph(make(TOKS), { seed: findSeedWithRejection(TOKS) });
  p.generate('full');
  while (!p.el.querySelector('.tok-rej')) await vi.advanceTimersToNextTimerAsync();
  p.complete();
  expect(layer(p.el).textContent).toBe(text);
  expect(p.el.querySelectorAll('.tok-rej')).toHaveLength(0);
});
test('rewind then fast regenerate restores exact text with no rejections', async () => {
  const p = new DecodeParagraph(make(TOKS), { seed: 3 });
  p.complete(); p.rewind();
  expect(layer(p.el).textContent).toBe('');
  const seen: boolean[] = []; p.onPass(e => seen.push(e.rejected));
  const d = p.generate('fast'); await vi.runAllTimersAsync(); await d;
  expect(layer(p.el).textContent).toBe(text);
  expect(seen.every(r => !r)).toBe(true);
});
test('one pass event per pass, indices contiguous', async () => {
  const p = new DecodeParagraph(make(TOKS), { seed: 9 });
  const ev: PassEvent[] = []; p.onPass(e => ev.push(e));
  const d = p.generate('full'); await vi.runAllTimersAsync(); await d;
  expect(ev.flatMap(e => e.indices)).toEqual(TOKS.map((_, i) => i));
});
```

`findSeedWithRejection` is a test helper looping seeds until `planPasses(TOKS.length, createRng(s), 'full').some(p => p.rejected)`.

- [ ] **Step 2: Run — FAIL.**
- [ ] **Step 3: Implement.** A pass waits `T.layerMs * T.layers` (the forward pass), then emits its `PassEvent` and reveals its tokens `T.staggerMs` apart. For a rejected pass, the last slot first shows `makeRejectedDraft(...)` as `.tok-rej` (whitespace inside the span, so removing it removes its space), adds `.is-struck` after 70 ms, inserts the real token after `T.replaceDelayMs`, then `.is-out` at `T.rejectHoldMs`, `.is-shut` at `+T.rejectFadeMs`, removal at `+T.rejectCollapseMs`. Generation continues without waiting for the removal. Token box timings from `T`; the CSS uses `stroke-dasharray: 1; stroke-dashoffset: 1 → 0` and blur-to-sharp fade-in on `.tok`. All timers are tracked so `complete()`/`rewind()` can cancel them.
- [ ] **Step 4: Run — PASS.**
- [ ] **Step 5: Commit** — `"Add paragraph decoder with self-drawing token boxes and rejections"`.

---

### Task 6: Decode director: scroll rules, deep links, background tabs

**Files:**
- Create: `site/src/decode/director.ts`, `site/src/core/scroll.ts`
- Test: `tests/unit/director.test.ts`

**Interfaces:**
- Consumes: Task 5 `DecodeParagraph`, Task 3 skip bus and `prefersReducedMotion`.
- Produces:
  - `type Geo = { top: number; bottom: number; vh: number; velocity: number }` (velocity in px/s, signed, + = scrolling down).
  - `type Action = 'start-full' | 'start-fast' | 'hurry' | 'complete' | 'rewind' | 'none'`
  - `decideAction(state: ParaState, g: Geo): Action` — rules, first match wins:
    1. `state ∈ {idle, rewound, generating}` and `g.bottom < 0` → `complete` (reader is past it).
    2. `state === 'generating'` and `|g.velocity| > 3000` → `complete` (flick).
    3. `state === 'generating'` and `g.top < g.vh * 0.5` → `hurry`.
    4. `state === 'idle'` and `g.top < g.vh * (4 / 3)` → `start-full`.
    5. `state === 'rewound'` and `g.top < g.vh * (4 / 3)` → `start-fast`.
    6. `state === 'done'` and `g.top > g.vh` and `g.velocity < 0` → `rewind` (reader scrolled back above it).
    7. otherwise `none`.
  - `createDirector(paras: DecodeParagraph[]): { update(): void; completeAll(): void; completeAbove(el: Element): void; destroy(): void }` — `update()` reads each paragraph's `getBoundingClientRect()`, the window height and velocity from `site/src/core/scroll.ts`, applies `decideAction`. Subscribes to `onSkip(completeAll)`, to `visibilitychange` (on visible → `update()`), and calls `completeAll()` at once if `prefersReducedMotion()`. On load, if `location.hash` targets an element, `completeAbove(target)`.
  - `scroll.ts`: `initScroll(): { velocity(): number; lenis: Lenis | null }` — Lenis smooth scroll + GSAP ticker when motion is allowed; native scroll and velocity from scroll-position deltas otherwise.

- [ ] **Step 1: Write failing tests** — one per rule above with concrete numbers, e.g. `decideAction('idle', { top: 1100, bottom: 1300, vh: 900, velocity: 0 })` → `'start-full'` (1100 < 1200); `('idle', { top: 1250, … })` → `'none'`; `('generating', { top: 300, bottom: 500, vh: 900, velocity: 4000 })` → `'complete'`; `('generating', { top: 400, …, velocity: 200 })` → `'hurry'`; `('generating', { top: -600, bottom: -20, … })` → `'complete'`; `('done', { top: 1000, bottom: 1200, vh: 900, velocity: -300 })` → `'rewind'`; `('done', { top: 1000, …, velocity: 300 })` → `'none'`; `('rewound', { top: 800, … })` → `'start-fast'`. Plus director tests with fake paragraphs: `completeAbove` completes only paragraphs whose top is above the target; `triggerSkip()` completes all; a `visibilitychange` to visible calls `update()` once.
- [ ] **Step 2: Run — FAIL.**  **Step 3: Implement.**  **Step 4: Run — PASS.**
- [ ] **Step 5: Commit** — `"Add decode director with scroll rules, skip and deep links"`.

---

### Task 7: Forward-pass net panel

**Files:**
- Create: `site/src/net/forward.ts`, `site/src/net/netPanel.ts`, `site/src/styles/net.css`
- Modify: `site/index.html` (panel container `<aside class="rail"><div class="net-panel">…</div></aside>`; mobile strip `<div class="net-strip">`)
- Test: `tests/unit/forward.test.ts`

**Interfaces:**
- Consumes: Task 5 `PassEvent`, Task 3 `createRng`.
- Produces:
  - `const SIZES = [6, 9, 9, 9, 5] as const` (embedding, three hidden, five outputs).
  - `makeWeights(rng): number[][][]` — `W[l][i][j]` in [−1, 1], ~30% large-magnitude.
  - `forward(W, input: number[]): number[][]` — per hidden layer `relu(Σ a_i·W_ij)` then divided by the layer max (max 1, or all zeros); returns activations for layers 0–3 (the output layer comes from the candidates).
  - `layoutNodes(sizes: readonly number[], w: number, h: number): Array<Array<[number, number]>>` — columns evenly spaced from x = 34 to w − 118 (room for output labels), rows evenly spaced from y = 18 to h − 24.
  - `class NetPanel { constructor(root: HTMLElement, opts: { seed: number }); pulse(e: PassEvent): void; setIdle(idle: boolean): void; destroy(): void }` — draws on a canvas; DOM HUD `.net-hud` reads `pass {n} · tokens {t} · accepted {count}/{k} · layer {0|1|2|out}`. Edge style: alpha `0.05 + |w|·0.1` plus highlight; width `0.4 + |w|·1.1`; positive amber, negative `rgb(150,150,146)`; a dot rides edges whose `activation·|w|` is in the top part while the pulse crosses that layer. Output labels show candidate token (`␣` for leading space) and probability; winner amber with a bar.
  - Mobile (< 820 px): renders into `.net-strip` as a single row: layer pulse dots plus the winning token and its probability.
  - Reduced motion: static snapshot, no rAF loop.

- [ ] **Step 1: Write failing tests** — `forward` output: 4 layers with sizes 6/9/9/9, all values in [0, 1], each hidden layer's max is 1 or the layer is all zeros; `makeWeights(createRng(1))` is deterministic and shaped `[6×9, 9×9, 9×9, 9×5]`; `layoutNodes(SIZES, 400, 250)`: first column x = 34, last x = 282, first row y = 18, last y = 226.
- [ ] **Step 2: Run — FAIL.**  **Step 3: Implement** (`netPanel.ts` rendering is checked visually in Task 10).  **Step 4: Run — PASS.**
- [ ] **Step 5: Commit** — `"Add forward-pass net panel"`.

---

### Task 8: Attention arcs above and below

**Files:**
- Create: `site/src/attention/arcGeometry.ts`, `site/src/attention/arcsOverlay.ts`
- Test: `tests/unit/arcGeometry.test.ts`

**Interfaces:**
- Consumes: Task 4 `attend`, `headsFor`, `isAbove`; Task 5 `PassEvent`, `DecodeParagraph.tokenEl`.
- Produces:
  - `type Box = { x: number; y: number; w: number; h: number }`
  - `arcCurve(from: Box, to: Box, above: boolean): [number, number, number, number, number, number, number, number]` — start/end at the box's horizontal centre, `y − 3` (above) or `y + h + 3` (below); control points straight up/down from each end by `lift = min(26, 6 + span·0.06)` where `span = |Δx| + |Δy|`.
  - `class ArcsOverlay { constructor(); attach(p: DecodeParagraph): void; destroy(): void }` — one fixed, full-viewport, `pointer-events:none`, `aria-hidden` canvas. On each `PassEvent` it fires once for the pass's last token: for each head in `headsFor(innerWidth)`, `attend(...)` and store `{ fromIndex, toIndex, w, above: isAbove(head), born }`. Each frame it reads **live** `tokenEl(i).getBoundingClientRect()` for both ends (so resize, rotation and scrolling keep arcs on their words), draws with alpha `(0.25 + 0.5·w)·fade`, width `0.6 + 0.6·w`, a 1.4 px dot at the attended end, lifetime 600 ms. Skips drawing when either element is gone (rewind). No cursors anywhere near text.

- [ ] **Step 1: Write failing tests**

```ts
test('above arcs start over the token and bow upward', () => {
  const c = arcCurve({ x: 100, y: 50, w: 40, h: 20 }, { x: 10, y: 50, w: 20, h: 20 }, true);
  expect(c[0]).toBe(120); expect(c[1]).toBe(47);   // start
  expect(c[6]).toBe(20);  expect(c[7]).toBe(47);   // end
  expect(c[3]).toBeLessThan(47); expect(c[5]).toBeLessThan(47);
});
test('below arcs bow downward from under the line', () => {
  const c = arcCurve({ x: 100, y: 50, w: 40, h: 20 }, { x: 10, y: 50, w: 20, h: 20 }, false);
  expect(c[1]).toBe(73); expect(c[3]).toBeGreaterThan(73);
});
test('lift is capped at 26 px', () => {
  const c = arcCurve({ x: 900, y: 50, w: 10, h: 20 }, { x: 0, y: 400, w: 10, h: 20 }, true);
  expect(47 - c[3]).toBe(26);
});
test('geometry follows the element after a resize', () => {
  // ArcsOverlay.endpoints(i, j) uses getBoundingClientRect at call time
  const [a, b] = mkTokenEls(); const o = new ArcsOverlay(); const p = fakePara([a, b]);
  o.attach(p); setRect(a, { x: 0, y: 0, w: 10, h: 10 });
  const first = o.endpoints(p, 1, 0); setRect(a, { x: 200, y: 0, w: 10, h: 10 });
  expect(o.endpoints(p, 1, 0)[6]).not.toBe(first[6]);
});
```

`endpoints(p: DecodeParagraph, from: number, to: number): ReturnType<typeof arcCurve>` is a public method on `ArcsOverlay` (used by its draw loop). Test helpers: `mkTokenEls()` returns two spans; `fakePara(els)` returns an object whose `tokenEl(i)` returns `els[i]` and whose `onPass` is a no-op; `setRect(el, box)` stubs `el.getBoundingClientRect`.

- [ ] **Step 2: Run — FAIL.**  **Step 3: Implement.**  **Step 4: Run — PASS.**
- [ ] **Step 5: Commit** — `"Add token-to-token attention arcs above and below the line"`.

---

### Task 9: Speculative decoding for hero and headings

**Files:**
- Create: `site/src/spec/script.ts`, `site/src/spec/scripts.ts`, `site/src/spec/timeline.ts`, `site/src/spec/specLine.ts`, `site/src/spec/hud.ts`, `site/src/styles/spec.css`
- Test: `tests/unit/spec.test.ts`

**Interfaces:**
- Consumes: Task 3 skip bus, `prefersReducedMotion`.
- Produces:
  - `type SpecPass = { drafts: string[]; accept: number; correction?: string; ghosts?: string[][] }` — `drafts` has k=4 draft tokens (fewer only at the end); the first `accept` are accepted; if `accept < drafts.length`, `correction` is the target's token replacing `drafts[accept]`, and later drafts dissolve. `ghosts` are MTP guesses for t+1..t+3 (default: derived from drafts).
  - `type SpecScript = { id: string; final: string; passes: SpecPass[]; hud: { draft: '125M'; target: '7B'; k: 4; speedup: number } }`
  - `scriptOutput(s: SpecScript): string` — concatenation of accepted drafts and corrections.
  - `SCRIPTS: Record<string, SpecScript>` with ids `hero-1`, `hero-2`, `about`, `projects`. Hero story corrections (exact passes):
    - `hero-1` (final `"Charlie is an ML engineer."`, speedup 2.3): pass 1 drafts `["Charlie", " is", " an", " web"]`, accept 3, correction `" ML"`, ghosts `[[" developer"], [" designer"], [" dev"]]`, story hold; pass 2 drafts `[" engineer", "."]`, accept 2. Reads as "Charlie is an ~~web~~ ML engineer."
    - `hero-2` (final `"Speaks English · 中文 (intermediate)."`, speedup 2.1): pass 1 drafts `["Speaks", " English", "."]`, accept 2, correction `" ·"`, story hold; pass 2 drafts `[" 中文", " (", "intermediate", ")."]`, accept 4. Reads as "Speaks English~~.~~ · 中文 (intermediate)."
    - `about` (final `"About"`, speedup 2.6) and `projects` (final `"Selected projects"`, speedup 2.4): one ordinary mismatch each (e.g. `projects`: drafts `["Selected", " work"]` accept 1, correction `" projects"`), no story hold.
  - `buildTimeline(s: SpecScript): SpecEvent[]` with `type SpecEvent = { at: number; kind: 'draft' | 'ghosts' | 'scan' | 'accept' | 'reject' | 'dissolve' | 'hud'; pass: number; index?: number; text?: string }` and `timelineDuration(s): number`. Per pass: drafts appear (pencil) 40 ms apart, ghosts with them, scanline sweeps 220 ms, accepts turn amber 50 ms apart, mismatch struck + replaced over 260 ms, dissolve 180 ms; story-correction passes hold the struck draft 500 ms so it's readable.
  - `formatSpecHud(acceptedTotal: number, proposedTotal: number, s: SpecScript): string` → e.g. `"draft 125M · target 7B · k=4 · accepted 3/4 · 2.3× speedup"` (speedup with one decimal and `×`).
  - `class SpecLine { constructor(el: HTMLElement, script: SpecScript); play(): Promise<void>; complete(): void }` — keeps the final text in `.sr-text`, animates an `aria-hidden` layer; drafts in pencil (`--pencil`, light weight, dashed underline), MTP ghosts stacked above at opacity 0.22/0.12/0.06, scanline 1 px amber with glow, accepted tokens solid amber, mismatch struck then replaced, dissolving drafts scatter into dots (CSS transform + opacity). HUD element under the line. After completion, headings settle to `--ink`; hero lines keep their corrected token (`ML`, `·`) in amber.
  - Wiring in `main.ts`: hero lines play on load in sequence; headings play once when their top enters the lower third of the viewport (`IntersectionObserver`, `rootMargin: '0px 0px -33% 0px'`); skip and reduced motion call `complete()`.

- [ ] **Step 1: Write failing tests**

```ts
test.each(Object.values(SCRIPTS))('$id script produces its final text', s => {
  expect(scriptOutput(s)).toBe(s.final);
});
test.each(Object.values(SCRIPTS))('$id numbers stay realistic', s => {
  s.passes.forEach(p => { expect(p.drafts.length).toBeLessThanOrEqual(4); expect(p.accept).toBeLessThanOrEqual(p.drafts.length); });
  expect(s.hud.speedup).toBeGreaterThanOrEqual(2); expect(s.hud.speedup).toBeLessThanOrEqual(3);
});
test('hero fits the first-screen budget', () => {
  expect(timelineDuration(SCRIPTS['hero-1']) + timelineDuration(SCRIPTS['hero-2'])).toBeLessThanOrEqual(2500);
});
test('hero lines carry the story corrections', () => {
  const t = buildTimeline(SCRIPTS['hero-1']);
  expect(t.some(e => e.kind === 'reject' && e.text?.trim() === 'web')).toBe(true);
  expect(SCRIPTS['hero-1'].final).toBe('Charlie is an ML engineer.');
  expect(SCRIPTS['hero-2'].final).toBe('Speaks English · 中文 (intermediate).');
});
test('HUD format', () => {
  expect(formatSpecHud(3, 4, SCRIPTS['hero-1'])).toMatch(/^draft 125M · target 7B · k=4 · accepted 3\/4 · \d\.\d× speedup$/);
});
test('no HUD text mentions Charlie or "my"', () => {
  Object.values(SCRIPTS).forEach(s => expect(formatSpecHud(1, 4, s)).not.toMatch(/charlie|\bmy\b|student/i));
});
test('SpecLine.complete() shows exactly the final text', () => {
  const el = mk('<p>Charlie is an ML engineer.</p>'); const l = new SpecLine(el, SCRIPTS['hero-1']);
  l.play(); l.complete();
  expect(el.querySelector('.spec-layer')!.textContent).toBe('Charlie is an ML engineer.');
});
```

- [ ] **Step 2: Run — FAIL.**  **Step 3: Implement.** The `final` of each script must equal the element's HTML text; `main.ts` throws in dev if they differ.  **Step 4: Run — PASS.**
- [ ] **Step 5: Commit** — `"Add speculative decoding for hero and headings"`.

---

### Task 10: Wiring, skip button, reduced motion, visual verification

**Files:**
- Create: `site/src/ui/skipButton.ts`, `tests/e2e/decode.spec.ts`, `tests/e2e/screens.spec.ts`
- Modify: `site/src/main.ts`, `site/index.html` (skip button, section anchors index)

**Interfaces:**
- Consumes: everything above.
- Produces: `mountSkipButton(root: HTMLElement): void` — fixed bottom-right button, label "Skip to output", calls `triggerSkip()`, then changes to "Output rendered" and disables. Keyboard focusable with a visible amber focus ring. A small fixed section index with anchors `#about`, `#next`.

- [ ] **Step 1: Write failing e2e tests** (`tests/e2e/decode.spec.ts`)

```ts
const ABOUT = 'I\'m a second-year Honours Specialization Computer Science student';
test('scrolling decodes About and it ends with exact text', async ({ page }) => {
  await page.goto('/');
  await page.locator('#about').scrollIntoViewIfNeeded();
  const layer = page.locator('#about p[data-decode] .decode-layer').first();
  await expect(layer).toContainText(ABOUT, { timeout: 6000 });
  await expect(page.locator('#about .tok-rej')).toHaveCount(0, { timeout: 3000 });
});
test('skip renders everything final at once', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Skip to output' }).click();
  for (const p of await page.locator('p[data-decode]').all())
    expect(await p.locator('.decode-layer').textContent()).toBe(await p.locator('.sr-text').textContent());
  await expect(page.locator('.tok-rej')).toHaveCount(0);
  await expect(page.locator('[data-spec="hero-1"] .spec-layer')).toHaveText('Charlie is an ML engineer.');
});
test('reduced motion shows final content on load', async ({ browser }) => {
  const page = await (await browser.newContext({ reducedMotion: 'reduce' })).newPage();
  await page.goto('/');
  await expect(page.locator('#next p[data-decode] .decode-layer')).toContainText('Below is a map');
});
test('deep link renders content above the anchor', async ({ page }) => {
  await page.goto('/#next');
  for (const p of await page.locator('#about p[data-decode]').all())
    await expect(p.locator('.decode-layer')).toHaveText((await p.locator('.sr-text').textContent())!);
});
test('a fast flick past About leaves it fully written', async ({ page }) => {
  await page.goto('/');
  await page.mouse.wheel(0, 6000);
  await page.waitForTimeout(300);
  for (const p of await page.locator('#about p[data-decode]').all())
    await expect(p.locator('.decode-layer')).toHaveText((await p.locator('.sr-text').textContent())!);
});
test('content exists without JavaScript', async ({ browser }) => {
  const page = await (await browser.newContext({ javaScriptEnabled: false })).newPage();
  await page.goto('/');
  await expect(page.locator('#about')).toContainText(ABOUT);
});
```

- [ ] **Step 2: Run — FAIL.**
- [ ] **Step 3: Implement wiring in `main.ts`:** fonts ready → init scroll → hero `SpecLine`s play in sequence → construct a `DecodeParagraph` per `[data-decode]` (seed = index + 1) → `createDirector` → one shared `NetPanel` (pulses on every paragraph's `PassEvent`; `setIdle(true)` when no paragraph is generating) → `ArcsOverlay.attach` each paragraph → headings' `SpecLine`s on intersection → `mountSkipButton`. Director `update()` runs on the GSAP ticker.
- [ ] **Step 4: Run — PASS** on desktop and mobile projects.
- [ ] **Step 5: Screenshot review.** `tests/e2e/screens.spec.ts` saves full-page and viewport screenshots to `test-results/screens/{project}-{name}.png` for: hero mid-animation (t ≈ 1.2 s), hero done, About mid-generation (net panel and arcs visible), About done, after skip. Run `npm run e2e -- screens`, look at every image at both widths, and fix: overlaps, arcs off their words, rail colliding with text, text under 14 px on mobile, the strip covering content, any amber used outside the allowed roles. Re-run until clean.
- [ ] **Step 6: Frame-rate check.** In a Playwright desktop run, sample `requestAnimationFrame` intervals over 2 s while About generates; record the average FPS in the commit message; investigate if below 55.
- [ ] **Step 7: Commit** — `"Wire decode, skip and reduced motion; verify desktop and mobile"`.

---

## After Plan 1

Show Charlie the running prototype (`npm run dev`) on desktop and a phone-sized window before writing Plan 2. Changes to feel or timing go back into `timing.ts` and the scripts, not into new tasks.
