---
title: Controls and gestures
status: approved
owner: Project owner
last_updated: 2026-12-15
decisions: [DEC-0018, DEC-0020, DEC-0035, DEC-0036, DEC-0038, DEC-0039, DEC-0040, DEC-0043, DEC-0044, DEC-0046, DEC-0058, DEC-0061, DEC-0062, DEC-0065, DEC-0066, DEC-0067, DEC-0068, DEC-0069, DEC-0070, DEC-0072]
---

# Controls and gestures

You move the flock in one of two ways (DEC-0035). In **Lead**, you fly: your leader spark stays in the middle of the screen while space moves around it, each swipe pushes it, and the selected group follows. In **Send**, you look around freely, tap groups to select them and hold on a point to send them there at a safe speed (DEC-0072). A double tap switches between them. Controls serve **P1 (easy to lead, risky to rush)** above everything else.

> **Changed:** you used to steer by choosing which way gravity pulls, starting from the part of the flock you touched (DEC-0016). That is gone, along with tap-to-float, the grab and the gravity preview (DEC-0035).

## Lead

| Input | Effect |
|---|---|
| Swipe anywhere | Pushes the leader in the swipe's direction. **The swipe's length sets the push's strength:** a short swipe nudges, a swipe to the full-length tick (about 150 px) pushes fully (DEC-0038). While your finger is down, a gold thread along the swipe shows its strength; time never slows, as when steering a car (DEC-0046). **A swipe adds thrust, and the thrust stays on** (DEC-0065): a full swipe adds about 25 px/s² along it, and the leader keeps speeding up that way until its top speed, and stays there. Swipes add up: several in a row speed you up faster, a swipe across turns the thrust, and a swipe back takes thrust off and, past zero, slows you down. Two equal and opposite swipes leave you coasting, and the leader never slows on its own: there is no friction in space (DEC-0040). |
| Double tap | Switch to Send. |
| Pinch | Zoom in or out; the camera stays on the leader. |

The selected group follows the leader and avoids planets on its own. Above the safe speed, avoidance can fail and sparks can hit things (FLK-80 to FLK-84).

## Send

| Input | Effect |
|---|---|
| Tap a group or its marker | Select it; taps on other groups add them; a tap on a selected group takes it off (DEC-0072, UI-007 rev 5). |
| Tap empty space | Deselect everything. With nothing selected, nothing is sent. |
| Hold on empty space | **Send** the selected groups there, at the safe speed. From `send.holdSend` (0.15 s) a toast at the top reads "Send Vega" (or "Send Vega and Lyra", "Send 3 groups"), with dashed lines from them to your finger; let go and they go, overlapping if need be. A marker shows the destination. They mill there when they arrive and go round planets in their way (PH1.10, DEC-0044). |
| Hold on | At `send.holdChoose` (3.6 s) a popup opens beside the point to **choose who goes**, the selected groups ticked. |
| Hold on your spark | Call the selected groups back to you; they rejoin your group. |
| Hold on a planet | For now, send the groups beside it: the destination moves 80 px clear of its surface (DEC-0044). Meeting a settlement from orbit comes with PH6.2 (SOC-50). |
| Double tap a moving group | Stop it where it is and cancel its send. |
| Split (floating button, one group selected) | A card: a slider (stay \| split off), ¼, ½, ¾. The new group moves to a clear place beside the old one and is selected. Splitting your own group leaves you with the rest. Was: the how-many card (DEC-0067), and before that a loop drawn round sparks. |
| Merge (floating button, several selected) | They fly to the biggest group (or to you) and become one, named "Merged Vega and Lyra" (yours keeps its name). Groups never merge on their own, except one called back to you. |
| Info (small floating button, one group selected) | A popup beside the group: its name (editable), how many, what it is doing, its colour; more later. |
| Drag | Move the camera. |
| Double tap | Switch to Lead. The group coasts on as it was going until you push. |
| Pinch | Zoom in or out. Zoomed all the way out is the map. |
| Tap the gold arrow at the edge | When you are off screen, it points to you: the camera glides back to you. |

Switching to Send brings the selected group to a stop where it is, braking from any speed down to the safe speed and then to rest, until you send it (UI-003, DEC-0043).

Every group shows a **marker**: a small circle in its colour with its count, on a line from the group; markers of overlapping groups fan out; a group off screen is a tiny arrow in its colour at the edge. Names (after stars: Vega, Lyra…) show only in Info and the send toast (DEC-0072).

