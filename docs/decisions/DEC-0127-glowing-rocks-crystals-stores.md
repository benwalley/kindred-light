---
id: DEC-0127
title: Glowing rocks come in groups, hold crystals or nothing, and crystals go into your stores to be set into planets
status: Accepted
date: 2026-12-29
deciders: [Project owner]
supersedes: []
affects: [docs/design/progression.md, docs/design/outposts.md, docs/design/gloom.md, docs/design/controls.md, docs/design/information-and-journal.md, docs/design/world.md, docs/glossary.md, docs/open-questions.md, docs/roadmap/phases.md]
---

# DEC-0127: Glowing rocks come in groups, hold crystals or nothing, and crystals go into your stores to be set into planets

> **Amended by [DEC-0132](DEC-0132-light-lives-in-sparks.md) (2026-12-30):** a Light crystal raises every spark's light limit, and no longer softens hits.

## Context

PH4.7 builds glowing rocks: your swarm mines one for a lasting upgrade to the whole swarm, it is used up, and rocks are richer farther out (DEC-0110, PRG-09). Which upgrades, how big, how mining looks and how rare rocks are was left open as [OQ-40](../open-questions.md#oq-40), to be settled before the mockup. On 2026-12-29, after confirming PH4.6, the owner chose to talk it through first and answered two rounds of questions. The lead developer proposed upgrades straight to the swarm, a colour showing each rock's kind, mining by stopping beside a rock as at a beacon, and each upgrade smaller than the last up to a ceiling. The owner changed most of that.

## The owner's notes

> When we get things from rocks, they should go into my "stores" and I can apply them to planets. Some will apply to everything regardless of the planet I apply them to. So for instance if I have a speed crystal and I apply it to any planet, we'll all get more speed. But I might get a crystal for max sparks or spark generation, or defense or something, and they'll apply to only a specific planet. If that planet gets taken, they all get lost.
>
> A whole group of rocks get treated as one. So I tap them and then pick groups to go mine it. Then they go over and split up so there's 10 per rock (or more if there's too much for all the rocks) and start mining them all at once. Each rock might have nothing, or something.
>
> Rocks further out will probably add more. Because what seems like a great upgrade at first will be piddly when you need to fight powerful bad guys.

## Options considered

| Question | Options | The owner's answer |
|---|---|---|
| Which upgrades | Sight, Speed, Toughness, Light (Strength with fights in PH5) | **All four**, and crystals go into your **stores** to be set into planets; some help the whole swarm wherever they are set, others (more sparks, making sparks faster, defence) help only their planet |
| How you know what a rock gives | Its colour shows it; a surprise; pick from a card after mining | **A surprise**: you find out when it is mined |
| How mining works | Stop beside it (as a beacon); orbit then tap (as home); fly through it | **A group of rocks is one target**: tap it, pick groups to send; they split about 10 to a rock (more if there are spare sparks) and mine them all at once; each rock holds something or nothing |
| How upgrades add up over months | Smaller each time to a ceiling; the same step to a cap; no limit | **Farther rocks give more**, because an early boost is tiny against strong enemies later; no ceiling was asked for |
| A planet holding a Speed crystal is taken | Every crystal on it is lost; only the planet-only ones are lost | **Lost with it**: every crystal on that planet goes, the swarm-wide ones too |
| Moving a crystal once set | Take it back into your stores; it stays put | **It stays put**: setting it is final |
| Can a whole group of rocks be empty | At least one crystal in each group; it can be empty | **It can be empty** |
| Where you see stores and set crystals | The planet card gains a crystal row and the Journal a Stores page; the Journal only; try both in the mockup | **The planet card**, with a Stores page in the Journal listing them all |

## Decision

