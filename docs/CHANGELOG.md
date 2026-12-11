---
title: Changelog
status: living
owner: Lead developer
last_updated: 2026-12-11
---

# Changelog

All notable changes to the game and its docs. Newest first. Builds use semantic versioning (`0.<phase>.<patch>` until 1.0; see [process/workflow.md](process/workflow.md#versioning)).

Sections per entry: **Added**, **Changed**, **Fixed**, **Tuning**, **Save format**, **Performance**, **Docs**. Reference IDs (`PH1.2`, `LGT-03`, `DEC-0012`).

## Unreleased

### Added

- **Send** (PH1.9, CTL-13, CTL-15, CTL-18, FLK-81, DEC-0043), as approved in UI-003 rev 2. Double tap anywhere to switch between Lead and Send: a ripple where you tapped, a brief **Lead** or **Send** label, a mode chip at the top right (`Lead · 120 px/s · safe`, or `rushing` in warm amber; `Send · you + 99`) and cool corner marks while in Send. Switching to Send brings the flock to a stop where it is; in Send the camera is yours: drag to look around, pinch to zoom about your fingers, and time never slows. Tap a point to send the flock there at the safe speed (75 px/s): a cool ring where you tapped, then a dashed gold line to a pulsing gold ring until it arrives. It slows as it arrives and mills there. The flock glows cool while it is the one you would send, with a cool ring round you. Off screen, a gold arrow at the edge points to you; tap it and the camera glides back. Double tap again for Lead: the camera glides back to you and you coast on as you were going. A single tap waits out the double-tap window before it sends, so switching never sends anyone.
- `window.klDebug` offers `mode()` and `order()` in debug builds; `npm run screenshot` also captures Send.

- **A hundred sparks follow you** (PH1.8, FLK-80, DEC-0042), as in UI-003 rev 2. At rest they settle round your leader in a slowly turning swarm; flying, they gather behind you and keep up, to your top speed. They keep a little apart and shimmer, so the swarm never looks frozen. Where they start is set by the world's seed, the same every time.
- Flocking keeps its guarantees around any model (FLK-20 to FLK-22): it never moves the group as a whole, never pushes a spark faster than 150 px/s against its group, and fades near surfaces (from PH1.10). New contract suites check every steering and flocking model, and every system now proves it writes only the state it owns (MOD-02).
- Debug builds: the overlay shows the spark count. `npm run bench` times a sim step at 300 and 1,000 sparks (0.06 and 0.22 ms on a desktop); CI compares it with the commit before.

- **Lead** on one spark, you (PH1.7, CTL-14, CTL-17, CTL-19, DEC-0039), as approved in UI-003 rev 2 (DEC-0038). Your leader glows in the middle of the screen while space moves around it. Swipe anywhere and lift: the leader gets a push along the swipe, stronger for a longer swipe (full at 150 px); pushes add up, so along your travel you go faster, across it you turn, against it you slow down, up to a top speed of about 420 px/s, and between swipes you coast. While your finger is down, time eases to about 30%; a gold thread under the finger shows the swipe's strength with a tick at full length, and a gold arrow from the leader shows the push, with a dashed line along the heading it would give. Each push leaves a gold ring where it happened. Faint dots ahead show where you will coast in the next 1.6 s, and a speed ring round the leader fills with speed, amber past the safe speed (75 px/s), where the leader warms to amber too. Pinch to zoom in and out (the mouse wheel zooms on a computer); the camera stays on you.
- The heading line is the simulation's own movement code run on a copy, so it shows exactly where the leader coasts (tested point by point).
- A **Steering** system and a `Thrust` event; `getLeader` and `headingPath` queries (DEC-0039).

- The Fall controls at the game's speeds (PH1.1, CTL-01 to CTL-05, DEC-0033), on one spark until the flock arrives in PH1.2. Touch anywhere: time eases to 8% and the world dims; drag: a gold thread shows the swipe's strength, with a tick at full (150 px), and dots preview where the spark will go; lift: the swipe's direction becomes its gravity, at its strength. Lift without dragging past 16 px: it floats and keeps its momentum, with a dashed pulse, and the dots show hollow while a lift would float. A chevron on the spark shows its current pull while aiming, and the last preview fades out after lifting. The camera follows a little ahead, over a slow star field. Drawn as approved in UI-002 rev 2.
- The preview is the simulation's own movement code run on a copy, so it shows exactly where the spark goes (tested point by point, FLK-50).
- First simulation systems (DEC-0033): Input apply, Grab and Integrate, with the spark arrays, invariants for spark values, and the `previewPath`, `getFlockSummary` and `getSparkArrays` queries.

### Changed

- Switching mode is now a simulation command (`mode`), so a logged command list replays a session that switches (CTL-08, DEC-0043).
- A touch that has left the dead zone stays a swipe or drag even if it comes back to where it started; before, lifting there counted as a tap (CTL-02, DEC-0043).
- Debug builds: the mode chip sits below the performance overlay.
- The gravity controls are gone (DEC-0035, DEC-0039): no more pulling the flock by gravity, floating with a tap, dotted gravity preview, pull chevron or slow-motion dim. Their systems and queries went with them (Grab, the per-spark pull, `previewPath`, `getFlockSummary`). A tap does nothing until Send arrives (PH1.9).
- Debug builds: `window.klDebug` now offers `leader()` and `zoom()` instead of `flock()`. `npm run screenshot` also captures Lead in flight and mid-swipe.
- Slow motion now eases in and out (`time.slowEase`) instead of switching, as in the Fall prototype; with reduced motion it still switches at once (STD-12). It is no longer a simulation command (DEC-0033).
- Debug builds: the display check is off by default, with a **Display check** switch on the tuning panel; `window.klDebug` gives tests a read-only look at the flock.
- The e2e check that the loop runs 120 steps a second now times steps against the page's own clock (`window.klDebug.tick()`), so it stays accurate when frames are slow, as with software WebGL in CI (PH1.1, SIM-04).

### Performance

- The play screen fills no full-screen layer each frame: the star field is small sprites and the slow-motion dim fades the stars instead of covering the screen. The first PH1.1 build drew both full screen and ran under 10 fps on CI's software renderer (PH1.1, PERF-02).

### Tuning

- Send (PH1.9, DEC-0043), from UI-003 rev 2: new keys `send.response` 4 per s, `send.arriveGain` 1.4 per s, `send.arriveRadius` 6 px, `send.leaderMargin` 1.08, `send.brake` 240 px/s², `send.followMargin` 1.05, `input.doubleTapWindow` 250 ms, `input.doubleTapReach` 34 px, `camera.ease` 6 per s, `camera.lockTime` 0.67 s.
- Following (PH1.8, DEC-0042), from UI-003 rev 2 (tuning-reference.md#following-ph18): `follow.behind` 0.18 s, `follow.radius` 16 px, `follow.radiusPerSpark` 5.2 px, `follow.spin` 0.25 rad/s, `follow.gain` 2.2 per s, `follow.matchLeader` 0.9, `follow.response` 5 per s, `follow.speedOverTop` 1.15, `follow.speedExtra` 20 px/s, `avoid.agility` 240 px/s², `flock.count` 100, `flock.startRadius` 60 px, `flock.startX` -30 px, `flock.separationRadius` 9 px, `flock.separation` 150 px/s², `flock.shimmer` 26 px/s² (`shimmerRateX` 1.7, `shimmerRateY` 1.3 rad/s, `shimmerSpread` 0.4), `flock.maxRelativeSpeed` 150 px/s, `flock.surfaceFadeTime` 0.15 s.
- No friction in space: the leader no longer slows while coasting (`lead.drag` 0, was 0.12 per s; CTL-14, DEC-0040). Swipe against your travel to slow down.
- Lead (PH1.7, DEC-0038, DEC-0039): new keys `lead.thrust` 140 px/s, `lead.topSpeed` 420 px/s, `lead.drag` 0.12 per s, `lead.headingHorizon` 1.6 s, `send.safeSpeed` 75 px/s, `camera.zoomMin` 0.22 and `camera.zoomMax` 2.2. Slow motion while a finger is down is now about 30% (`time.slowFactor` 0.3, CTL-19). `flock.maxSpeed` is now the limit for every spark, 500 px/s (was the top speed, 160). Removed: `gravity.full`, `grab.pullRate`, `preview.horizon`, `camera.lookAhead`, `camera.follow`. Debug builds: a tuning panel edit saved on the device for a removed key is ignored; one for `time.slowFactor` or `flock.maxSpeed` still wins until reset.
- New keys (STD-02, DEC-0033): `gravity.full` 180 px/s², `flock.maxSpeed` 160 px/s, `grab.pullRate` 6 per s, `input.swipeDeadZone` 16 px, `input.swipeFullLength` 150 px, `input.swipeFullSnap` 0.9, `input.swipeMinStrength` 0.08, `time.slowEase` 14 per s, `preview.horizon` 2.6 s, `camera.lookAhead` 0.35 s, `camera.follow` 2.2 per s.
- Slow motion while a finger is down is now 8% of real time, was 18% (`time.slowFactor` 0.08, CTL-04, DEC-0032). Debug builds: a tuning panel edit saved on the device still wins until reset.

### Docs

- PH1.9 done: the owner confirmed Send on the phone.
- PH1.8 done: the owner confirmed the following flock on the phone. PH1.9 built (DEC-0043): switching mode becomes a command, amending CTL-08; CTL-02 keeps a drag a drag; the group's order (simulation.md, architecture.md input table, the contract table in modularity.md); FLK-81 as built; Send's tuning (tuning-reference.md); "Order" in the glossary.
- PH1.7 done: the owner confirmed Lead on the phone. PH1.8 built (DEC-0042): step order, spark data, steering and flocking models, spatial hash and random streams (simulation.md), the contract table (modularity.md), contract suites and the benchmark (testing-strategy.md, performance-budget.md), current following values (tuning-reference.md).
- Portrait only on phones (DEC-0041, closes OQ-10); a "turn your phone" hint for landscape is planned for PH9.2, mockup first.
- UI-003 approved; rev 2 makes the swipe's length set the push and raises the top speed to about 420 px/s (DEC-0038, closes OQ-28). P2 confirmed: "The flock is the character, and you fly with it" (DEC-0036 accepted).
- Mockup UI-003 (Send and Lead) for approval: `prototypes/send-lead-mockup.html` (PH1.6, DEC-0035).
- The owner answered the scope's control questions. **Send and Lead replace gravity steering** (DEC-0035): P1 becomes "Easy to lead, risky to rush"; controls, flock-and-light (new FLK-80 to FLK-86 for following and avoiding; the grab FLK-40 to FLK-46 removed), information-and-journal (pinch is zoom, cards on long press), onboarding, glossary, tuning-reference and AGENTS.md rewritten; PH1 becomes "Flock travel" with new steps PH1.6 to PH1.13. **The leader is a spark, at first you** (DEC-0036, proposed until the owner confirms the new P2). **Space with planets, one new encounter per ring** (DEC-0037). DEC-0016 and DEC-0032 superseded. Open questions OQ-23 to OQ-31 added. Technical docs carry a banner until the new code lands.
- Scope proposal DEC-0034: travel and meeting become the focus instead of gravity steering (Send and Lead controls, zoom, avoidance, a Gloom species, fighting, per-spark light capacity, upgrades), with questions for the owner. PH1 is paused after PH1.1 until they are answered.
- Recorded the PH1.1 choices (DEC-0033); updated the contract table (modularity.md), commands, step order and a new Preview section (simulation.md), the Input section (architecture.md), a Play screen section (rendering.md), the tuning reference's PH1.1 keys and current values, controls.md, and PH1.1 and PH1.4 in phases.md.
- UI-002 approved with the recommended options (Thread, Dots, Dim world, pull chevrons while aiming), with a slower flock (top speed about 160 px/s, gravity about 180 px/s², impact limits about 55 and 105 px/s) and slow motion about 8% (DEC-0032). UI-002 rev 2 shows them, with a speed slider. Updated controls, tuning reference, flock and light, glossary, mockup registry, PH1.0 and AGENTS.md.
- PH1 started. Mockup UI-002 (swipe, slow motion and preview, PH1.0) is published and awaiting the owner's approval: `prototypes/swipe-preview-mockup.html`, <https://claude.ai/artifact/Kt16pFAHiA1ZiR1ATQutDE>. Added to the mockup registry; the danger tint stays a separate mockup before PH2.2.
- The official test device is the iPhone 17 (DEC-0031, closes OQ-05); added RISK-10 (the test phone is faster than the target phone). The owner confirmed the PH0 gate: PH0 is done.

## 0.0.1 (2026-12-06): PH0 Setup

### Added

- Docs check (PH0.6): `npm run docs:check`, part of `npm run check` and CI, fails on a doc without its header, a decision log out of order or with an unknown status, a supersede that points nowhere, a decision record out of step with its log line or the records index, a `DEC-nnnn` or `OQ-nn` that doesn't exist (in docs, code or tests), a relative link to a missing file or heading, or a changelog without an Unreleased section (DEC-0030). No visible change.

- CI and preview builds (PH0.5): every push is type checked, linted, format checked, tested (unit, contract, knockout and Playwright smoke tests) and built, and the bundle is checked against the 500 KB budget (PERF-06, `npm run size`; 174 KB now). If it passes, the build is published to GitHub Pages: `/kindred-light/` lists the builds, `/main/` is main, `/b/<branch>/` each branch (DEC-0028). Tuning panel edits are now kept per build, so one preview's edits never change another's.
- Simulation skeleton (PH0.4): the game loop now steps a real simulation pipeline. Systems declare contracts (what they read, own, consume and emit), the step order is checked whenever it is built or a system is switched off (MOD-08), events pass between systems through a typed-array buffer, render and UI read through queries (MOD-06), and debug invariants run after every system in the dev server and with `?debug` (MOD-09). Shared contract suites (MOD-04) and knockout runs (MOD-07) are in place and wait for the first systems (DEC-0026). No visible change: the pipeline has no systems yet.
- Game loop (PH0.3): the screen now redraws every frame, and the simulation runs at a fixed 120 steps a second underneath it, with at most 6 catch-up steps per frame; slow time (CTL-04) and pause (TEC-12) are supported, and nothing runs while the app is in the background (TEC-10, TEC-11, DEC-0025). No visible change for players: the simulation is still empty.
- `src/config/tuning.ts` (STD-02): every gameplay number with its range, unit and rule ID. Starts with `sim.hz`, `sim.maxStepsPerFrame` and `time.slowFactor`.
- Developer tools with `?debug` (STD-07): a performance overlay (fps, frame, sim and render time with peaks, steps per frame, draw calls, tick, time scale, dropped time; over-budget numbers in red), and a **Tune** panel generated from the tuning file, with Slow time and Pause switches. Panel edits apply live and are kept on the device. The display check's dot now circles once every 4 sim seconds. The tools download only with `?debug`.
- `npm run screenshot` also captures the tuning panel open.
- Full-screen canvas (PH0.2): PixiJS 8.23.0, WebGL, follows rotation, window resizes and mobile toolbars, draws at the device pixel ratio capped at 2 (REN-02, REN-08). Add `?debug` to the URL for a developer test pattern showing the size and resolution in use. No visible change for players: the screen is still black (DEC-0024).
- `npm run screenshot`: builds the game and saves phone-sized portrait and landscape screenshots, so dev sessions can check what the screen looks like (PH0.2).
- Project setup (PH0.1): Vite, TypeScript (strict), ESLint, Prettier, Vitest and Playwright, with `npm run check` running type check, lint, format check, unit tests and build. The sim import-boundary rule (STD-01, TEC-01, SIM-01, STD-03) is enforced by ESLint and by a DOM-free type check of `src/sim`, and a test proves the lint rules fire. A Playwright smoke test boots the built app in a phone viewport. No visible change yet: the page is black (DEC-0023).

### Docs

- Confirmed the docs workflow for commits straight to `main` (PH0.6, DEC-0030): added "Landing a step on main" to workflow.md (what the machine checks, what each step's hand-over gives the owner) and the one-time GitHub Pages setting; added step 7 "Check it" to the docs README's change steps; noted the check in STD-10 and AGENTS.md; gave the decision records index its header; moved a note out of DEC-0017's status cell; marked PH0.6 done. The first preview deploys are live, so PH0.5 is done and PH0 is at its gate.

- Work is now committed straight to `main`, without feature branches or PRs by default; CI checks every push and the owner reviews each step on the `main` preview (DEC-0029). Updated workflow.md, STD-11 and STD-16, PH0.6 and OQ-15.
- Recorded the CI and preview layout for PH0.5 (DEC-0028); added the preview URLs to workflow.md and the README, SAV-09 (the world save is scoped by build path) to save-system.md, and when the sim benchmark joins CI to testing-strategy.md.
- Hosting for preview and release builds is GitHub Pages (DEC-0027, closes OQ-08); updated PH0.5 and the workflow's CI steps.
- Recorded the system skeleton choices for PH0.4 (DEC-0026), including how events reach systems that run earlier in the step; added "How the skeleton implements this" to modularity.md; updated the Events section of simulation.md, the folder layout and loop notes in architecture.md, and the contract and knockout sections of testing-strategy.md; marked PH0.4 done.
- Recorded the loop and tuning choices for PH0.3 (DEC-0025); added REN-09 (load PixiJS object types before creating the renderer); loop notes in architecture.md; overlay notes in rendering.md and performance-budget.md; filled in `sim.maxStepsPerFrame` and the "Current" values in tuning-reference.md; marked PH0.3 done.
- Recorded the canvas choices for PH0.2 (DEC-0024); added REN-08 and a Display section to rendering.md; marked PH0.2 done.
- Recorded the tooling choices for PH0.1 (DEC-0023); marked PH0.1 done and PH0 in progress; noted the second sim boundary check in TEC-01; added development commands to the README.

- Accepted meeting settlements from orbit (DEC-0020): no landing on populated rocks; give or attack from orbit; attacking destroys the residents and makes **Bound** sparks from the light left over; fight the Gloom from orbit; orbiting a friendly settlement heals; a joining settlement brings everyone and its rock becomes your outpost; any empty rock can be resettled. Strays are found only by going to look, befrienders stay and raise trust, settlers make a small outpost (DEC-0021). Ring 4 gets deep wells (DEC-0022). Rewrote species-and-trust, gloom, controls, outposts and related docs ("take" is now "attack"); closed OQ-17 to OQ-21; added OQ-22.
- Added the command to start each development session to the README.
- Added rock pull: every rock gently draws sparks in, so they can land, orbit or slingshot; the preview includes it (WLD-40 to WLD-44, DEC-0017). The owner approved mockup UI-001 rev 4. Ring 4's rule is reopened (OQ-18).
- Accepted: a hold that starts on a rock is give/take, a hold that starts on sparks is a grab (CTL-11, DEC-0018; closes OQ-16).
- Added strays: sparks on their own fly until they land or orbit, then choose for themselves to befriend or be attacked at settlements, settle empty rocks, or fight the Gloom or be picked off (FLK-70 to FLK-76, SOC-25, SOC-26, GLM-15, OUT-07, WLD-32, Strays system and `StrayChoiceModel`; DEC-0019).
- Proposed: meeting settlements from orbit, with give or attack and fighting the Gloom from orbit; no landing on populated rocks (SOC-50 to SOC-55, CTL-12, DEC-0020). Added OQ-17 (reworded) and OQ-18 to OQ-21.
- Changed the flock (DEC-0016, supersedes DEC-0013): much slower; a swipe pulls the sparks near where it starts, holding first grabs more, the pull spreads through touching sparks and each spark keeps its pull, so groups can go different ways and parts can be left behind; the flock is a murmuration that forms a stream on straight travel. Rewrote FLK rules (FLK-01 to FLK-06, FLK-30 to FLK-36, FLK-40 to FLK-46, FLK-50 to FLK-53, FLK-60 to FLK-65), controls (CTL-04, CTL-08, CTL-10, proposed CTL-11), tuning numbers, simulation models (`GrabModel`, groups), contract tests and PH1 steps. Added OQ-16 and OQ-17. The owner approved mockup UI-001 rev 3, and its values are the starting numbers.
- Added flocking research ([research/flocking.md](research/flocking.md)) and a proposed murmuration flocking model beside the baseline, with guarantees that keep control predictable (FLK-20 to FLK-36, DEC-0013, proposed).
- Added [technical/modularity.md](technical/modularity.md): system contracts, single writers, swappable models with contract tests, knockout tests, per-system save sections and a safe change path (DEC-0014).
- Added the mockup-before-build rule and mockup registry ([design/ui-mockups.md](design/ui-mockups.md), STD-17, DEC-0015); marked mockup steps in the phases; added PH0.4 (system skeleton) and PH1.0/PH1.2b (flock look mockup, murmuration model).
- Created the documentation set from the design document "Flock: game design and development plan" (2026-12-06): vision and pillars, one design doc per system, technical architecture, development standards, workflow, playtesting, roadmap with milestones and phases, long-term backlog, decision log, open questions, glossary and sources. (DEC-0010)
- Recorded initial decisions DEC-0001 to DEC-0012; DEC-0009 to DEC-0012 are proposed and await the owner.
- Added `AGENTS.md` and `CLAUDE.md` so AI-assisted sessions follow the project rules.