## Everywhere

| Input | Effect |
|---|---|
| Long press on a planet, a group or a spark | Its card ([information-and-journal.md](information-and-journal.md)). |
| Hold on a rock, then drag | On a settlement you are orbiting: drag toward the rock to **give** light, toward the flock to **attack** ([SOC-51](species-and-trust.md#meeting-a-settlement-from-orbit)). On an empty rock or your own outpost the flock rests on: drag toward the rock to **leave** sparks there, toward the flock to **call them back**. |
| Journal glyph (top corner) | Pauses and opens the Journal. |

## Rules

| ID | Rule |
|---|---|
| CTL-01 | Play has exactly the gestures above, plus small cards in Send that open from what you tap (DEC-0067). Any feature needing another control is redesigned instead ([STD-D01](../process/development-standards.md)). |
| CTL-02 | A touch that moves less than the dead zone (about 16 px) is a tap, not a swipe or drag. Once a touch has left the dead zone it stays a swipe or drag, even if it comes back (DEC-0043). |
| CTL-03 | Removed: swipe length set gravity's strength (DEC-0035). See CTL-14. |
| CTL-04 | Removed: slow motion at 8% with a dotted gravity preview while a finger is down (DEC-0035). Lead keeps a lighter slow motion (CTL-19). |
| CTL-05 | A swipe's push applies the moment the finger lifts. |
| CTL-06 | Give and leave/recall drag length sets the amount; how an attack is confirmed so it never happens by accident is decided with the orbit mockup before PH6.2. The amount is shown by a light stream between flock and rock, never a number. |
| CTL-07 | Hold-and-drag only starts when the flock is resting on that rock (empty rocks, your outposts) or orbiting it (settlements), so it can never fire by accident while just passing by. |
| CTL-08 | Every gesture is turned into a single command before reaching the simulation (`thrust`, `send`, `select`, `split`, `give`, `attack`, `leave`, `recall`). The sim never sees raw touches. Moving the camera and zooming are view state, not sim commands. Switching mode is a command (`mode`), because Lead and Send move the group differently (DEC-0043). See [architecture](../technical/architecture.md#input). |
| CTL-09 | Touch targets outside play (the Journal glyph, Journal rows) are at least 44 px. |
| CTL-10 | Removed: the grab's reach grew while the finger held still (DEC-0035). |
| CTL-11 | A hold that starts on a rock and then drags is give/attack (or leave/recall on your own and empty rocks); a long press that doesn't drag opens a card (DEC-0018, DEC-0035). |
| CTL-12 | On a populated rock, give and attack are chosen while orbiting it (DEC-0020); CTL-07's resting rule applies to empty rocks and your own outposts. |
| CTL-13 | **Double tap switches mode.** In Send, a single tap waits out the double-tap window (about 250 ms) before it sends, so switching never sends anyone; since DEC-0072 a tap in Send never sends (only a hold does), so that wait is no longer needed there. Taps are timed by when the finger lifted, so a slow frame can't split a double tap (DEC-0062). Switching to Send, the leader slows to a stop no faster than its engine can speed it up (`lead.acceleration`, DEC-0046). |
| CTL-14 | **Thrust:** a swipe's push points along the swipe and its strength comes from the swipe's length: nothing below the dead zone (a tap), then linear up to full at about 150 px, snapping to full above 90% and never below 8% (DEC-0038). It adds `lead.thrust` × strength of thrust along the swipe to the thrust the leader's engine has on, held to `lead.maxThrust`; the thrust stays on and speeds the leader up along it, up to its top speed (DEC-0065; until then a push added a speed the engine built up at `lead.acceleration`, DEC-0046). After a swipe that leaves less thrust than it found, thrust under a third of a full swipe is cut to zero, so two equal and opposite swipes leave you coasting. A tap turns the engine off: the thrust drops to zero at once and the leader coasts on (DEC-0069). Switching to Send drops the thrust. Upgrades may raise the thrust later ([OQ-26](../open-questions.md)). With no thrust on the leader keeps its speed and direction: there is no friction in space (DEC-0040). |
| CTL-15 | **Send is always safe:** a sent group travels at the safe speed, never faster, so it always avoids what is in the way. Upgrades can raise the safe speed ([OQ-26](../open-questions.md)). |
| CTL-16 | **Selected groups:** at first the whole flock is one group. Several groups can exist; in Send any number of them can be selected, or none (DEC-0072, was exactly one). The selected groups are sent together in Send; your own group follows you in Lead. How the leader of a group sent elsewhere is chosen is in [DEC-0036](../decisions/DEC-0036-leader-is-a-spark.md). |
| CTL-17 | **Zoom is smooth and harmless:** pinch moves smoothly between close-up and the whole map. Zooming never pauses play or changes the simulation. |
| CTL-18 | **No mode confusion:** the current mode is always visible (corner marks in Send, the mode chip, and a brief Lead/Send label with a ripple when switching; UI-003), and switching is never accidental. |
| CTL-19 | **Time never slows** (DEC-0046): flying is steering in real time, like a car. Was: while a finger is down in Lead, time eased to about 30% (DEC-0038); `time.slowFactor` stays on the tuning panel, at 1. |
| CTL-20 | **The leader never rests on a planet** (DEC-0061): in Lead, once its pushes are spent, a leader drifting slowly near a planet (within `lead.orbitReach` of its surface, slower than `lead.orbitCatch` × the orbit's speed) is taken by its engine into a circular orbit `lead.orbitAltitude` above it, the way round it was going, and the flock orbits with it. A push frees it. Flown in fast, it still hits (FLK-83), then lifts into orbit. |

## Reference feel

Mockup **UI-003 rev 2** (Send, Lead, groups and zoom; approved, DEC-0038): <https://claude.ai/artifact/WD6L3FptCvYfXNyjKrbqkT>. The flock's look stays UI-001 rev 4. Top speed in Lead is about 420 px/s, a full swipe adds about 25 px/s² of thrust (DEC-0065; mockup UI-005, <https://claude.ai/artifact/8ZAG23DYbgdSgRUDQ3dWGA>), the safe speed about 75 px/s. All numbers live in the tuning file ([tuning-reference.md](tuning-reference.md#controls)).

**As built:** Lead on your own spark since PH1.7 (DEC-0039): swipe to push (slow motion while a finger is down until DEC-0046 turned it off; the heavy-rocket engine since DEC-0046; thrust that stays on since DEC-0065), the heading line, the speed ring and pinch zoom. From DEC-0058 (UI-004 rev 9) until DEC-0065 the speed ring also showed where you were headed (a gold arc and dot) and the chip read `Lead · 160 → 246 px/s`; with thrust that stays on the ring shows only your speed, and nothing shows the thrust for now (the owner, DEC-0065). A second finger turns a swipe into a pinch, and a pinch never pushes. On a computer the mouse wheel zooms too, for testing. Send since PH1.9 (DEC-0043): double tap to switch, with a ripple, a brief Lead or Send label, the mode chip (top right) and corner marks in Send; in Send a drag moves the camera, a pinch zooms about your fingers, a tap sends the whole flock and the gold edge arrow glides the camera back to you. A single tap in Lead did nothing until DEC-0069; now a tap turns the engine off, so you stop speeding up and coast. Groups since PH1.12 (DEC-0068, UI-006 rev 2): in Send a tap on your group (on you or your sparks) opens the how-many card (the count, a slider, None, ¼, ½, ¾, All; it starts at half and remembers what you set); the chosen sparks glow and the others dim; a tap on space sends that many off as a group of their own while you stay, and closes the card; a tap on the group again closes it. A tap on space with the card shut moves your whole group, you in it. A group you sent shows its count, and while it travels a dashed gold line to its pulsing ring; tap it to select it (a cool ring round it, the chip reads `group of N`) and open its card; then a tap on space sends it, or the chosen part of it, and a tap on you calls it back. Groups merge where one stops beside another, not when they pass. Switching to Lead puts the selection back on your group. **DEC-0072 replaces this**; the rebuild follows mockup UI-007 rev 5: <https://claude.ai/artifact/JjcvdDBfiK9Tkk23k931pM>.

The earlier gravity controls were based on the **Fall** prototype (<https://claude.ai/artifact/Nm3pmqcJGv4Vj5mkhXjTr2>) and mockup UI-002; both are history now (DEC-0035).

## Open and future

- Accessibility alternatives must map onto the same commands. Send already works with any pointer; Lead needs a one-handed or switch-friendly thrust. See [accessibility.md](accessibility.md).
- Controller and keyboard support (backlog [EP-031](../roadmap/backlog.md)): the stick thrusts in Lead and moves a cursor in Send, using the same commands.
