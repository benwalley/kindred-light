---
id: DEC-0072
title: Groups you manage, sent by a hold
status: Accepted
date: 2026-12-15
deciders: [Project owner]
supersedes: [DEC-0066]
affects: [docs/design/controls.md, docs/design/flock-and-light.md, docs/design/tuning-reference.md, docs/design/ui-mockups.md, docs/glossary.md, docs/roadmap/phases.md, AGENTS.md, docs/technical/save-system.md, src/sim/groups, src/sim/commands.ts, src/render/send-card.ts, src/render/hud.ts, src/app/play.ts, src/input/taps.ts, src/config/tuning.ts]
---

# DEC-0072: Groups you manage, sent by a hold

## Context

PH1.12 was built with UI-006 rev 2 (DEC-0066 to DEC-0068). In Send you tapped a group to open a how-many card, and a tap on space sent everyone, or the amount on the card. Groups merged on their own where one stopped beside another. Before confirming it, the owner changed how groups work (DEC-0070). Tap a group for Split and Info. Select several groups to send together or merge. Each group always shows a marker in its colour. Mockup UI-007 went through five revisions on 2026-12-15, and the owner approved rev 5 ("otherwise looks good"): <https://claude.ai/artifact/JjcvdDBfiK9Tkk23k931pM>, source `prototypes/group-actions-mockup.html`.

## Options considered

The owner chose each option in the mockup. The settled choices are listed here; the registry row for UI-007 in [ui-mockups.md](../design/ui-mockups.md) has every revision.

| Question | Chosen | Turned down |
|---|---|---|
| How to pick several groups | Taps on groups add them; a tap on a selected one takes it off | Add button; Hold adds |
| What sends | A hold on space (from 0.15 s), confirmed by a toast | A tap on space (as built) |
| Choosing who goes | Hold on (1.2 s) for a popup with the selected groups ticked | 3.6 s (rev 4 and 5) |
| Buttons | One floating button (Split or Merge) and a small Info button beside it | A bar of buttons at the bottom; a bar by the group |
| Marker | Badge (colour circle with the count on a line); off screen a tiny arrow | Badge + name; Ring |
| Names | After stars; only in the info panel and the send toast | Group 2, 3…; names on the map |
| Merging on their own | Never, except a group called back to you | Where one stops (DEC-0068) |
| How many to send | Split first, then send | The how-many card (DEC-0067) |
| Spark tint by group | No | Faintly |

## Decision

In Send:

- **Select:** tap a group, or its marker, to select it. Taps on other groups add them, and a tap on a selected group takes it off. A tap on space deselects everything. More than one group can be selected, or none (amends CTL-16). With nothing selected, nothing is sent.
- **Send by a hold:** hold on space. As soon as it is clearly not a tap (`send.holdSend`, 0.15 s), a toast at the top of the screen reads "Send Vega" (or "Send Vega and Lyra", "Send 3 groups"), with "let go to send · hold on to choose" and a thin line filling. Dashed lines run from the selected groups to the finger, and nothing is drawn under the finger. Let go and they all go to that point at the safe speed, overlapping if need be. Hold on (`send.holdChoose`, 1.2 s; the owner shortened it from 3.6 s just after approving rev 5) and a popup opens beside the point to **choose who goes**, with the selected groups already ticked. A hold on your own spark calls the selected groups back to you instead.
- **Stop:** double tap a moving group to stop it where it is and cancel its send. A double tap anywhere else still switches between Lead and Send (CTL-13).
- **Floating buttons** (bottom right), shown only while groups are selected: **Split** for one group, **Merge** for several, and a small round **Info** button beside Split.
- **Split:** a card with a slider (stay | split off, in both groups' colours) and ¼, ½ and ¾. The sparks that would split off glow in the new group's colour. The new group moves to the first clear place round the old one: clear of other groups and of where they are headed, on screen if it can be (`group.splitGap`, 50 px). It is then selected.
- **Merge:** the selected groups fly to the biggest one (or to you) and become one group, named "Merged Vega and Lyra" by default. Merging into your own flock keeps its name. Groups never merge on their own, except a group called back to you (amends DEC-0068).
- **Info:** a popup beside the group, clear of it. It shows the group's name (editable), how many sparks it has, what it is doing and its colour, with room for more later. It closes when the selection changes.
- **Markers:** each group always shows a marker: a small circle in its colour with its count, on a line from the group. Markers of overlapping groups fan out. A group off screen shows as a tiny arrow in its colour at the edge, pointing to it. Names never show on the map.
- **Names and colours:** new groups are named after stars (Vega, Lyra, Altair…), then "Group n". Each group has a colour; yours is gold. Other groups use working colours that stay clear of the kinds' gold, mint and rose.

The how-many card (DEC-0067, UI-006) is gone; you split first, then send. This supersedes DEC-0066. DEC-0067's rule stands: Send may open small cards from what you tap, never permanent buttons or menus. The floating buttons show only while a group is selected, so they are opened by what you tap.

## Consequences

- Sending takes a hold instead of a tap, so a stray tap never sends anyone. Taps only select and deselect. The double-tap wait before a tap sends (CTL-13) is no longer needed in Send.
- **Build changes (PH1.12):** Input tells a tap from a hold and a long hold. Selection becomes a set, in view state. `send` takes several groups and one point. A new `stop` command cancels a send. `split` takes a group and a count, and `merge` takes groups. The groups table gains a **name** and a **colour**, which changes the save format. No players have saves yet; the change still gets a migration and a changelog line. Groups no longer merge where one stops: `group.gatherReach` applies only to a group called back to you. The how-many card (`render/send-card.ts`, `group.cardStart`) goes. New render pieces: markers and edge arrows, the send toast, the chooser, the floating buttons, the split card and the info popup.
- **P1** is respected: Lead stays gestures only, and Send's extra controls appear only for what you have selected. **P5**: every new piece was approved in UI-007.
- Accessibility: a hold needs an alternative for players who can't hold still. The hold times are tunable, and the chooser can be reached the same way. Check this in [accessibility.md](../design/accessibility.md) when it is built.

## Follow-up

- [x] Docs updated: controls.md (Send table, CTL-13, CTL-16), flock-and-light.md (FLK-86), tuning-reference.md, glossary.md, ui-mockups.md (UI-006, UI-007), phases.md (PH1.12), AGENTS.md
- [x] Changelog line added
- [x] Code and tests changed (DEC-0073): Groups system (split, merge, stop, names, colours), commands, Input apply, the send UI, the unit and browser tests. No save migration is needed yet: nothing is saved to disk until PH4.5.
