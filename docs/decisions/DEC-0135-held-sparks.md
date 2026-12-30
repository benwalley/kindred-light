---
id: DEC-0135
title: Some Gloom planets keep Held sparks; once the Gloom is beaten you take, leave or give light
status: Accepted
date: 2026-12-30
deciders: [Project owner]
supersedes: []
affects: [docs/design/gloom.md, docs/design/species-and-trust.md, docs/design/progression.md, docs/glossary.md, docs/open-questions.md, docs/roadmap/phases.md, docs/technical/world-generation.md]
---

# DEC-0135: Some Gloom planets keep Held sparks; once the Gloom is beaten you take, leave or give light

## Context

Right after the PH5 re-plan (DEC-0134), the owner said on 2026-12-30:

> Some planets should be controlled by gloom with other sparks as dim slaves. When I defeat the gloom on those I should be able to either destroy the slaves and take over it, or leave them or give them light. Other planets should only have gloom.

DEC-0110 already said that, at a planet under attack by the Gloom, you first beat the Gloom and then attack or talk. This decision says what those planets hold and what the choice is. The owner then answered four questions.

## Options considered

| Question | Options | The owner's answer |
|---|---|---|
| The sparks' name in play | Dimmed; Thralls; Held | **Held** |
| Do they fight you while the Gloom holds them? | No, only shades fight; yes, forced to fight | **No, only shades fight** |
| What giving them light leads to | They brighten and trust you; they join at once; an ally planet | **In the owner's words:** "They brighten based on the amount of light, and they might trust you a little or a lot or they could possibly even attack you. It's possible after they attack you they could side with you eventually." |
| Leaving them alone | A free planet the Gloom can retake; they stay grateful; nothing changes | **A free planet the Gloom can retake** |

## Decision

1. **Two kinds of Gloom planet.** Some hold only shades. Others also hold **Held** sparks: a people the Gloom keeps dim on their own planet. Which is which comes from the seed.
2. **Only shades fight.** When you attack, the Held huddle dim and never fight, so you cannot harm them by accident.
3. **Then you choose,** from the planet card, once its last shade is gone:
   - **Take it:** destroy the Held. The planet becomes yours in your colour and some of them join you as Bound (DEC-0110, SOC-51, SOC-53), with every cost of attacking (SOC-54).
   - **Leave them:** they stay a free, dim settlement that brightens slowly on its own. The Gloom can come back for it, and you can come back to give light or take it later.
   - **Give them light:** they brighten by how much light you give. How they take it varies: they may trust you a little or a lot, or even attack you. A planet that attacked you may still come to side with you in time. What decides their reaction joins OQ-41 (PH6).
4. **Freeing alone earns nothing.** A freed settlement no longer gives a gift, trust or sparks just for being freed (amends GLM-13 and SOC-21); what follows is your choice and their reaction.
5. **A planet with only shades,** once freed, is empty again and yours to settle (GLM-16, DEC-0134).

## Consequences

- **P3** is stronger: freeing the Held is the start of a kind or cruel choice, not a reward by itself. Taking is quick; giving light is a gamble that can pay over time.
- **Words:** "Held" is a new word in play. Bound stays the name for sparks that join you after you destroy their people (DEC-0020).
- **SOC-54** loses "strengthens the Gloom nearby": with no Gloom clouds (DEC-0134), nothing grows from it.
- **Phases:** PH5.2 seeds Held planets; PH5.4 builds freeing them and the three choices, with giving light brightening them; how the Held react (trust, attacking you, siding with you later) is built with trust in PH6. The PH5.1 mockup shows a Held planet too.
- **Save:** Held planets and their light are part of PH5.2's Gloom save section. **Code:** nothing built yet.

## Follow-up

- [x] Docs updated: gloom, species-and-trust (SOC-21, SOC-54), progression, glossary, open-questions (OQ-41), phases, world-generation
- [x] Changelog line added
- [ ] The Held in mockup UI-022 (PH5.1)
