# Close-up Header Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A full-screen header where noise clears into a dotted portrait that stays, beside the name and contact buttons.

**Architecture:** The header leaves the text column and becomes full width above `.page`, so the network rail starts beside About. One pure layout function places the portrait; one sampler turns it into dots. The WebGL intro and a still 2D canvas both use that sampler on the same grid, so swapping one for the other at the end of the intro is invisible.

**Tech Stack:** Vite, plain TypeScript, WebGL, canvas 2D, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-23-close-up-header-design.md`

## Global Constraints

- The whole intro ends within 2 s; any input finishes it at once with the portrait in place.
- Reduced motion, `/?view=output` and section links go straight to the still portrait.
- Without WebGL or JavaScript the text and buttons still work.
- The portrait never covers text and is hidden from screen readers.
- Buttons are real links, at least 44 px tall on phones.
- Swapping the drawing for a photo must not need layout changes.
- "CS at Western" is not repeated in a label above the name: the second hero line already says it.
- No new dependencies.

## Review Focus

- Window resized or phone rotated after the intro: the portrait is redrawn, not stretched.
- Switching dark to light mid-intro: the light portrait is there, with no canvas left behind.
- Short, wide windows (844×390): the buttons are not cut off and nothing overlaps.
- WebGL missing: the still portrait shows.
- Printing: no empty first page.

---

### Task 1: Portrait as dots

**Files:** Create `site/src/intro/portraitDots.ts`; test `tests/unit/portraitDots.test.ts`.

**Produces:**
- `isStacked(w, h): boolean`: `w < 820 || w < h`
- `placePortrait(w, h, clear: { top: number; bottom: number }): Place`, with `Place = { x, y, width, height, fade(x, y): number }`. `clear` is the free band above the name, used only when stacked.
- `portraitImage(): HTMLCanvasElement | null`: 100:112, grey = brightness, alpha = the person's outline. A photo replaces only this.
- `portraitCells(hero: HTMLElement, grid: Grid, light: boolean, scrollY?: number): Float32Array | null`
- `mountPortrait(hero: HTMLElement): { draw(): void }`
- `DOT_SCALE = 1.12`: dot diameter relative to the grid gap, shared with the shader.

- [ ] Test placement at 1440×900, 1920×1080, 900×900, 844×390 (side by side): `fade` is 0 at 42% of the width and 1 at 66%, and the picture reaches the bottom edge.
- [ ] Test placement at 390×844, 820×1180 (stacked): `fade` is 0 at `clear.bottom`, the face centre has fade 1, and the picture is centred.
- [ ] Run, see them fail, implement, see them pass.

### Task 2: Header layout

**Files:** Modify `site/index.html`, `site/src/styles/{base,ui,output,intro}.css`, `site/src/main.ts`, `site/src/ui/view.ts`; test `tests/e2e/header.spec.ts`, `tests/e2e/decode.spec.ts`.

**Consumes:** `mountPortrait`. **Produces:** `mountView(getLenis, onLook: () => void)`; `onLook` runs right after the look changes, before the sweep takes its picture.

- [ ] Browser tests, both looks, at 1440×900, 820×1180, 844×390 and 390×844: no sideways scroll; name, lines and links don't overlap each other; links sit inside the header and above the phone bar; the portrait has dots; no strong dots behind the text.
- [ ] Browser tests: the portrait is redrawn after a resize; it is hidden in print; the rail starts below the header.
- [ ] Move the header above `.page`; links read Email me, Résumé, GitHub, LinkedIn, the first two styled as buttons.
- [ ] Update the contact link test to the new label.

### Task 3: The intro clears into the header and stays

**Files:** Modify `site/src/intro/{source,dotField,timing}.ts`, `site/src/main.ts`; tests `tests/unit/{introSource,opening}.test.ts`, `tests/e2e/intro.spec.ts`.

**Consumes:** `portraitCells`, `DOT_SCALE`. **Changes:** `OPENING.nameAtMs` is 850 and `glideMs` goes. `introLayout`, `usableHeight` and the shader's shift and glide go. `introImage` draws only the name, where it really is.

- [ ] Unit tests: letters start at 850 ms, the hero at 900 ms.
- [ ] Browser tests: the still portrait is hidden during the intro and visible after it ends, after a skip, without WebGL and with reduced motion.
- [ ] Browser test: the picture just before and just after the hand-over matches closely.
- [ ] Implement; all tests pass.

### Task 4: Whole check

- [ ] Unit tests, type check, build and every browser test pass.
- [ ] Look at both looks at 1440×900, 820 px and 390×844, and at the intro part-way through.
- [ ] Compare the intro's frame rate with the baseline.
- [ ] Update sections 6, 7.1, 7.2 and 7.14 of the main spec.
