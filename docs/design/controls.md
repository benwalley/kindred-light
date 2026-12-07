---
title: Controls and gestures
status: approved
owner: Project owner
last_updated: 2026-12-06
decisions: [DEC-0016, DEC-0018, DEC-0020, DEC-0032, DEC-0033]
---

# Controls and gestures

You steer the flock by choosing which way gravity pulls, starting from the part of the flock you touch. Each spark is its own physics body with its own light and keeps the last pull it received, so one swipe can stretch the flock, tear part of it away, or send one group one way and another group another way (DEC-0016). Controls serve **P1 (one gesture, endless depth)** above everything else.

## Play gestures

| Input | Effect |
|---|---|
| Touch part of the flock and swipe | The swipe's direction becomes "down" for the sparks near where the finger first touched, and the pull spreads to the sparks touching them ([FLK-40 to FLK-45](flock-and-light.md#the-grab-how-a-swipe-pulls-the-flock)). Swipe length sets strength: a short swipe is weak, about 150 px or more is full strength. |
| Hold, then swipe | Holding still before dragging grows how much of the flock the swipe grabs (from about 35 px around the touch to about 260 px over about 1 second). |
| Tap | Gravity off for the group you touch: it floats and keeps its momentum. |
| Finger down | Time slows to about 8% speed and the rest of the world dims. The sparks you are holding glow and stay bright, a faint ring shows the grab's reach, a gold line along your swipe shows its strength, and a dotted path previews where the held sparks will go (hollow dots if lifting now would float them). Each group shows its current pull as a small chevron. Lifting the finger commits. |
| Hold on a rock, then drag | On a settlement you are orbiting: drag toward the rock to **give** light, toward the flock to **attack** ([SOC-51](species-and-trust.md#meeting-a-settlement-from-orbit)). On an empty rock or your own outpost the flock rests on: drag toward the rock to **leave** sparks there, toward the flock to **call them back**. |

## Information gestures

Pinching and the Journal button handle information; see [information-and-journal.md](information-and-journal.md).

| Input | Effect |
|---|---|
| Pinch in on the flock | Close look at the flock (time nearly freezes). |
| Pinch in on a rock | That rock's card. |
| Pinch out | The map. |
| Journal glyph (top corner) | Pauses and opens the Journal. |

## Rules

| ID | Rule |
|---|---|
| CTL-01 | Play has exactly the gestures above. Any feature needing a new control is redesigned instead ([STD-D01](../process/development-standards.md)). |
| CTL-02 | A swipe shorter than the dead zone (about 16 px) is a tap, not a swipe. |
| CTL-03 | Swipe strength scales linearly from the dead zone up to full strength at about 150 px. (Curve shape is a tuning value.) |
| CTL-04 | While a finger is down, time runs at about 8% (DEC-0032) and the preview path is drawn from the held sparks' weighted center using the same simulation code, so the preview never lies (FLK-50). |
| CTL-05 | Lifting the finger commits the new gravity in the same frame. |
| CTL-06 | Give and leave/recall drag length sets the amount; how an attack is confirmed so it never happens by accident is decided with the orbit mockup before PH6.2. The amount is shown by a light stream between flock and rock, never a number. |
| CTL-07 | Hold-and-drag only starts when the flock is resting on that rock (empty rocks, your outposts) or orbiting it (settlements), so it can never fire by accident while just passing by. |
| CTL-08 | Every gesture is turned into a single command before reaching the simulation (`setGravity`, `float`, `give`, `attack`, `leave`, `recall`). `setGravity` and `float` carry the grab point and reach. The sim never sees raw touches. See [architecture](../technical/architecture.md#input). |
| CTL-09 | Touch targets outside play (the Journal glyph, Journal rows) are at least 44 px. |
| CTL-10 | The grab's reach is set by how long the finger stays still before it moves past the dead zone, measured in real time (not slowed time). Once the drag starts, the reach and the held sparks are fixed. |
| CTL-11 | A hold that starts on a rock is give/attack (or leave/recall on your own and empty rocks); a hold that starts on sparks is a grab (DEC-0018). |
| CTL-12 | On a populated rock, give and attack are chosen while orbiting it (DEC-0020); CTL-07's resting rule applies to empty rocks and your own outposts. |

## Reference feel

The swipe, slow motion and preview come from the **Fall** prototype that felt good: <https://claude.ai/artifact/Nm3pmqcJGv4Vj5mkhXjTr2> (swipe dead zone 16 px, full strength at about 150 px; Fall slowed time to 18%, the game slows it to about 8%, DEC-0032). Speeds are much slower than Fall's (DEC-0016, DEC-0032): full gravity about 180 px/s² and top speed about 160 px/s (Fall: 850 and 750). How aiming looks is mockup [UI-002 rev 2](ui-mockups.md#registry), on the flock of UI-001 rev 4. All of these live in the tuning file; see [tuning-reference.md](tuning-reference.md#controls). Built in PH1.1, first on one spark (DEC-0033).

## Open and future

- Accessibility alternatives (one-handed mode, hold-to-slow toggle, switch input) must map onto the same six commands. See [accessibility.md](accessibility.md). Inputs without a precise touch point (switch, keyboard, controller) grab the main group, or the whole flock, by default.
- Controller and keyboard support (backlog [EP-031](../roadmap/backlog.md)) maps a stick to gravity direction and a trigger to strength, using the same commands.
