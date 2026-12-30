---
title: Controls and gestures
status: approved
owner: Project owner
last_updated: 2026-12-30
decisions: [DEC-0018, DEC-0020, DEC-0035, DEC-0036, DEC-0038, DEC-0039, DEC-0040, DEC-0043, DEC-0044, DEC-0046, DEC-0058, DEC-0061, DEC-0062, DEC-0065, DEC-0066, DEC-0067, DEC-0068, DEC-0069, DEC-0070, DEC-0072, DEC-0073, DEC-0074, DEC-0080, DEC-0082, DEC-0113, DEC-0117, DEC-0119, DEC-0121, DEC-0122, DEC-0126, DEC-0127, DEC-0128, DEC-0129, DEC-0131]
---

# Controls and gestures

You move the flock in one of two ways (DEC-0035). In **Lead**, you fly one group: its leader spark stays in the middle of the screen while space moves around it, each swipe pushes it, and the group follows. **No spark is you** (DEC-0131): every group, the first included, is led by an ordinary spark of its own that can go out, and you can fly any group. In **Send**, you look around freely, tap groups to select them and hold on a point to send them there at a safe speed (DEC-0072). A double tap switches between them. Controls serve **P1 (easy to lead, risky to rush)** above everything else.

> **Changed:** you used to steer by choosing which way gravity pulls, starting from the part of the flock you touched (DEC-0016). That is gone, along with tap-to-float, the grab and the gravity preview (DEC-0035).

## Lead

