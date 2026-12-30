---
id: DEC-0131
title: No spark is you; you lead any group, and any spark can go out
status: Accepted
date: 2026-12-30
deciders: [Project owner]
supersedes: [DEC-0084]
affects: [docs/vision.md, docs/design/controls.md, docs/design/flock-and-light.md, docs/design/tuning-reference.md, docs/glossary.md, docs/open-questions.md, docs/technical/simulation.md, docs/technical/save-system.md, docs/technical/modularity.md, src/sim, src/save, src/app, src/render, src/config/tuning.ts]
---

# DEC-0131: No spark is you; you lead any group, and any spark can go out

**Status:** Accepted. The owner decided this on 2026-12-30: "I don't want a lead spark. So there won't be any specific spark that is me. I can control any group of sparks and any spark can die." The owner answered the follow-up questions the same day.

## Context

Since DEC-0036 the player was a spark: the leader you fly in Lead, the first slot of the groups table ("Your flock", gold), drawn with a big gold glow. DEC-0084 made that spark unable to go out. Only your own group could be flown in Lead; other groups could only be sent.

The owner no longer wants a spark that is you. Every spark should be one of the flock and able to go out, and any group should be one you can fly.

## Options considered

What a flown group follows:

| Option | Pros | Cons |
|---|---|---|
| **An ordinary spark of the group leads it** (the owner) | The plume keeps a spark at its point; sent groups already work this way | The front spark can go out, so another must take over |
| An invisible point leads it | Nothing at the front can go out | The plume's point is empty space; every look would change |

When every spark is gone:

| Option | Pros | Cons |
|---|---|---|
| **Home buds new sparks; before home is settled, the world starts over** (the owner) | Real stakes early on, and never a dead end once you have a home | Losing everything before settling home ends that world |
| Before home, new sparks arrive at the start | The game never ends | Losing everything costs nothing |
| The last spark left can't go out | Never a dead end | Brings back a special spark under another name |

## Decision

1. **No spark is you.** Each group, the first one included, is led by one of its own sparks, an ordinary spark drawn like the rest. If it goes out, the member nearest it leads at once (already the rule for sent groups, DEC-0089). The leader is still never knocked loose by a hit, and it never goes onto a planet or off to mine, so a group keeps a leader while it has sparks. *(Amended by DEC-0133: the leader goes onto a planet and off to mine with the rest, and the nearest left leads.)*
2. **Any spark can go out**, including the one leading the group you fly. `light.youMin` and LGT-08 are gone, and so is OQ-35's "weak".
3. **You fly any group.** In Send, select a group and double tap: you fly it in Lead. With several selected you fly the biggest; with none selected, the one you flew last. Lead works on that group exactly as it did on yours: the camera keeps its leader mid-screen and swipes kick it. The group you flew last stays the one the gold edge arrow and Back to you go to.
4. **Losing the group you fly.** If its last spark goes out while you fly it, play switches to Send and you choose another group.
5. **Losing everything.** Once you have no group left and nothing on, landing on or budding at home, home buds new sparks if it is settled (WLD-20), and you take them off with its planet card. If home isn't settled yet, the world starts over as a new world.
6. **Groups are all equal.** No group is "Your flock". The first group gets the first star name (Vega) and keeps gold; any group can take any colour. Merge sends the others to the biggest, and the merged group is always named after them all. Holding on a group in Send calls the selected groups to join it. Before, you held on your own spark to call them back to you.

**P2's new wording** (confirmed by the owner): "**The flock is the character, and you guide it.** You are not any one spark: you lead them all, a group at a time. Every spark is a small life you are responsible for, and its light is its health."

**Look:** the gold glow that marked your spark goes. The leader of the group you fly is drawn like any spark. The camera centre, speed ring, heading line, push arrow and Halo show which group you fly (the owner chose this over a new mockup).

## Consequences

- DEC-0084 is superseded. DEC-0036 still holds in part: the leader is a spark. "At first it is you" is gone, and so is "trusted followers lead". Because another spark takes over at once, groups are never leaderless while they have sparks, so FLK-85's drifting into strays is gone as well; where strays come from is left for PH5.3. Leaders are picked automatically; whether trust plays a part later stays with OQ-31.
- **The sim** (technical, decided here): `state.leader` and `state.order` are replaced by `state.led`, the group you fly or flew last (-1 with none), owned by Groups. Every group's order is in the groups table, with a new kind `lead` for the group being flown in Lead (it takes `yours`' number, 4). Groups handles `send`, `stop` and `mode` for every group; `mode` names the group to fly. Steering steers every group the same way. Only the group being flown gets the kick, braking and orbit, and only the group you flew last keeps the plume, trail and path. Those reset when you fly another group, and `plume.of` records whose they are. A group you fly that merges into another passes Lead to it.
- **The save** (schema 3): `flock.leader` and `flock.order` go, and `flock.led` comes in. A schema 1 or 2 save migrates: slot 0 becomes an ordinary group led by your old spark, taking the order it had ("lead", "hold" or "goto"), and "Your flock" is renamed to the next free star name.
- **P2** changes wording, as above. P1 is unchanged: Send stays safe, and Lead is as risky as before, now for the group you fly.
- **Performance:** nothing new grows with the world. Switching the flown group touches only that group's slot and the plume.

## Follow-up

- [x] Docs updated: vision (P2), controls, flock-and-light, glossary, tuning-reference, open-questions, simulation, save-system, modularity.
- [x] Open questions closed: OQ-35; OQ-31 reworded.
- [x] Changelog line added.
- [x] Code and tests changed: `src/sim` (Groups, Input apply, Steering, Light, Home, Crystals, Beacons, Flocking, queries, invariants), `src/save` (schema 3), `src/app`, `src/render`, `src/config/tuning.ts`.
