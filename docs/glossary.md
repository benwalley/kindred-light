---
title: Glossary
status: living
owner: Project owner
last_updated: 2026-12-06
---

# Glossary

Names marked *(working)* are not final ([OQ-01](open-questions.md)). When a name changes, update it here first, then search and replace across the docs.

| Term | Meaning |
|---|---|
| **Spark** | One small light in your flock. Its own physics body with light from 0 to 100. |
| **Flock** | All the sparks travelling with you. The game's character (P2). |
| **Light** | A spark's health, brightness and strength against the Gloom, all at once. Also the collected pool you spend. |
| **Collected light** | The shared pool from loose light motes and gifts; spent to heal, give, or feed beacons. |
| **Loose light / motes** | Drifting light the flock collects by passing through. |
| **Gravity / pull** | The direction and strength you set with a swipe. Each spark keeps the last pull it received, so different groups can be pulled different ways. |
| **Float** | Gravity off (tap) for the group you touch. It keeps its momentum. |
| **Slow motion / preview** | Time at about 8% while a finger is down (DEC-0032), with a dotted path showing where the held sparks will go. |
| **Braking** | Swiping the opposite way before landing to cut impact speed. The core skill. |
| **Soft limit / hard limit** | Impact speeds above which a spark scatters / loses light. Scaled by toughness. |
| **Scatter** | A spark knocked out of the flock; drifts and glows, and can be gathered back. |
| **Go out** | A spark's light reaches 0 and it is lost for good (unless captured). |
| **Captured** | A spark that went out next to the Gloom; held by that Gloom rock until freed. |
| **Grab** | Which sparks a swipe pulls: those near where the finger first touched, more if you hold before dragging. |
| **Held** | How strongly the current swipe holds a spark (0 to 1). The hold spreads to touching sparks. |
| **Reach** | How far from the touch the grab extends; grows while you hold still. |
| **Group** | Sparks linked through near neighbors. The largest is the **main group**, which the camera follows. |
| **Left behind** | Sparks torn away from the main group by a hard, small grab. They keep their old pull and light and can be gathered back. |
| **Stream / stream factor** | The dense river of light the flock becomes after a few seconds of straight travel; the stream factor (0 to 1) is how far each spark has gone from murmuration to stream. |
| **Rock pull** | Every rock's gentle attraction on sparks, letting them land, orbit or slingshot. |
| **Orbit** | Circling a rock under its pull. Populated rocks hold visitors in orbit instead of letting them land; you give, attack or fight the Gloom from orbit. |
| **Stray** | A spark on its own, away from the flock. It flies until it lands or orbits, then makes its own choices. |
| **Bound** | Sparks made from the light left over when you attack and destroy a settlement. They fly with your flock. |
| **Attack** | Destroying a settlement from orbit; the fastest gain and the heaviest cost (P3). |
| **Resettling** | Empty rocks not held by you slowly gaining new residents while you play. |
| **Deep well** | A rock or empty point in The Wells with a pull strong enough to trap the flock in orbit. |
| **Flocking model** | The swappable rule set for how sparks respond to neighbors: Blend (default: murmuration plus stream), Crowd, Murmuration only, or Lead stream. |
| **Murmuration** | The starling-inspired flocking model: nearest-neighbor alignment with turning inertia, so turns ripple across the flock as waves of light. |
| **Light wave** | A ripple of brightness travelling through the flock as sparks turn one after another. |
| **Momentum-neutral** | Flocking forces that cancel out over the flock, so its center moves only as gravity and collisions dictate. |
| **System** | One piece of simulation behavior with a written contract (what it reads, owns, consumes and emits). |
| **Contract test** | A shared test suite every implementation of a swappable rule must pass. |
| **Knockout test** | A test that runs the game with one optional system switched off. |
| **Mockup** | A phone-viewable preview of UI or a visual effect, approved by the owner before it is built. |
| **Toughness** | A species' multiplier on impact limits. |
| **Ring** | A band of distance from home with one new physics rule and one new species. |
| **Hearthfield, Frostdrift, Bloomreach, The Wells, Streamways, Stillness** *(working)* | Rings 1 to 6. |
| **Chunk** | A square piece of the world, generated from the seed and its coordinates. |
| **Region** | A group of chunks sharing one beacon. |
| **Beacon** | A dead light; feed it enough light and its whole region is lit for good. |
| **Lit region** | Area where the Gloom can't grow, your flock heals slowly and hidden things appear. |
| **Rock** | Any floating body: stone, ice, spring, cracked, well. |
| **Settlement** | A rock with a hearth and a species living on it. |
| **Hearth** | A settlement's light. You give to it from orbit. |
| **Gloom** | Spreading darkness; drains sparks, latches onto weak settlements. |
| **Gloom rock** | A rock the Gloom has latched onto; freed by pushing back its shadow with light, from orbit if people live there. |
| **Shadow** | How strong the Gloom is on a rock. |
| **Species** | A people of sparks with one movement trait and one trust unlock. Glimmers, Clingers, Puffs, Stones, Menders, Beacons-folk *(working)*. |
| **Trust** | A settlement's feeling toward you, −100 to +100, never shown as a number in play. |
| **Kin reputation** | A species' combined feeling toward you, built from all its settlements. |
| **Kin gossip** | News of what you did spreading between settlements of the same species. |
| **Joining** | Settlement members becoming part of your flock when trust is high. |
| **Rival** | A species whose kin reputation fell below about −50. |
| **Amends** | Giving generously to a species you have hurt, to slowly recover trust. |
| **Home** | Your first rock and the world's origin; grows as species settle; holds the memory sky. |
| **Flock capacity** | How many sparks your home can support. |
| **Outpost** | A rock where you left part of your flock to light, heal and hold that place. |
| **Light line** | A safe corridor with a gentle current between two nearby outposts. |
| **Keeper** | A veteran left in charge of an outpost. |
| **Veteran** | A long-lived or notable spark with a name, trail color, small bonus and short history. Max 12. |
| **Memory sky** | The sky above home where lost veterans become named stars. |
| **Unfinished business** | Map markers for things worth returning to: passed Gloom rocks, half-fed beacons, rivals, waiting joiners. |
| **Journal** | The paused, HTML panel holding every number and detail. |
| **Rock card** | The small glowing card from pinching in on a rock. |
| **Quality tier** | T0–T3 render settings chosen from measured frame time. |
| **Tuning file** | `src/config/tuning.ts`; home of every gameplay number. |
| **Command** | One player intent (`setGravity`, `float`, `give`...) passed to the simulation. |
| **Sim event** | Something the simulation reports happened in a step (impact, freed, joined...). |
| **Gate** | The playable-build test a phase must pass before the next one starts. |
| **Fall prototype** | The earlier movement prototype whose feel the game starts from. |