| Input | Effect |
|---|---|
| Swipe anywhere | Pushes the leader in the swipe's direction. **The swipe's length sets the push's strength:** a short swipe nudges, a swipe to the full-length tick (about 150 px) pushes fully (DEC-0038). While your finger is down, a gold thread along the swipe shows its strength; time never slows, as when steering a car (DEC-0046). **A swipe is a small kick** (DEC-0080): a full swipe adds about 5.1 px/s to your speed at once, along it, and then you coast; you don't keep speeding up. About 83 full swipes take you from rest to top speed (DEC-0113). Swipes add up: a swipe across turns you a little, and a swipe back takes speed off. The leader never slows on its own: there is no friction in space (DEC-0040). (DEC-0065's thrust that stayed on is gone.) |
| Hold still | Brakes: hold a finger still anywhere for a moment and you slow to a stop; lift to coast at what speed is left (CTL-21, DEC-0082). The toast at the top says "Braking", and cool chevrons show ahead of you. Move the finger and it becomes a swipe. |
| Tap the planet you orbit | Opens its **planet card** (CTL-23, DEC-0119): put sparks on it, or take its sparks off. |
| Tap glowing rocks you are near | Opens their **card** (DEC-0128, PH4.7): pick who goes and mine them; the group you fly is already there. Anywhere else a single tap does nothing. |
| Double tap | Switch to Send. |
| Pinch | Zoom in or out; the camera stays on the leader. Play starts zoomed fully in (DEC-0080). |

The group you fly follows its leader and avoids planets on its own. Above the safe speed, avoidance can fail and sparks can hit things (FLK-80 to FLK-84).

## Send

| Input | Effect |
|---|---|
| Tap a group or its marker | Select it; taps on other groups add them; a tap on a selected group takes it off (DEC-0072, UI-007 rev 5). |
| Tap empty space | Deselect everything. With nothing selected, nothing is sent. |
| Hold on empty space | **Send** the selected groups there, at the safe speed. From `send.holdSend` (0.15 s) a toast at the top reads "Send Vega" (or "Send Vega and Lyra", "Send 3 groups"), with dashed lines from them to your finger; let go and they go, overlapping if need be. A marker shows the destination. They mill there when they arrive and go round planets in their way (PH1.10, DEC-0044). |
| Hold on | At `send.holdChoose` (1.2 s) a popup opens beside the point to **choose who goes**, the selected groups ticked. |
| Hold on a group | Call the selected groups to it; they join it there (DEC-0131; was a hold on your own spark, calling them back to you). |
| Tap a planet | Opens its **planet card** (CTL-23, DEC-0121), from anywhere: put on sparks from one of your groups, which fly there at the safe speed, or take its sparks off. |
| Tap glowing rocks | Opens their **card** (DEC-0127, PH4.7), from anywhere: pick the groups to send, and they fly there and mine them. |
| Hold on a planet | For now, send the groups beside it: the destination moves 80 px clear of its surface (DEC-0044). Meeting a settlement from orbit comes with PH6.2 (SOC-50). |
| Double tap a moving group | Stop it where it is and cancel its send. |
| Split (floating button, one group selected) | A card: a slider (stay \| split off), ¼, ½, ¾. The new group moves to a clear place beside the old one and is selected. The old group keeps its leader. Was: the how-many card (DEC-0067), and before that a loop drawn round sparks. |
| Merge (floating button, several selected) | They fly to the biggest group and become one, named "Merged Vega and Lyra" (DEC-0131: no group is yours to keep its name). Groups never merge on their own, except one called to another. |
| Info (small floating button, one group selected) | A popup beside the group: its name (editable), how many, what it is doing, its colour; more later. |
| Drag | Move the camera. Lift while still moving and it slides on that way, slowing to a stop; a touch catches it (CTL-22, DEC-0117). |
| Double tap | Switch to Lead, flying the selected group (the biggest if several are selected; with none, the one you flew last; DEC-0131). The camera glides to it, and it coasts on as it was going until you push. |
| Pinch | Zoom in or out. Zoomed all the way out is the map. |
| Tap the gold arrow at the edge | When the group you flew last is off screen, it points to that group: the camera glides back to it. |

Switching to Send brings the group you were flying to a stop where it is, braking from any speed down to the safe speed and then to rest, until you send it (UI-003, DEC-0043).

Every group shows a **marker**, in Lead as well as Send (DEC-0074): a small circle in its colour with its count, on a line from the group; markers of overlapping groups fan out; a group off screen is a tiny arrow in its colour at the edge. Names (after stars: Vega, Lyra…) show only in Info and the send toast (DEC-0072).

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
| CTL-08 | Every gesture is turned into a single command before reaching the simulation (`thrust`, `brake`, `send`, `join`, `split`, `merge`, `stop`, `name`, `colour`, `give`, `attack`, `putOn`, `takeOff`; DEC-0122); selecting is view state (DEC-0072). The sim never sees raw touches. Moving the camera and zooming are view state, not sim commands. Switching mode is a command (`mode`), because Lead and Send move the group differently (DEC-0043). See [architecture](../technical/architecture.md#input). |
| CTL-09 | Touch targets outside play (the Journal glyph, Journal rows) are at least 44 px. |
| CTL-10 | Removed: the grab's reach grew while the finger held still (DEC-0035). |
| CTL-11 | A hold that starts on a rock and then drags is give/attack (or leave/recall on your own and empty rocks); a long press that doesn't drag opens a card (DEC-0018, DEC-0035). |
| CTL-12 | On a populated rock, give and attack are chosen while orbiting it (DEC-0020); CTL-07's resting rule applies to empty rocks and your own outposts. |
| CTL-13 | **Double tap switches mode.** In Send, a single tap waits out the double-tap window (about 250 ms) before it sends, so switching never sends anyone; since DEC-0072 a tap in Send never sends (only a hold does), so that wait is no longer needed there. Taps are timed by when the finger lifted, so a slow frame can't split a double tap (DEC-0062). Switching to Send, the leader of the group you were flying slows to a stop no faster than its engine can speed it up (`lead.acceleration`, DEC-0046). Switching to Lead names the group to fly (DEC-0131). |
| CTL-14 | **Kicks:** a swipe's push points along the swipe and its strength comes from the swipe's length: nothing below the dead zone (a tap), then linear up to full at about 150 px, snapping to full above 90% and never below 8% (DEC-0038). It adds `lead.kick` × strength to the leader's velocity at once, along the swipe, and nothing more (DEC-0080): about 83 full swipes from rest to top speed, which holds (5.1 px/s a full swipe, DEC-0113; was 2.1, about 200). Pushes add up; one against the travel slows it. A single tap does nothing. Upgrades may raise the kick later ([OQ-26](../open-questions.md)). Between pushes the leader keeps its speed and direction: there is no friction in space (DEC-0040). Was: thrust that stayed on (DEC-0065), cut by a tap (DEC-0069); before that, a speed the engine built up at `lead.acceleration` (DEC-0046). |
| CTL-15 | **Send is always safe:** a sent group travels at the safe speed, never faster, so it always avoids what is in the way. Upgrades can raise the safe speed ([OQ-26](../open-questions.md)). |
| CTL-16 | **Selected groups:** at first the whole flock is one group. Several groups can exist; in Send any number of them can be selected, or none (DEC-0072, was exactly one). The selected groups are sent together in Send. In Lead you fly one group: the one selected when you double tapped (the biggest of several; with none, the one you flew last). **No spark is you and no group is yours more than another** (DEC-0131): each group is led by one of its own sparks, picked automatically (at a split, the one nearest where the new group goes); if it goes out the member nearest it leads, and it is never knocked loose, put on a planet or sent to mine, so a group keeps a leader while it has sparks. If the group you fly loses its last spark, play switches to Send. |
| CTL-17 | **Zoom is smooth and harmless:** pinch moves smoothly between close-up and the whole map. Zooming never pauses play or changes the simulation. Play starts at the closest zoom, 4.4× (`camera.zoomStart`, `camera.zoomMax`; DEC-0080), as a new game will start with one spark. Play's farthest zoom is `camera.zoomMin` (0.22×); past it the pinch goes on out to the map, `map.zoomMin` (0.007×), where your sparks become marks (PH4.6). On the map a drag moves the camera in Lead too (a swipe kicks nothing there), and pinching back in or **Back to you** returns it to the leader of the group you fly, or flew last (DEC-0126, DEC-0131). |
| CTL-18 | **No mode confusion:** the current mode is always visible (corner marks in Send, the mode chip, and a brief Lead/Send label with a ripple when switching; UI-003), and switching is never accidental. |
| CTL-19 | **Time never slows** (DEC-0046): flying is steering in real time, like a car. Was: while a finger is down in Lead, time eased to about 30% (DEC-0038); `time.slowFactor` stays on the tuning panel, at 1. |
| CTL-21 | **Hold to brake** (DEC-0082, mockup UI-010): in Lead a finger held still for `input.brakeHold` (0.25 s) sends `brake` on, and the leader slows at `lead.brake` (60 px/s², the heavy rocket) along its way until it stops; lifting, or moving the finger past the dead zone, sends `brake` off and it coasts on (a moved finger carries on as a swipe). A hold that braked is never a tap. Ignored in Send; switching mode ends it. While braking a planet's orbit lets the leader go (CTL-20). Shown by the cool toast "Braking · lift to coast" ("Stopped" once still) with a bar for the speed shed, and cool chevrons ahead of the speed ring. |
| CTL-20 | **The leader never rests on a planet** (DEC-0061): in Lead, with no push for `lead.orbitRelease` (2 s, DEC-0080), a leader drifting slowly near a planet (within `lead.orbitReach` of its surface, slower than `lead.orbitCatch` × the orbit's speed) is taken by its engine into a circular orbit `lead.orbitAltitude` above it, the way round it was going, and the flock orbits with it. A push lets it go for `lead.orbitRelease`; a swipe adds far less speed than a planet's pull takes away (DEC-0080), so leaving takes many swipes in a row. Flown in fast, it still hits (FLK-83), then lifts into orbit. |
| CTL-23 | **The planet card** (DEC-0119, mockup UI-019): in Lead, while the leader of the group you fly orbits a planet (CTL-20), a tap on that planet opens a small card, in one fixed place above the dock (it may cover the planet; DEC-0121): how many of your sparks go **onto** it, or how many of its sparks come **off**, with a slider and ¼, ½, ¾, All. Sparks taken off make a new group beside it or join a group orbiting there. The card shows how many sparks it takes to take the planet; on your first, empty planet one spark settles it (WLD-20). In **Send** a tap on any planet opens the same card, orbiting or not: Put on picks which group's sparks go (the selected group first) and they fly there at the safe speed (DEC-0121). The same card will attach to and help other planets (OQ-34, OQ-41), and gains a row for setting crystals from your stores into a planet you hold (DEC-0127, OUT-16; built PH4.7 as UI-021 rev 2's crystal row, DEC-0128, DEC-0129). Its look and wording are UI-019's. Amends DEC-0067: Lead stays gestures only, save this tap. |
| CTL-22 | **A flung camera slides** (DEC-0117): in Send, a drag lifted while the finger is still moving (faster than `camera.flingMin`, 150 px/s, over the last `camera.flingWindow`, 0.08 s) keeps the camera moving that way at the finger's speed (at most `camera.flingMax`), slowing at `camera.flingFriction` (3 per s) so it slides about speed ÷ 3 px and stops below `camera.flingStop`. A finger that paused before lifting doesn't slide. A new touch, the edge arrow or switching mode stops it; reduced motion turns it off. View state only, like every camera move (CTL-08). |

## Reference feel

Mockup **UI-003 rev 2** (Send, Lead, groups and zoom; approved, DEC-0038): <https://claude.ai/artifact/WD6L3FptCvYfXNyjKrbqkT>. The flock's look stays UI-001 rev 4. Top speed in Lead is about 420 px/s, a full swipe adds about 5.1 px/s at once (DEC-0080, DEC-0113; was thrust that stayed on, DEC-0065, mockup UI-005, <https://claude.ai/artifact/8ZAG23DYbgdSgRUDQ3dWGA>), the safe speed about 75 px/s. All numbers live in the tuning file ([tuning-reference.md](tuning-reference.md#controls)).

**As built:** Lead on your own spark since PH1.7 (DEC-0039): swipe to push (slow motion while a finger is down until DEC-0046 turned it off; the heavy-rocket engine since DEC-0046; thrust that stayed on from DEC-0065; small kicks since DEC-0080), the heading line, the speed ring and pinch zoom. From DEC-0058 (UI-004 rev 9) until DEC-0065 the speed ring also showed where you were headed (a gold arc and dot) and the chip read `Lead · 160 → 246 px/s`; with thrust that stays on the ring shows only your speed, and nothing shows the thrust for now (the owner, DEC-0065). A second finger turns a swipe into a pinch, and a pinch never pushes. On a computer the mouse wheel zooms too, for testing. Send since PH1.9 (DEC-0043): double tap to switch, with a ripple, a brief Lead or Send label, the mode chip (top right) and corner marks in Send; in Send a drag moves the camera (lifted while moving it slides on, DEC-0117), a pinch zooms about your fingers, a tap sends the whole flock and the gold edge arrow glides the camera back to you. A single tap in Lead did nothing until DEC-0069, which made it turn the engine off; since DEC-0080 there is no engine left on, and it does nothing again. Play starts zoomed fully in (DEC-0080). Groups since PH1.12, rebuilt to UI-007 rev 5 (DEC-0072, DEC-0073; <https://claude.ai/artifact/JjcvdDBfiK9Tkk23k931pM>): in Send a tap on a group or its marker selects it (or takes it off) and a tap on space deselects everything, at once; a hold on space from 0.15 s shows the toast and lines and sends on letting go, and at 1.2 s opens the chooser; a hold on you called the selected groups back (a hold on any group since DEC-0131); a double tap on a moving group (within 0.35 s) stops it and undoes the first tap. Split, Merge and Info float at the bottom right while groups are selected. Markers and tiny edge arrows show in both modes (DEC-0074; in Send only until then); the selected groups keep UI-003's cool glow under UI-007's dashed rings (the owner kept it). The how-many card (UI-006, DEC-0067) and merging where one group stops (DEC-0068) are gone. **Since DEC-0131** there is no spark that is you: Lead flies any group (double tap in Send with it selected), its leader drawn like any spark (the gold glow on your spark is gone); a hold on any group calls the selected groups to it; if the group you fly is wiped out, play switches to Send.

The earlier gravity controls were based on the **Fall** prototype (<https://claude.ai/artifact/Nm3pmqcJGv4Vj5mkhXjTr2>) and mockup UI-002; both are history now (DEC-0035).

## Open and future

- Accessibility alternatives must map onto the same commands. Send already works with any pointer; Lead needs a one-handed or switch-friendly thrust. See [accessibility.md](accessibility.md).
- Controller and keyboard support (backlog [EP-031](../roadmap/backlog.md)): the stick thrusts in Lead and moves a cursor in Send, using the same commands.
