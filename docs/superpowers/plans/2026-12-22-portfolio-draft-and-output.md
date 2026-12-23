# Draft and Output Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep the dark page that writes itself, put Charlie's contact links under the tagline, and turn "Skip to output" into a sweep that changes the page into a light, readable "output" page.

**Architecture:** One HTML page, two looks, switched by the class `output` on `<html>`. The generation engine is not changed: switching calls the existing `triggerSkip()`, then the class, inside a View Transition whose new image is revealed behind an amber line. Highlighted facts use the CSS Custom Highlight API, so the decoder's token markup is untouched.

**Tech Stack:** Existing stack (Vite, TypeScript, GSAP, Lenis, Vitest + jsdom, Playwright). No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-21-portfolio-design.md`, plus the design below, which Charlie approved from a working draft. Where they disagree, this file wins; Task 4 updates the spec.

**Working draft:** `.superpowers/brainstorm/live-draft/` (git-ignored, on Charlie's computer only). "The draft" below means this folder. Run it with the `portfolio-draft` entry in `.claude/launch.json`.

## Design

| | Draft (dark) | Output (light) |
|---|---|---|
| Purpose | Watch the page being generated | Read it, print it |
| Body type | JetBrains Mono | Playfair; mono for labels and links |
| Amber | What the model just picked | Highlighter on five key facts |
| Layout | Text column beside the network | Large name; section titles in a left margin column |
| Button | `Read the output` (phones show `Output`) | `Generate it again` |
| Contact links | Under the tagline | In the margin column beside the tagline (phones: under it) |

- First-time visitors start in the draft. The choice is remembered on that device.
- `Generate it again` forgets the choice, sweeps to an empty dark page and reloads at the top, so the whole intro plays.
- Reduced motion always gets the output, with no sweep and no button (there is nothing to replay).
- Printing always uses the output. After printing from the draft the page stays in the output for that visit, but the choice is not remembered.

**Approaches considered:** a side panel that changes per section (more content to make, no light version); a full research-paper restyle (loses the generation idea); draft and output (chosen: it keeps the show and gives recruiters a page they can read fast).

## Global Constraints

- Draft colours are unchanged: bg `#050505`, ink `#E9E7E2`, accent `#FFB000`.
- Output colours: bg `#f1f3f4`, ink `#14171c`, dim `#565c66`, faint `#c3c8ce`, pencil `#6d747e`, highlighter `#ffc640`.
- Sweep: 900 ms, `cubic-bezier(0.55, 0.1, 0.3, 1)`, top to bottom, line 3 px `#ffb000`.
- Hero budget is unchanged: tagline final within 4500 ms on a return visit.
- Phone breakpoint is the existing `max-width: 819px`. No sideways scrolling at 360 px.
- `[data-decode]` paragraphs stay plain text (the tokenizer rejects markup).
- Page copy does not change, apart from the button labels and the new contact links.
- No Claude attribution lines in commits.
- Work on branch `output-view`. **Do not push to `main`:** every push there publishes the site. Charlie decides when it goes live.

## Review Focus

1. **Pressing the button mid-page:** the reader stays on the same paragraph, although the two looks have different heights (Task 2).
2. **Pressing it during the intro or halfway through a sentence:** all text is final, with no dots, struck words or arcs left over (Task 2).
3. **A shared link such as `/#steals` when the output is remembered:** opens in the output at Steals (Task 3).
4. **Browser storage blocked:** both buttons still work; the choice just isn't remembered (Task 3).
5. **A browser without View Transitions:** the look changes at once (Task 2).

## Files

| File | Responsibility |
|---|---|
| `site/index.html` | Contact links; early script that sets `output` before first paint |
| `site/src/ui/keyFacts.ts` (new) | Finds the five phrases and highlights them |
| `site/src/ui/view.ts` (new) | Remembers the look, switches it, owns the button |
| `site/src/ui/skipButton.ts` (deleted) | Replaced by `view.ts` |
| `site/src/styles/output.css` (new) | Light look, sweep, print |
| `site/src/styles/ui.css` | Contact links in the draft |
| `site/src/main.ts` | Mounts the view, hands it Lenis |

