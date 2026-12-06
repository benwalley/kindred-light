---
title: UI mockups and approval
status: living
owner: Project owner
last_updated: 2026-12-06
decisions: [DEC-0015, DEC-0016, DEC-0017]
---

# UI mockups and approval

The look and feel of the UI matter a lot to this game (**P5**). Any work that changes what the player sees starts with a **mockup**, and building it waits until the owner approves the mockup (DEC-0015).

## When a mockup is needed

| Needs a mockup first | Doesn't need one |
|---|---|
| A new screen or view (map, Journal page, home, rock card, pinch-in view) | Bug fixes that restore an approved look |
| A new visual element or effect in play (flock look, Gloom look, trails, big-moment effects) | Tuning a number inside an approved range |
| A layout or style change to anything already approved | Internal code changes with no visible effect |
| Onboarding sequences and first-time moments | Debug overlay and tuning panel (developer-only) |
| Icons, glyphs and type choices | |

When in doubt, make a quick mockup. It is cheaper than building the wrong thing.

## Rules

| ID | Rule |
|---|---|
| UIM-01 | Mockups come before building. Work on that UI stops at the mockup until the owner explicitly approves it. |
| UIM-02 | Mockups are viewable on a phone (a link that opens in a mobile browser), since that is where the game is played. Interactive mockups are preferred for anything that moves. |
| UIM-03 | Each mockup shows the real content it will hold (realistic names, counts, lengths), the states that matter (empty, normal, busy, danger) and, where relevant, reduced-motion and the lowest quality tier. |
| UIM-04 | Where there is a real choice, show two or three options side by side or behind a switch, with a recommendation. |
| UIM-05 | Approval is recorded in the registry below and in [DECISIONS.md](../DECISIONS.md). The approved mockup becomes the reference the build is checked against at the phase gate. |
| UIM-06 | Changing an approved UI needs a new or revised mockup and a new approval. |
| UIM-07 | Mockup source files live in `prototypes/` in the repo, so they can be revised later, even if they are also published elsewhere. |

## Process

1. **Brief:** what the screen or effect is for, which design rules it implements, and what the owner is choosing between.
2. **Mockup:** build it (interactive where it moves), save the source in `prototypes/`, and share the link.
3. **Review:** the owner looks on their phone and approves, asks for changes, or picks an option.
4. **Record:** add or update the row below and add a decision line.
5. **Build:** only now, following the approved mockup.
6. **Check:** at the step or phase gate, compare the build with the approved mockup.

## Registry

Status values: `Draft`, `Awaiting approval`, `Approved`, `Changes requested`, `Superseded by UI-nnn`.

| ID | What | Phase | Mockup | Status | Decision |
|---|---|---|---|---|---|
| UI-001 | Flock look and feel. Rev 1: Crowd vs Murmuration (changes requested: slower, stream). Rev 2: slow lead-from-the-front stream (changes requested: keep the murmuration). **Rev 3:** slow murmuration pulled from where you touch, hold to grab more, forms a stream on straight travel, camera follows; Murmur and Stream kept for comparison (approved 2026-12-06). **Rev 4:** adds rock pull (landing, orbits, slingshots) with a faint halo, and the preview includes it | PH1 | `prototypes/flocking-mockup.html` ([open](https://claude.ai/artifact/6Uq9BBwMHBnT3ZYtoMdkYB)) | Approved (rev 4, 2026-12-06) | DEC-0013, DEC-0016, DEC-0017 |

## Planned mockups

| What | Before step |
|---|---|
| Swipe, slow-motion preview and danger tint | PH1.1 / PH2.2 |
| The four visual styles (the style test is itself a mockup round) | PH3.2 |
| Map, unfinished business markers, Journal shell and Settings | PH4.6 |
| Gloom look and the freeing moment | PH5.1 / PH5.4 |
| Orbiting a settlement: give, attack and fighting the Gloom from orbit (DEC-0020); give/take feedback, rock cards, Colonies and Species pages | PH6.2 / PH6.4 |
| Veterans in play, Flock / spark / Memory pages, home and memory sky, outposts and light lines | PH7.1 / PH7.3 / PH7.5 |
| First minutes (teaching without text) | PH9.1 |
