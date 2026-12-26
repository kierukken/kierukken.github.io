# Five picks: cards, co-op picker, headings race, lap, dots

Approved by Charlie on 26 December 2026, from the draft page `picks.html`.

## Why

Smaller projects took as much room as the big ones, the co-op dates now include a September start, and Charlie wants more of the page to be playable. Reading must never wait for any of it.

## What gets built

1. **Smaller projects.** UW Scavenger, League Wrapped and Steals become three cards after Minecraft and before "Next". A card opens to full width with its demo, video or screenshot beside the details. One is open at a time. Escape closes it. "Built with Claude Code" is always visible.
2. **Co-op picker** in Contact. May 2027: 4, 8, 12 or 16 months. September 2027: 8 or 12. Months light up, and the button starts an email with the dates in its subject. The paragraph above gives the same facts in words.
3. **Why the headings flicker**, after Contact. The guesses are scripted and the text says so.
4. **Your lap of the page**, last. The clock runs from the first scroll and stops when the reader reaches this section. Hidden tabs pause it. A section passed in under half a second reads "cut the corner". From 1360 px wide, a small circuit also sits bottom left.
5. **Dots** replace the line that swept the page from dark to light. They spread from the button.

## Decisions

- "Skip to the finished page" and "Generate it again" keep their meaning. A plain two-way light switch was the alternative; it loses the replay.
- Cards are native `<details>`, laid out with CSS. They work without JavaScript, print open, and only the movement needs a script. The alternative, buttons with hidden panels, would need its own handling for both.
- Without JavaScript the picker and the lap stay hidden, and the race shows its finished state.
- Reduced motion: no morph, no dots. Everything still works.
- On paper: no picker, race, lap or video.

## Not included

A September start is not checked against Western's co-op rules. The résumé is unchanged.