---

### Task 1: Contact links under the tagline

**Files:**
- Modify: `site/index.html`, `site/src/styles/ui.css`, `site/src/styles/base.css`
- Test: `tests/e2e/decode.spec.ts`, `tests/e2e/intro.spec.ts`

**Interfaces:**
- Produces: `ul.hero-links`, the last child of `.hero`, with four links.

- [ ] **Step 1: Create the branch**

Run: `git switch -c output-view`

- [ ] **Step 2: Write the failing tests**

In `decode.spec.ts`:

```ts
test('contact links are on the first screen without waiting for the writing', async ({ page }) => {
  await page.goto('/');
  const links = page.locator('.hero-links a');
  await expect(links).toHaveText(['charlieqiuwork@gmail.com', 'Résumé', 'GitHub', 'LinkedIn']);
  expect(await links.evaluateAll((as) => as.map((a) => a.getAttribute('href')))).toEqual([
    'mailto:charlieqiuwork@gmail.com',
    '/Charlie_Qiu_Resume.pdf',
    'https://github.com/kierukken',
    'https://www.linkedin.com/in/charlieqiu1/',
  ]);
  await expect(links.last()).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.hero-links')).toHaveCSS('opacity', '1');
});
```

In `intro.spec.ts`, `test('contact links wait for the portrait, then show')`: on a first visit, while `html` has `intro-on`, `.hero-links` reaches opacity `0`; once `intro-on` is gone it reaches `1`.

- [ ] **Step 3: Run them and see them fail**

Run: `npx playwright test -g "contact links"`
Expected: FAIL, `.hero-links` not found.

- [ ] **Step 4: Add the markup and styles**

Copy the `<ul class="hero-links" aria-label="Contact">` block from the draft's `site/index.html`. Copy the `.hero-links` and `.intro-on .hero-links` rules from the top of the draft's `output.css` into `ui.css`. In `base.css`, change `.hero` padding from `18vh 0 12vh` to `18vh 0 8vh`.

- [ ] **Step 5: Run all end-to-end tests**

Run: `npx playwright test`
Expected: PASS. If "the first three screens are written ahead" fails only because the taller hero moved a block across the three-screen line, correct that test's expected block; do not change the director.

- [ ] **Step 6: Commit**

```bash
git add site tests && git commit -m "Contact links under the tagline"
```

### Task 2: The light output page and the sweep

**Files:**
- Create: `site/src/ui/keyFacts.ts`, `site/src/ui/view.ts`, `site/src/styles/output.css`
- Delete: `site/src/ui/skipButton.ts`, `tests/unit/skipButton.test.ts`
- Modify: `site/src/main.ts`, `site/src/styles/index.css`
- Test: `tests/unit/keyFacts.test.ts`, `tests/unit/view.test.ts`, `tests/e2e/output.spec.ts` (new); `tests/e2e/decode.spec.ts`, `tests/e2e/screens.spec.ts` (update)

**Interfaces:**
- Consumes: `triggerSkip()`, `prefersReducedMotion()`, `initScroll().lenis`, `.hero-links`.
- Produces:
  - `KEY_FACTS: readonly string[]`, `rangeOf(host: Element, phrase: string): Range | null`, `markFacts(): void`
  - `isOutput(): boolean`, `mountView(getLenis: () => Lenis | null): void`
  - The button keeps the class `skip-btn`. `<html>` has `sweeping` only during the sweep.

- [ ] **Step 1: Write the failing unit tests**

`keyFacts.test.ts`:

```ts
test('finds a phrase split across token spans', () => {
  document.body.innerHTML = '<p><span>up</span><span>time <b>above</b></span><span> 99%.</span></p>';
  expect(rangeOf(document.querySelector('p')!, 'uptime above 99%')!.toString()).toBe('uptime above 99%');
  expect(rangeOf(document.querySelector('p')!, 'not here')).toBeNull();
});
test('every key fact is still in the page copy', () => {
  // html: site/index.html imported with ?raw
  for (const f of KEY_FACTS) expect(html).toContain(f);
});
```

