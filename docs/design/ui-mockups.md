---
title: UI mockups and approval
status: living
owner: Project owner
last_updated: 2026-12-13
decisions: [DEC-0015, DEC-0016, DEC-0017, DEC-0032, DEC-0035, DEC-0038, DEC-0041, DEC-0048, DEC-0049, DEC-0050, DEC-0051, DEC-0052, DEC-0053, DEC-0054, DEC-0055, DEC-0058]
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
| UI-002 | Swipe, slow motion and preview (PH1.0, before PH1.1), on the approved UI-001 rev 4 flock. **Rev 1:** reach ring that grows while you hold still and fades once you drag (FLK-41, CTL-10); held sparks glow and stay bright; the preview always shows what lifting now would do, from the held sparks' weighted centre with gravity and rock pull, filled dots for a pull and hollow dots for a float, ending in a landing mark on a rock (FLK-50, CTL-04); a brief ghost of the committed path and a dashed ring for a tap. Options to choose between: swipe mark **Thread** (gold strength gauge along the swipe with a tick at full strength) / Arrow (on the held sparks) / Light (finger line only); preview **Dots** / Ribbon (as wide as the held group); while slowed **Dim world** / Vignette / None; each group's pull as a chevron **While aiming** / Always / Off (FLK-43). Recommended in bold. Scenes: open sky, near a rock, split flock. A reduced-motion switch (instant slow-down, no pulse growth). Rev 1 approved 2026-12-06 with the recommended options and two changes: slower flock, slow motion about 8%. **Rev 2:** those changes (top speed about 160 px/s, slow motion 8%) and a speed slider | PH1 | `prototypes/swipe-preview-mockup.html` ([open](https://claude.ai/artifact/Kt16pFAHiA1ZiR1ATQutDE)) | Superseded by UI-003 | DEC-0032 |
| UI-003 | Send and Lead (PH1.6), on the UI-001 rev 4 flock look. **Rev 1:** Lead: your spark stays mid-screen, a swipe pushes it with strength from the swipe's speed (gold arrow while swiping, dashed line to the new heading), pushes add up and it coasts; a dotted heading line ahead with a cross where you would hit a planet (amber or red if the hit would hurt). Send: free camera, tap to send the selected group at the safe speed (destination ring and dashed line), tap a group to select it (cool glow), draw a loop around sparks to split them off, tap your spark to call a selected group back, a gold edge arrow points to you when off screen. Double tap switches, with a ripple and a brief Lead/Send label. Followers stream behind you, mill when slow, avoid planets on their own and fail above the safe speed (hits flash, sparks can go out). Pinch or scroll zooms; far out becomes a map with a grid and group counts. Options: slow motion while swiping in Lead (off, 30%, 8%; OQ-28), rush warning (warm sparks, speed ring, both), Send mode look (corners, edge tint, chip only), heading line on or off; sliders for top speed, safe speed, push, full flick, coast drag, look ahead, agility, planet pull and double-tap window. Scenes: Field, Gap, Groups **Approved 2026-12-09 with the default options** (slow motion 30%, warm sparks and speed ring, corners, heading line on) and two changes. **Rev 2:** the swipe's length sets the push (dead zone 16 px, full at 150 px, a gold thread with a tick at full length) instead of its speed, and top speed about 420 px/s with a full push about 140 px/s | PH1 | `prototypes/send-lead-mockup.html`, <https://claude.ai/artifact/WD6L3FptCvYfXNyjKrbqkT> | Approved | DEC-0035, DEC-0038 |
| UI-004 | The flock's look for thousands of sparks (DEC-0048), with the approved Lead and Send controls (UI-003 rev 2, DEC-0046). **Rev 1, Currents:** at rest sparks spiralled into wandering vortices and were flung out to others; flying straight they braided round your trail as a helix seen from the side; a stream factor switched between them; options for Braid, Helix or Tube and Spirals or Swarm. Turned down 2026-12-13 (DEC-0049): no switch at a certain speed, no spirals as such; just following the leader, not directly, in interesting, mesmerising patterns that could be natural. **Rev 2, Chains:** each spark follows another spark a little ahead of it (the first few follow you), so your moves ripple back down the chains: the flock lags, bends, swings wide on turns and forks into branches; now and then a spark loops out with everyone following it; at rest the chains weave round you and never quite stop; sparks drift nearer and farther (size and brightness) and cross. Turned down 2026-12-13 (DEC-0050): groups fell behind and surged ahead; wanted mostly side-to-side variation, like excited children following a parent. **Rev 3, Following:** a line along your path at every speed; each spark weaves side to side on its own with a little front-to-back sway and a ripple down the line; now and then one lags and dashes to catch up, one flares out and back like a solar prominence, or one spirals round its place; the tail drifts like smoke, sparks glint and flicker. When you stop, the line's head drifts a figure of eight round you so it curls round you like smoke. Spark count 300, 1k, 2k, 4k; the sim's cost per step and the frame rate on screen; sliders for weave, weave pace, ripple, line length, stragglers, flares, spirals, smoke and glow; planets off or on; reduced motion **Rev 4** (owner, after rev 3: "getting closer"): further from you, heavier (slow to change direction), a less regular weave, gentle density pulses down the line, and small uneven groups that break off and curl back like spirals mixed with solar flares; new sliders Distance, Mass, Pulse and Break-offs **Rev 5** (owner, after rev 4: no ripples down the whole line, no front pulling back): a steady outline with minor turbulence, and the life inside it as density: patches that bunch and thin, small swirls, small flares and break-offs at the edge; sliders Distance, Mass, Width, Line length, Density, Shimmer, Swirls, Flares, Break-offs, Stragglers, Smoke, Glow. Turned down 2026-12-13 with revs 3 and 4 (DEC-0051 to DEC-0053 rejected): the owner asked to start over: natural, beautiful and interesting to just watch; all following the leader, with fewer direction changes than a starling murmuration; some spiralling but not obvious; overlap is fine, but not a narrow stream. **Rev 6, a study** (`prototypes/flock-study-mockup.html`, <https://claude.ai/artifact/JKvGQE32KkwudbbqbuQrWa>): four different ways of following side by side on one page, flown by an autopilot (rest, cruise, a wide U-turn, fast, slow S-curves, stop) so the owner can watch; a swipe takes over. **Swarm:** gnats round a walker: each spark wanders inside a loose cloud on shared turbulence, with a slow tilted turn, trailing behind as you go. **Orbits:** small groups share tilted orbits round you, inner ones faster, so arcs cross and the cloud turns slowly; moving, it trails like a comet. **Wake:** eddies peel off behind you left then right and drift back along your path; the sparks ride them like smoke; a few slow eddies stir round you at rest. **School:** fish that swim with their neighbours, keep some room, follow you as one body and circle you (a mill) when you stop. Shared sliders Size, Trail, Life, Swirl, Mass, Glow; 500 to 4,000 sparks; depth as size and brightness (DEC-0048). The owner chose **Orbits** (DEC-0054), with Swarm's turbulence and a vague touch of School's clumping. **Rev 7, Orbits** (same file and link; rev 6's page is in git history at a737d85): at rest small groups circle you on slow, tilted orbits; flying, they gather into a wedge with its point just behind you, flaring out slightly, bending along your path, its tail longer the faster you fly but capped; no spark passes you once you fly steadily; slower patterns; slow turbulence moves patches together; clumps swim with their neighbours a little. Autopilot or swipe; sliders Size, Flare, Tail, Pace, Drift, Clumps, Mass, Glow. **Rev 8** (owner, after rev 7: the shape in flight was too much of a cone, the orbits' feel was lost, the front too still; wanted denser places brighter, DEC-0055): the groups keep orbiting in flight, forwards and back down the plume; each group slides slowly up towards the point and back, and wanders side to side, more at the back, so the plume has a point and a ragged back; denser patches glow brighter and whiter **Rev 9** (owner, after the build, DEC-0058; for approval): the **speed ring** round you (UI-003's: blue to the safe speed, amber past it, a white tick at the safe speed) also shows **where you're headed**, your speed once the engine has spent every push: a gold dot there and a gold arc from your speed to it (options Arc and dot, Arc, Dot); slowing, the part you will lose dims; while your finger is down a hollow gold dot and a dashed arc show where this swipe would take you; the chip reads `Lead · 160 → 246 px/s`. A **smaller push** per swipe (Push 100 px/s, was 140; Engine 60 px/s² as built). **Bigger sparks** (Dots 1.25×). **Tails** instead of rev 8's stretch: each spark stays a round dot and trails a short tail, longer the faster it moves (about 0.08 s of its path, at most 9 times its size), fading and narrowing behind it, in a soft blue, rose or violet (Off is rev 8). A first try at speed-based motion blur (by speed or by camera) was replaced by tails before publishing, at the owner's word | PH1.11 | `prototypes/following-mockup.html` (revs 3 to 5), <https://claude.ai/artifact/MHeZYSr2decYkTRHx37fyN>; `prototypes/flock-study-mockup.html` (revs 6 to 9), <https://claude.ai/artifact/JKvGQE32KkwudbbqbuQrWa> | Rev 9 for approval; rev 8 approved 2026-12-13 (DEC-0055) | DEC-0049, DEC-0050, DEC-0051, DEC-0052, DEC-0053, DEC-0058 |

## Planned mockups

| What | Before step |
|---|---|
| Danger telegraph for crashes is part of UI-003 (FLK-84, LGT-07) | PH2.2 |
| The four visual styles (the style test is itself a mockup round) | PH3.2 |
| Map, unfinished business markers, Journal shell and Settings | PH4.6 |
| "Turn your phone" hint shown in landscape (DEC-0041) | PH9.2 |
| Gloom look and the freeing moment | PH5.1 / PH5.4 |
| Orbiting a settlement: give, attack and fighting the Gloom from orbit (DEC-0020); give/take feedback, rock cards, Colonies and Species pages | PH6.2 / PH6.4 |
| Veterans in play, Flock / spark / Memory pages, home and memory sky, outposts and light lines | PH7.1 / PH7.3 / PH7.5 |
| First minutes (teaching without text) | PH9.1 |
