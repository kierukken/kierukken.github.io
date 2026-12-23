# Close-up header

Date: 2026-12-23. Status: **approved by Charlie.**
Moving draft: `.superpowers/brainstorm/header-drafts/closeup.html` (git-ignored, throwaway; a reference for look and timing).

## What and why

Charlie wants a portrait header as the first thing visitors see, like the "Patrick Bradley" reference: a large face on the right, name and buttons on the left. Charlie chose layout C, and the effect: **diffusion into a dotted version of a real photo.**

It is for recruiters and engineers (the main spec's reading). They should get a face, a name, one line of proof and a way to make contact on the first screen.

## What visitors see

**Dark page, first visit**
1. Noise dots fill the window, with the existing `step n/50` label and skip hint.
2. In about 0.7 s the noise clears into the dotted portrait, already in its final place, and the name.
3. The name's dots become real letters. The tagline is written as now, then the buttons appear.
4. The portrait stays. It no longer dissolves.

**Dark page, later in the same session:** the portrait is there at once and only the name animates, as now.

**Light page:** the same portrait as dark dots on paper, still, with no intro.

**Content:** CS at Western / Charlie Qiu (two lines) / the two existing hero lines / Email me, Résumé / GitHub, LinkedIn.

**Phones:** portrait on top, fading out above the name; text and buttons below, clear of the bottom bar.

## After the intro: the slim bar (chosen by Charlie)

Visitors should see the page writing itself without having to scroll. Drafts compared: a side column, a top band and a **slim bar**.

- The full header holds for 1 s after its last word, then shrinks in 0.8 s into a 72 px bar (60 px on phones): small face, name, Email me, Résumé, GitHub, LinkedIn and the section links. The page starts writing as it lands.
- The two lines about Charlie are not in the bar; they stay available to screen readers. Narrow windows and phones show only Email me and Résumé (below 360 px, only Email me). All the links are also under Contact.
- Scrolling, or a key or tap outside a link, shrinks it at once. The same scroll does not also move the page.
- **Scrolling fades the bar out. It comes back when the mouse is near the top**, at the top of the page, and when Tab reaches it. Without a mouse, scrolling back up brings it back.
- Return visits in the same session and links to a section open with the bar.
- The light page keeps the full header.

## Rules

- The whole intro still ends within 2 s, and any input finishes it at once with the portrait in place.
- Reduced motion, `/?view=output` and section links go straight to the still portrait.
- Without WebGL or JavaScript the text and buttons still work. Without WebGL the portrait is drawn still.
- On the light page the portrait scrolls away with the header. At rest it never covers text and is hidden from screen readers.
- Links and buttons are real HTML, with tap targets of at least 44 px on phones.
- The network panel starts beside About, below the header.

## The photo

- One prepared image: background removed, grayscale, cropped, no metadata, about 100 KB or less. The original is not added to the repo, which is public.
- In use since Dec 23 2026: `site/src/assets/portrait.webp`, 600×672, from the first of three photos Charlie sent (facing the camera, even light). To swap it, replace that file with another cut-out of the same shape; the layout doesn't change.
- If it can't load, the text and buttons work without it. If it is late, the intro's dots are skipped and it appears when it arrives.
- Wanted: head and shoulders, sharp, soft light from one side, plain background, space above the hair.

## Approaches

| Approach | Trade-off |
|---|---|
| Dots on the dark page, plain photo on the light page | Clear view of the face, but needs a very good photo |
| **Dotted photo on both (chosen by Charlie)** | One consistent look and forgiving of an average photo; no fully clear picture of the face |
| Plain photo on both | Closest to the reference; loses the dot look |

For building it: extend the existing WebGL dots, which already run the diffusion sum on any image. A pre-made video or image sequence would be heavier and couldn't adapt to screen size.

## Changes to the main spec

- 7.1: the portrait forms in the header and stays, instead of forming mid-screen and dissolving.
- 7.1: the photo's home is the header, not near About.
- 7.2: the name is on two lines in the header.
- 6: amber is also used for the one main button. (Claude's call.)
- 7.14: the light header becomes this layout instead of the very wide one-line name. (Claude's call.)

## Left to the builder

Dot size, exact crop and fade, timings within the limits above, how the still portrait is drawn, and code structure. Existing intro tests that expect the dots to disappear must be updated to the new behaviour, not removed.

## Done when

- Checked at 1440×900, 820 px wide and 390×844, in both looks: no text over the face, nothing overflowing, nothing hidden behind the bottom bar.
- Existing unit and browser tests pass, with new ones for: the portrait stays after the intro, after skipping, and with reduced motion.
- The intro runs no slower than it does today.