`view.test.ts` (jsdom has no `startViewTransition`, so this is also the older-browser case):

```ts
test('the button finishes the writing and switches to the output at once', () => {
  let calls = 0;
  onSkip(() => calls++);
  mountView(() => null);
  const btn = document.querySelector<HTMLButtonElement>('button.skip-btn')!;
  expect(btn.textContent).toBe('Read the output');
  btn.click();
  expect(calls).toBe(1);
  expect(isOutput()).toBe(true);
  expect(btn.textContent).toBe('Generate it again');
});
```

Add `test('still switches when a skip subscriber throws')` with the same final two assertions, carried over from `skipButton.test.ts`.

- [ ] **Step 2: Run them and see them fail**

Run: `npx vitest run tests/unit/keyFacts.test.ts tests/unit/view.test.ts`
Expected: FAIL, modules not found.

- [ ] **Step 3: Implement `keyFacts.ts` and `view.ts`**

Split the draft's `site/src/ui/output.ts`: `KEY_FACTS`, `rangeOf` and `markFacts` go to `keyFacts.ts`; the rest goes to `view.ts`, with `mountOutput` renamed `mountView`. Leave out remembering, replaying, printing and starting in the output: those are Task 3. `mountView` must work when there is no `.section-index` (append the button to `body`).

The order inside the switch matters and is: pick the anchor element and its top → `triggerSkip()` → add `output` → `markFacts()` → `lenis.resize()` → scroll so the anchor has the same top. At `scrollY < 40`, stay at the top instead.

In `main.ts`, replace `mountSkipButton(document.body)` with `mountView(() => lenis)`, and assign `lenis` from `initScroll()`.

- [ ] **Step 4: Run the unit tests**

Run: `npx vitest run`
Expected: PASS.

- [ ] **Step 5: Add the styles**

Copy the draft's `output.css` without the `.hero` padding and `.hero-links` rules that moved in Task 1 (keep the `.output .hero-links` ones), and import it last in `index.css`. Then make three changes the draft doesn't have:

- On phones the output's button must not cover text: at `max-width: 819px`, `.output body { position: relative; }` and `.output .skip-btn { position: absolute; }`, so it sits at the end of the page.
- Amber focus rings are too faint on the light page: in the output, all `:focus-visible` outlines use `var(--ink)`, 2 px.
- `::view-transition { pointer-events: none; }`, so a click during the sweep isn't lost.

- [ ] **Step 6: Write the end-to-end tests in `output.spec.ts`**

Use `returningVisitor` except where stated. Before measuring, wait until `html` no longer has `sweeping`.

| Test | Assertions |
|---|---|
| `the output is light, readable and marks five facts` | body background `rgb(241, 243, 244)`; `CSS.highlights.get('key-fact').size` is 5; `.rail`, `.net-strip` and `.spec-hud` hidden; no sideways overflow at 360, 850 and 1280 px wide |
| `the tagline does not overlap the name on a phone` | at 375 px, the bottom of `h1` ≤ the top of `[data-spec="hero-1"]`, and both have the same left edge within 4 px |
| `switching mid-page keeps the reader's place` | scroll by wheel to Bloons, note the first visible heading or paragraph, click; its top moves by at most 3 px |
| `switching during the intro leaves nothing behind` | first visit, click while `intro-on`; no `.intro-canvas`, `.tok-rej` or `.is-struck`; every `.decode-layer` equals its `.sr-text` |
| `on a phone the button never covers the text` | at 375 px in the output, the button's top ≥ the bottom of `#contact dl` |

- [ ] **Step 7: Update the tests that used the old button**

In `decode.spec.ts` and `screens.spec.ts`:
- `Skip to output` becomes `Read the output`.
- `expect(... 'Output rendered').toBeDisabled()` becomes `expect(... 'Generate it again').toBeVisible()`.
- The drag-select test waits for `sweeping` to go before dragging.
- The keyboard test's amber ring check stays, because it runs in the draft.

- [ ] **Step 8: Run everything**

Run each in its own terminal, at the same time: `npm test`, `npx tsc --noEmit`, `npx playwright test`
Expected: all PASS.

