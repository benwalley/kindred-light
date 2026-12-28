---
id: DEC-0104
title: Quality tiers from measured frame time (PH3.3 build)
status: Accepted
date: 2026-12-27
deciders: [Lead developer]
supersedes: []
affects: [docs/technical/rendering.md, docs/technical/save-system.md, docs/technical/modularity.md, docs/technical/testing-strategy.md, docs/technical/architecture.md, docs/technical/performance-budget.md, docs/design/tuning-reference.md, docs/design/ui-mockups.md, docs/roadmap/phases.md, docs/roadmap/backlog.md, src/app/quality, src/platform/device-prefs.ts, src/render/quality, src/render/effects, src/render/shaders/sky.frag, src/render/play-scene.ts, src/main.ts, src/debug, src/config/tuning.ts]
---

# DEC-0104: Quality tiers from measured frame time (PH3.3 build)

## Context

VIS-R02 says the game picks a quality tier automatically from measured frame time, and REN-04 that every pass has a cheaper version each tier names. PH3.1 and PH3.2 built the passes with their cheaper settings as tuning values; nothing chose between them. PH3.3 builds the choosing, and a test that no frame draws more than `fx.skyStrips` strips of the nebula cache (PH3.2's browser test saw that caches were drawn in strips, not how many a frame; DEC-0079).

Four things made the plain plan (drop a tier when frames are slow, climb when they are fast) unsafe:

- **Screens differ.** rAF runs at 60 Hz on the owner's iPhone in Safari, at 90 to 144 Hz on other phones, and at 30 Hz in iOS Low Power Mode. A fixed 60 fps budget would drop every tier on a phone in Low Power Mode, where drawing less can't make frames come faster.
- **Lower tiers may not help.** On a phone bound by the sky's full-screen pass, T3, T2 and T1 cost the same (they differ only in how the nebula cache is drawn, a few strips a frame); only T0, with no sky, is faster. A rule that undoes any drop that didn't help would stop at T3 for ever.
- **A tier change must not hitch.** Lowering `fx.skySteps` or raising `fx.skyRes` changed the nebula cache's settings key, which drew the whole cache in one frame: the change meant to help would stall a frame each time.
- **The approved look is the owner's.** A lower tier changes what the player sees (STD-17), and the owner's phone must keep the full look, with no flicker and nothing written to storage.

## Options considered

| Option | Pros | Cons |
|---|---|---|
| **Measure frame times in windows against 60 fps, or a screen capped at 30 (Low Power Mode) at its own rate; descend while slow, keep the best tier at the bottom; climb on long good play with backoff** | Holds on every screen rate and in Low Power Mode, even switched on mid-play; finds T0 for a phone bound by the sky; goes back when nothing helped; cheap and allocation-free | More states than a simple threshold; a GPU-bound phone at a steady 30 fps keeps its tier (it can't be told from Low Power Mode without skipping frames) |
| Average frame time against 16.7 ms, drop and climb with hysteresis | Simple | Drops every tier in Low Power Mode and on a busy 120 Hz phone; can't tell that a drop didn't help |
| A probe: skip drawing for a few frames to measure the GPU alone | Tells a GPU-bound 30 fps from Low Power Mode | Frames not drawn are visible; a look change the owner hasn't approved |
| Benchmark once at boot and never change | No flicker | Thermal throttling and heavy scenes come later; a wrong first guess stays |

## Decision

- **Tiers are caps on the tuned values** (`render/quality/tiers.ts`). T3 draws `fx.*` exactly as tuned, the approved look; T2 caps the sky's samples (`quality.t2SkySteps` 24), bloom (÷ ≥ 4, ≤ 1 pass) and trails (≤ 0.12 s, 6 places); T1 adds ≤ 16 samples and a half-size cache, a light map ÷ ≥ 8, no bloom and shorter trails; T0 adds the sky and trails off (the star tile shows). Caps only lower a count, raise a divisor or turn a pass off, and add up from T2 down; look dials and danger cues are never touched (VIS-R01). Followers keep their short glow at T0 (`quality.t0Glow` 1, as approved); dropping it is the owner's call. Every pass reads the capped values (`effects.drawn`), never `tuning.fx` itself.
- **Who picks is swappable** (MOD-03): a `QualityGovernor` interface with models `budget` (default) and `fixed`, by `quality.model`, and a contract suite every model passes (MOD-04). A ladder skips a tier that would draw at the same cost as its neighbour (every pass it caps already off, or no WebGL).
- **`budget` judges 2 s windows** (`quality.window`) of frame times in a histogram. A frame is slow past 1.4 frames at `quality.fps` (`slowOver`; 60 fps), never under 24 ms (`slowMin`): no screen is held to its own rate above 60, a phone whose every frame beats about 42 fps is left alone, and a steady 36 or 40 fps on a 120 or 144 Hz screen is slow. **Low Power Mode:** the display's period is the fastest twentieth of a window's frames, the fastest of the last 30 s of windows; at 33.3 ms (`lowPowerFps` 30, from 4 ms under to 2 ms over for rAF's late, whole-ms timestamps) the screen's own rate is capped and frames are judged against 30 fps. Two windows in a row at the cap after faster ones show it was switched on mid-play (the first isn't judged), and a window whose frames changed rate only once or twice isn't judged, so switching it on, off or both never starts a descent; a descent or a climb is judged at the cap only if the screen was capped when it began. A window is **over** when more than 20% of frames are slow (`dropShare`), or of its time is lost to stalls that count, unless the sim alone, per step, would need three quarters of a frame at `quality.fps` (`simBound`): then it is **sim**-bound and nothing moves. Two over windows in a row start a **descent**: drop a rung, wait `settle` (1.5 s, the cache redraws in strips), judge 2 windows; keep the tier if all got faster (neither over nor sim-bound), else drop again; at the bottom still slow, keep the highest tier whose frames were within 1/0.9 of the fastest seen and wait 30 s, doubling to 10 min, before another descent. When nothing helped that is where it started, the one move of more than a rung, which brings the sky back from T0 mid-play on a phone slow even there. 30 s of good windows (`climbAfter`) try the tier above; any window not good goes straight back and doubles that wait, so a phone at the edge settles. It never climbs out of T0. Not judged: the first 3 s; 1 s after a return from the background or a hiccup (a stall over 250 ms with no other in 5 s and fewer than 3 in 8 frames), with a new window after; the frame that holds a cache drawn whole; and while the tuning panel is open. Stalls closer together are the phone's pace and count. The fixed rules here (the twentieth, 15 windows, the cap's band, the stall counts, the 0.1 s) are named constants in `budget.ts` and `quality.ts`; every number to tune is under `quality.*`.
- **The tier is remembered per device** (SAV-06): `{v: 1, tier, at}` under `quality` in one JSON object in localStorage per build path (`kindred-light:prefs`, as DEC-0028 keeps tuning edits), read synchronously at boot so the first frame is drawn at it. Written only when the governor decides on a tier below T3, never for a forced tier; deciding on T3 clears it (every phone starts there), so a phone that keeps T3 never writes. Automatic again after a forced tier starts from the last decision. A phone that settled at T0 starts at T1 after 48 h (`retryHours`) to find its way back up. The world save is untouched.
- **A tier change never draws the nebula cache whole.** Scheduling moves into a pure `NebulaPlan` (`render/effects/nebula-plan.ts`) with versions instead of a settings key: a look edit (a tuning panel dial) still draws at once; a change of grade (`skyRes`, `skySteps`, which tiers set) draws a new cache in strips like any other, from where the next would start. The sky fades out over `quality.fade` (0.6 s) through a new `uAlpha` uniform (sky.frag; a custom shader ignores a mesh's alpha) while the star tile fades in, letting its cache go at once if the view leaves it meanwhile, and coming back it draws its first cache in strips and fades in from nothing. Only the game's first frame draws it whole with nothing shown. Spare cache textures are only ever the size last taken.
- **Held at T3 until the owner approves the lower tiers** (`quality.force` 3; −1 is automatic): nothing the player sees changes with this build. The owner tries T2, T1 and T0 on the phone with `quality.force` and then automatic with −1; switching automatic on is a one-line change.

## Consequences

- Phones that can't keep up find a tier that can, and the owner's phone keeps the full look with no change and no writes.
- How a frame's strips are scheduled is now unit-tested over 20,000 frames with the camera, the zoom, the tier and the sky changing, not only seen in a browser.
- A GPU-bound phone at a steady 30 fps keeps its tier, from the start or when a heavy scene brings it there mid-play: without skipping frames it can't be told from Low Power Mode. A frame pace that lets every tier aim for a steady 30 fps on purpose (instead of a ragged 40) is left for the low-end check (EP-046).
- The player's override in Settings arrives with Settings (PH4.6); until then `quality.force` on the tuning panel holds a tier.
- Pillars: P5 (beauty) is kept by holding T3 by default and by tiers that only cap the approved look; P4 (one world) is untouched (the world save doesn't change). DEC-0079: a frame's quality work is a fixed histogram and a few comparisons, allocation-free, and nothing grows with the world or play time.

## Follow-up

- [x] Docs updated: rendering.md, save-system.md, modularity.md, testing-strategy.md, architecture.md, performance-budget.md, tuning-reference.md, ui-mockups.md, phases.md, backlog.md (EP-046)
- [x] Changelog line added
- [x] Code and tests: `app/quality/`, `platform/device-prefs.ts`, `render/quality/tiers.ts`, `render/effects/nebula-plan.ts`; tests `ph3-3-*`, `quality-governor.contract.ts`, `tests/e2e/ph3-3-quality.spec.ts`
- [x] Reviewed twice before commit; fixed, each with a test: high-refresh screens at a steady 36 to 40 fps; Low Power Mode switched on mid-play, in a descent, for a moment, and with noisy timestamps; stalls at the phone's own pace; sim-bound drops and climbs; a check that began uncapped judged so to the end; edge phones deciding once an hour; redraw and resume rests; T3 never stored; spare textures; the fade-out edge
- [x] The owner looked at T2, T1 and T0 on the phone, kept `quality.t0Glow` 1 and approved switching `quality.force` to −1 (DEC-0105)
