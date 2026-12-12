---
title: Accessibility
status: draft
owner: Project owner
last_updated: 2026-12-11
decisions: [DEC-0035, DEC-0046, DEC-0047]
---

# Accessibility

Accessibility is built in from the start, not added at the end. Every phase's definition of done includes the rules below that apply to it.

## Baseline rules (every phase)

| ID | Rule |
|---|---|
| ACC-01 | Respect the system reduced-motion setting: cut camera shake and screen flashes, shorten slow-downs (VIS-R04). The flock's light waves fall to 40% (PH1.11, DEC-0047). |
| ACC-02 | Tap targets outside play are at least 44 px (CTL-09). |
| ACC-03 | Meaning is never carried by color alone: species differ by shape or motion, danger by motion or texture, trust by glyph and word (VIS-R06). |
| ACC-04 | No content flashes more than three times per second. |
| ACC-05 | Every audio cue has a visual counterpart (AUD-07). |
| ACC-06 | The Journal is real HTML: semantic structure, readable by screen readers, follows system text size, and works with keyboard focus. |
| ACC-07 | Contrast of Journal text meets WCAG 2.1 AA. |

## Settings (grow over phases)

| Setting | Phase | Notes |
|---|---|---|
| Reduce motion (override system) | PH4 | |
| Slow-motion strength | PH4 | Not needed while time never slows (DEC-0046); only if slow motion comes back ([OQ-28](../open-questions.md)). |
| Mode switch without double tap | PH4 | A visible switch for players who can't double tap reliably. Must not add a control in default mode (DEC-0035). |
| Larger danger telegraph | PH5 | Stronger preview tint and Gloom outline. |
| High-contrast palette | PH9 | Variant of the chosen style. |
| Colorblind-safe palettes | PH9 | Tested with simulators. |
| Left- or right-handed Journal glyph | PH9 | |

## Future extensions

Broader accessibility pass including one-handed play, switch input and screen-reader map summaries ([EP-029](../roadmap/backlog.md)).