- [ ] **Step 9: Commit**

```bash
git add -A site tests && git commit -m "Read the output: sweep from the dark draft to a light page"
```

### Task 3: Remember the look, replay, reduced motion and print

**Files:**
- Modify: `site/index.html`, `site/src/ui/view.ts`, `site/src/styles/output.css`
- Test: `tests/unit/view.test.ts`, `tests/e2e/output.spec.ts`, `tests/e2e/smoke.spec.ts`

**Interfaces:**
- Consumes: `mountView`, `isOutput`, `markFacts` from Task 2.
- Produces: `localStorage['view'] === 'output'` when the output is remembered. Replaying removes it and `sessionStorage['intro-seen']`.

- [ ] **Step 1: Write the failing end-to-end tests**

| Test | Assertions |
|---|---|
| `the output is remembered, with no dark flash` | click, reload; `html` has `output` at `DOMContentLoaded`, before the main script has run (hold the script request); never has `opening-pending` |
| `Generate it again replays everything` | from the output, scrolled down on `/#steals`, click; the page reloads at `/` with `scrollY` 0, no `output`, and `intro-on` appears |
| `a deep link opens in the remembered output` | `view=output`, go to `/#steals`; `html` has `output`; the Steals heading is in the viewport |
| `reduced motion gets the output without a button` | `html` has `output`; `.skip-btn` hidden; no animations running |
| `printing from the draft uses the output` | `page.emulateMedia({ media: 'print' })` and dispatch `beforeprint`; `html` has `output`; `.skip-btn` hidden; `localStorage.view` is null |
| `both buttons work with storage blocked` | make `localStorage` and `sessionStorage` getters throw; click `Read the output`, then `Generate it again`; the page returns to the draft with no page errors |

- [ ] **Step 2: Run them and see them fail**

Run: `npx playwright test output`
Expected: the six new tests FAIL; Task 2's still pass.

- [ ] **Step 3: Implement**

- `index.html`: use the draft's early script. It reads `view` inside `try`, adds `output` when it is `'output'` or motion is reduced, and otherwise keeps today's `opening-pending` logic exactly.
- `view.ts`: add the draft's `remember`, replay branch, `beforeprint` listener and start-in-output branch. When reduced motion is on, don't create the button.
- Replaying sweeps to `<html class="blank">` (everything hidden on black) before `location.reload()`, so finished text never flashes.

- [ ] **Step 4: Run everything**

Run at the same time: `npm test`, `npx tsc --noEmit`, `npx playwright test`
Expected: all PASS, including the two existing reduced-motion tests.

- [ ] **Step 5: Commit**

```bash
git add site tests && git commit -m "Remember the output, replay the generation, print the light page"
```

### Task 4: Spec, final look and handover

**Files:**
- Modify: `docs/superpowers/specs/2026-12-21-portfolio-design.md`

- [ ] **Step 1: Update the spec**

- §5, §7.4 rule 4 and §8: "Skip to output" is now "Read the output", which finishes the text and switches to the light page.
- §6: add the output colours and say what amber means in each look.
- §7.12: contact links also sit under the tagline.
- Add §7.14 "Draft and output", using the Design section above.

- [ ] **Step 2: Check the production build by eye**

Run: `npm run build`, then `npx vite preview --port 5181`
Look at both looks at 1440, 850 and 375 px wide, the sweep, and a print preview. Every image loads, nothing overlaps, and the chart bars and highlights print.

- [ ] **Step 3: Commit**

```bash
git add docs && git commit -m "Spec: draft and output"
```

- [ ] **Step 4: Stop and show Charlie**

Show them the finished branch running locally. Merging to `main` and pushing publishes the site, so do that only when they say so.

## Not in this plan

Suggested along the way, but not agreed yet. Each is small and can be added:

- New first line: "I did ML research on mislabeled data."
- PoolPic and the two planned projects in a short list at the end.
- The `draft 125M · target 7B` line shown once instead of under both tagline sentences.
- Asterisks on the three less precise groups in the research chart.
- Link preview text, preview image and favicon.
- A new Steals screenshot (the current one was taken mid-refresh).