1. **Groups of glowing rocks.** Glowing rocks lie in groups, and a group is one target. You tap the group and pick which of your groups go to mine it. They fly there, split up about `10` sparks to a rock (more to each when there are spare sparks) and mine every rock at once. A rock is used up once mined (DEC-0110).
2. **Something or nothing.** Each rock holds a **crystal** or nothing, and you find out only when it is mined: no colour gives it away. A whole group can hold nothing. What each rock holds is fixed by the world's seed, so it is a discovery, not a roll you can repeat.
3. **Your stores.** Crystals you mine go into your **stores**. From the **planet card** (CTL-23) of a planet you hold, you **set** a crystal into that planet. Setting is final: a crystal never moves again.
4. **Two kinds of crystal.**
   - **Swarm crystals** help your whole swarm wherever they are set: **Speed** (Lead's top speed and kick), **Toughness** (Send's safe speed, and how hard a hit has to be before a spark dims), **Sight** (how far it is bright round your groups, WLD-16) and **Light** (how much light each spark holds).
   - **Planet crystals** help only the planet they are set in: for example, it **holds more sparks**, **makes sparks faster**, or has better **defence**.
5. **Lost with the planet.** If a planet you hold is taken (GLM-35, OUT-10), every crystal set in it is lost, swarm crystals too, and the swarm loses what they gave. Where you set a crystal is a real choice: safe home or a far planet.
6. **Farther is richer.** A crystal from farther out gives more. Crystals of a kind add up, with no ceiling set by design, because the enemies farther out are stronger too.
7. **Numbers stay in the Journal** (INF-02, NO-09). A **Stores** page in the Journal lists your crystals, where each is set and what your swarm has from them; it appears when PH4.7 is built (DEC-0125).

## Consequences

- Upgrades now come in two steps: **find** (exploring and mining) and **choose** (where to set each crystal). Choice and discovery, never time spent (NO-05). No randomness is ever paid for, so NO-03 is kept: what a rock holds is fixed by the seed and found by exploring.
- Planets matter more: each planet you hold carries crystals and can lose them, so defending a planet (OUT-11) and deciding where to put the best crystals give the Gloom's attacks real stakes. Settling more planets (PH6) gives more places, and more risk.
- **PH4.7 builds:** groups of glowing rocks placed from the seed, the tap and pick of groups, splitting about 10 to a rock and mining, the surprise when a rock is mined, the stores, the planet card's crystal row, Speed, Toughness, Sight and Light, and the planet crystals that already mean something (holds more sparks and makes sparks faster, on home). **Defence** waits for fights (PH5), as does **Strength**. Planets are first taken in PH5; rule 5 is built then.
- **The mockup decides:** how a group of rocks looks and is tapped (in Send, and whether in Lead), how sparks mine, the moment a crystal is found or a rock is empty, how the crystal row and the Stores page look, and the numbers (how many rocks to a group, how often a rock holds a crystal, how much each kind gives by ring).
- **Technical limits:** a value can have a limit where the simulation would break (for example sparks passing through rocks at very high speed). Any such limit is recorded in `tuning.ts` with the reason, and is not a design ceiling.
- **Save:** the stores and the crystals set in each planet become a new save section with PH4.7's build, and mined rocks are kept as mined.
- **Scale (DEC-0079):** rocks are found by place from the seed, like beacons; the stores and the crystals set in planets are small lists; what the swarm has from its crystals is worked out when a crystal is set or lost, never per step.
- Pillars: P1 (the feel of flying) gains nothing new to tap in Lead beyond what the mockup approves; P4 (exploring) is what pays for every crystal.

## Follow-up

- [x] Docs updated: progression (PRG-09), outposts (OUT-16), gloom (GLM-35), controls (CTL-23), information-and-journal (INF-08), world (Glowing rocks), glossary, phases (PH4.7)
- [x] Open questions: OQ-40 closed except the look and numbers (the PH4.7 mockup); OQ-26 partly answered
- [x] Changelog line added
- [ ] The PH4.7 mockup (look and numbers), approved before building
- [ ] Code: rock groups, mining, stores, the planet card's crystal row, the Journal's Stores page, a save section
