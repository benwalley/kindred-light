---
title: Sound and haptics
status: draft
owner: Project owner
last_updated: 2026-12-06
decisions: []
---

# Sound and haptics

Sound arrives properly in PH8. A placeholder sound for the freeing moment comes in PH5. Music direction is open ([OQ-04](../open-questions.md)).

## Direction (starting point)

Soft, procedural, low cost. Sound should feel like the light looks: chimes, swells and breath rather than effects that "hit".

| ID | Rule |
|---|---|
| AUD-01 | Built on the Web Audio API with procedural synthesis where possible, so the bundle stays small ([performance-budget.md](../technical/performance-budget.md)). |
| AUD-02 | Every light loss has an audible cue (LGT-06), quiet for small losses and clear for a spark going out. |
| AUD-03 | Big moments get a swell of sound (VIS-R03). |
| AUD-04 | Audio starts only after the first user gesture (browser rule) and fades in, never blasts. |
| AUD-05 | Separate volume controls for music, effects and ambience in Settings; respects the device's silent mode where the platform allows. |
| AUD-06 | Haptics on Android where supported. iPhone browsers don't offer web vibration, so nothing in the game may rely on haptics. |
| AUD-07 | Sound is never required to play: every audio cue has a visual counterpart. |

## Sound map (to fill in during PH8)

| Event | Sound idea | Haptic (Android) |
|---|---|---|
| Swipe commits | Soft pitch matching gravity strength | Very light tick |
| Soft landing | Quiet chime cluster | None |
| Scatter | Breathy scatter | Light |
| Hard impact / light loss | Dull, short tone | Medium |
| Spark goes out | Single falling note | Medium |
| Freeing a rock | Swell and resolve | Pattern |
| Beacon lit | Long rising chord | Pattern |
| Ambience per ring | Distinct drone or texture per ring | — |

## Future extensions

Adaptive music that layers with flock size, lit regions and danger ([EP-022](../roadmap/backlog.md)); haptics design pass ([EP-023](../roadmap/backlog.md)).
