---
id: DEC-0034
title: Travel and meeting, not navigation (scope proposal)
status: Accepted
date: 2026-12-09
deciders: [Project owner]
supersedes: []
affects: [docs/vision.md, docs/design/controls.md, docs/design/flock-and-light.md, docs/design/world.md, docs/design/gloom.md, docs/design/species-and-trust.md, docs/design/progression.md, docs/design/information-and-journal.md, docs/roadmap/phases.md, src/input, src/sim/grab, src/sim/input-apply, src/sim/preview.ts]
---

# DEC-0034: Travel and meeting, not navigation (scope proposal)

**Status:** Accepted: the direction below is the owner's. The owner answered group A on 2026-12-09: A1, A2, A4, A5, A6, A7 became [DEC-0035](DEC-0035-send-and-lead.md), A3 became [DEC-0036](DEC-0036-leader-is-a-spark.md), A8 became [DEC-0037](DEC-0037-space-and-encounters.md). Where the owner's answer differs from a recommendation below, the newer decision wins (for example: double tap switches modes, the swipe's speed sets thrust, Send never goes above the safe speed, the leader is a spark). Group B moved to [open questions](../open-questions.md) OQ-23 to OQ-27.

## Context

On 2026-12-09 the owner said navigation should not be the main focus of the game, so the gravity-changing control is no longer needed. The owner's direction, in their words, summarized:

1. **The fun is travelling through a universe and meeting others:** making friends and enemies. There could be monsters to fight.
2. **The Gloom stays, as its own species** that sucks in light.
3. **Each of your sparks can hold a different amount of light**, depending on different factors.
4. **Two ways to move:**
   - **Send:** move around in space, tap a point, and send sparks there.
   - **Lead:** a leader in the middle of the screen while the background moves around it. You swipe to give the leader momentum (thrust), and a selected group always follows.
5. **Sparks avoid planets and other things on their own**, as best they can. Some go too fast and hit things anyway, and get hurt.
6. **Upgrades over time** let the flock go faster with less chance of hitting things.
7. **Zoom in and out.**

## What this changes

### Kept

| Area | What stays |
|---|---|
| The flock (P2) | Every spark is a small life with its own light. Veterans, names, the memory sky, strays and their own choices (DEC-0019). |
| The look of movement | The murmuration and the stream (FLK-30 to FLK-36, FLK-60 to FLK-65, UI-001). A flock following a leader or flying to a point is exactly where the stream looks best. |
| Light as health | Light is health, brightness and strength (LGT rules). Impacts still hurt by overspeed (LGT-01 to LGT-06), now caused by flying too fast to dodge, not by a bad swipe. |
| The social web (P3) | Trust, kin news, giving and attacking from orbit, joining, rivals, Bound sparks, resettling. "Making friends and enemies" is what this web already does. |
| One world (P4), the look (P5) | One endless generated world, local saves, no dark patterns (NO-01 to NO-10). |
| Engineering | The loop, fixed step, pure deterministic sim, system pipeline, tuning panel, camera, CI and previews. |

### Removed

| Rule or decision | Why it goes |
|---|---|
| Gravity steering: swipe sets "down", tap floats (P1 as written, CTL-01 to CTL-05, CTL-08 `setGravity`/`float`) | Replaced by Send and Lead. |
| The grab: pulled from where you touch, hold to grab more, pull spreading, each spark keeps its own pull (FLK-40 to FLK-46, CTL-10, DEC-0016's grab half) | A selected group follows instead. |
| The gravity preview dots and the swipe gauge (FLK-50, UI-002) | No gravity to preview. Send needs a target marker instead; Lead may want a short thrust preview (question A5). |
| Each ring adds one physics rule (WLD-01, ring rules like Stillness "your swipe does nothing") | Rings built to test steering skill don't fit a game where steering isn't the focus (question A8). |

### Changed

| Area | Now | Proposed |
|---|---|---|
| **P1** | "One gesture, endless depth": swipe sets gravity. | Needs rewriting; proposal in question A1. |
| **The leader** | "There is no hero" (P2). | A leader the flock follows. Who or what it is decides whether P2 still holds (question A3). |
| **Gloom** | Faceless spreading darkness, "not a villain with a face"; no fighting, only light pushing back dark (GLM-23). | A species of its own that moves and sucks in light (question B2). |
| **Fighting** | Only attacking a settlement from orbit (SOC-51). | Monsters and enemies to fight (question B1). |
| **Light per spark** | Every spark holds 0 to 100. | Each spark has its own maximum (question B3). |
| **Progression** | "Knowledge is the progression, more than upgrades." Small veteran bonuses only. | Upgrades for speed and avoidance (question B4). Must stay clear of NO-05 (rewards for time spent). |
| **Pinch** | Pinch in on the flock or a rock for info, pinch out for the map (INF rules). | Pinch is zoom (question A7). |
| **Setting** | An endless dark hollow of floating rock, with a "down". | A universe with planets (question A8). |
| **Rock pull, orbits, slingshots** (DEC-0017, deep wells DEC-0022) | Core to steering. | Could stay as a hazard the avoidance has to fight (pull bends a fast flock into a planet), or go (question A8). |
| **Slow motion** at 8% while a finger is down (DEC-0032) | Core to aiming. | Maybe only in Lead while swiping, or not at all (question A5). |

## Code impact

PH1.1 (gravity controls on one spark, DEC-0033) is built and waiting for a phone check; that check is no longer needed.

| Code | Fate |
|---|---|
| `app/`, `config/`, `debug/`, `render/display*`, `render/camera.ts`, `sim/pipeline.ts`, `sim/system.ts`, `sim/events.ts`, `sim/state.ts`, `sim/integrate/`, `sim/motion.ts` (in part) | Kept. The camera gains zoom and a free mode. |
| `input/swipe.ts`, `input/gesture.ts` | Rewritten for tap-to-send, swipe-to-thrust, pan and pinch zoom. |
| `sim/input-apply/`, `sim/grab/`, `sim/preview.ts`, the preview dots and swipe thread in `render/` | Replaced by Send/Lead commands, a **Steering** system (seek a point or follow the leader) and an **Avoidance** system (look ahead, steer around obstacles, limited by speed and agility). |

No saves exist yet (they arrive in PH4), so **no save format is affected**. The system contracts (DEC-0014) make this a swap of systems, not a rewrite: Steering and Avoidance are new swappable rules with contract tests, as the grab was meant to be.

## Proposed new PH1: Flock travel

Only after the owner answers group A. Each step stays one at a time with a phone preview.

| Step | Work |
|---|---|
| PH1.0 | **(mockup first)** UI-003: Send and Lead, switching between them, selecting a group, zoom from close-up to map. Interactive, on the UI-001 flock. |
| PH1.1 | Send on one spark: tap a point, it flies there and stops. Free camera with pan and pinch zoom. Remove the gravity controls. |
| PH1.2 | 100 sparks with flocking (Crowd model first), all following Send. Contract tests. |
| PH1.2b | Lead: the leader, swipe thrust, camera locked on the leader, the selected group following. |
| PH1.2c | The murmuration and stream look (FLK-30 to FLK-36, FLK-60 to FLK-65). |
| PH1.3 | Planets (circles) and avoidance: sparks steer around them, fail when too fast, and hit them. |
| PH1.4 | Group selection and splitting (scope from question A4). |
| PH1.5 | Every movement number on the tuning panel; command log; determinism test. |

**Gate:** sending and leading 100 sparks through a field of planets feels good on a phone, and a crash at speed feels like your own choice.

Later phases need re-planning once group B is answered: combat and monsters would likely become a phase of their own after the world exists, the Gloom phase (PH5) changes, and upgrades join PH7.

## Risks

- **Scope.** Real-time travel, combat, monsters, a living Gloom species, diplomacy and upgrades is a much bigger game than before. Recommend building travel first and adding one new system per phase, as now.
- **Two control modes on a phone.** Switching must be obvious and never accidental, or players fight the controls.
- **Fair losses.** With automatic avoidance, a crash must still read as "I flew too fast", not "the AI was dumb" (PRG-06). Speed has to be visible and clearly in the player's hands.
- **Losing what made it distinct.** Without gravity steering, the game's identity rests on the flock's look, the people you meet and how you treat them. That is a fine identity, but it should be stated in the pillars.

## Questions for the owner

Each has a recommendation. Answer "agree" or give your own.

### A. Needed before PH1 continues

| # | Question | Recommendation |
|---|---|---|
| A1 | **New P1.** What replaces "One gesture, endless depth"? | "**Easy to lead, risky to rush.**" Sending the flock is one tap or one swipe; depth comes from the world, the people in it, and how fast you dare to fly. Keep the spirit of "no menus during play". |
| A2 | **Switching modes.** How do you move between Send and Lead? | No mode button. Tap the leader to ride it (camera locks on, swipes thrust). Drag on empty space to pan away, which drops you into Send (taps send). One small "back to leader" glyph at the edge when you are away. |
| A3 | **Who is the leader?** | The leader is the **lantern**: a light you carry, not a spark, so it can't die and P2 ("no hero, the flock is the character") still holds. Alternative: a spark you choose (often a veteran), whose loss hands leadership to the next. |
| A4 | **Selecting a group.** "A selected group will always follow": how do you select it, and can you have several groups? | Start with the whole flock following. Then add one gesture to split: draw a loop around sparks to select them; unselected sparks wait where they are. Several groups, but only one selected at a time. |
| A5 | **Lead's thrust and slow motion.** Does a swipe give an impulse that coasts (space-like, gentle drag), or set a direction held until the next swipe? Keep slow motion while swiping? | Impulse that coasts, swipe length sets strength, swiping against travel brakes. Keep slow motion only while a finger is down in Lead, but lighter (about 30%), with a short line showing where the leader is heading. No slow motion in Send. |
| A6 | **Speed in Send.** In Send, what makes sparks go "too fast"? | A tap sends at a safe cruise; a tap-and-hold (or double tap) sends them **hurrying**: faster, but avoidance can fail. Speed is always the player's choice. |
| A7 | **Zoom and info.** Pinch was info (in) and the map (out). | Pinch is a smooth zoom from close-up to the whole map, with the map simply being "zoomed far out". Info moves to a long press on a planet or spark (a card), and the Journal stays a glyph. |
| A8 | **The setting.** Rocks in a hollow, or planets in space? Keep rock pull and orbits? Keep one new rule per ring? | Space with planets and other bodies, no "down". Keep planet pull as a hazard (it bends a fast flock into a planet) and keep orbiting a settlement to meet it. Replace "one physics rule per ring" with "**one new kind of encounter per ring**" (a new species, monster or hazard). |

### B. Can wait (decide before the phase that needs it)

| # | Question | Recommendation | Decide by |
|---|---|---|---|
| B1 | **Fighting.** How does a fight work: sparks engage automatically when near an enemy, or you send them at it? What does it cost? | Send a group at a target; they fight on their own; each hit trades light. Light is health and damage, so winning dims you. Telegraphed, readable, no numbers. | Before the combat phase |
| B2 | **Gloom as a species.** Do they move and hunt the flock? Can they ever be befriended, freed or won over? Do they still capture sparks that go out near them? | They drift and hunt light, strongest in the dark. Sparks they drain are captured and can be freed (keeps "rescue as redemption"). Whether they can be won over is your call; it would be a big P3 moment. | Before PH5 |
| B3 | **Light capacity.** Which factors set how much light a spark can hold? | Species (base), age and veteran status (grows), upgrades. Never time played alone (NO-05). | Before PH2 |
| B4 | **Upgrades.** How are they earned, and are they per spark, per species or for the whole flock? | Earned as gifts from species that trust you (each species teaches its own skill: Clingers grip, Puffs dodge), so kindness pays (P3). Whole-flock skills, plus small per-veteran bonuses. | Before PH6 |
| B5 | **Monsters vs. enemies.** Are monsters a separate thing from species (wild, no trust)? Are some species hostile from the start, or do enemies only come from how you treat them? | Monsters are wild: no trust, no kin. Species start neutral; enemies are made by your actions (keeps P3). Monsters give a reason to fight that isn't taking from people. | Before the combat phase |
| B6 | **"Upgraded planet missing features"**: did you mean features that help sparks **miss planets** (better avoidance)? Anything else in that list? | Read as avoidance upgrades: see farther ahead, turn tighter, brake harder. | With B4 |

## Follow-up

- [x] Owner answers group A; record each answer as an `Accepted` decision and update vision, controls, flock-and-light, world, information-and-journal and phases.
- [ ] Mockup UI-003 (Send, Lead, selection, zoom) before any new controls are built.
- [ ] Owner answers group B before the phases that need them; open-questions rows for the ones left open.
- [ ] Changelog lines with each decision.
- [ ] Code: replace `input/`, `sim/grab/`, `sim/input-apply/`, `sim/preview.ts`; add Steering and Avoidance systems with contract tests.
