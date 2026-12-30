---
title: Playtesting
status: review
owner: Project owner
last_updated: 2026-12-30
decisions: [DEC-0035, DEC-0106, DEC-0134]
---

# Playtesting

Emergent systems need heavy playtesting. Every phase ends with a gate that is judged by people playing on a real phone, not by a checklist alone.

## Kinds of playtest

| Kind | Who | When | Output |
|---|---|---|---|
| Step check | Owner | End of every step (preview link) | Quick notes in the PR or issue |
| Feel session | Owner + lead developer | PH1, PH2, and when tuning changes | Tuning changes, recorded in the changelog as `tune` |
| Gate playtest | 3–5 people who haven't seen the build, plus the owner | End of each phase | Playtest report ([template](../templates/playtest-report.md)) |
| Long-haul | 3–5 people playing over a week or more | PH7 and PH9 | Retention notes: did they want to come back, what pulled them |
| Balance run | Bots | Nightly | Bot report ([testing-strategy.md](../technical/testing-strategy.md#balance-bots)) |

Recruiting playtesters is open ([OQ-12](../open-questions.md)).

## Gate session protocol

1. Hand over the phone with the preview build installed. Say only: "Play however you like. Think out loud if you can."
2. Don't explain or help unless they are stuck for more than about two minutes; note when and why you helped.
3. Watch for: first confusion, first delight, first loss and their reaction to it (did they blame themselves?), anything they try that the game doesn't support.
4. After about 10–20 minutes, ask the gate's questions (below) and three open ones: What were you trying to do? What surprised you? Would you play again?
5. Record frame time from the overlay and the device model.
6. Fill in the playtest report, decide pass or not, and link the report from the phase's gate line in [phases.md](../roadmap/phases.md).

## Gate questions by phase

| Phase | Gate | Ask or observe |
|---|---|---|
| PH0 | Empty scene at 60 fps, deploys automatically | Overlay numbers on the test phone |
| PH1 | Steering 100 sparks feels good; owner signs off | "How did moving feel?" Do they keep playing with movement for its own sake? |
| PH2 | Risky landings create real tension; losses feel self-caused | After a loss: "What happened there?" Do they name their own speed or choice? |
| PH3 | Chosen style runs within budget | Style-test scores below |
| PH4 | Explore 30 minutes, light beacons, resume exactly | Kill the app mid-trip, reopen: is everything where it was? |
| PH5 | Freeing a large Gloom planet is the best moment so far | "What was the best moment?" unprompted |
| PH6 | Players notice and talk about species reactions unprompted | Do they mention a species' mood without being asked? |
| PH7 | Players remember a veteran by name; build several outposts unprompted | After a few sessions: "Tell me about your flock." |
| PH8 | Each new ring teaches its rule without text | Time to first intentional use of the new rule |
| PH9 | New players learn without help; testers want to keep playing after a week | Help count, and a week-later check-in |

## Style test scoring

Used in PH3 for the four styles in [visual-direction.md](../design/visual-direction.md#ui-style-tests-ph3). Score 1 to 5.

| Criterion | Nebula | Ember | Aurora | Abyss |
|---|---|---|---|---|
| Beauty at rest | | | | |
| Flock readability | | | | |
| Danger readability | | | | |
| Frame time on the test phone (ms) | | | | |
| "Want to keep playing" | | | | |
| **Total** | | | | |

Pick one, or combine the best parts. Record the choice as a decision and close [OQ-06](../open-questions.md).

> **Not used in PH3 (DEC-0106):** the round became mockup UI-015, and the owner picked Aurora by playing it on the phone.
