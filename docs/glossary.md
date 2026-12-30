---
title: Glossary
status: living
owner: Project owner
last_updated: 2026-12-30
decisions: [DEC-0035, DEC-0036, DEC-0037, DEC-0038, DEC-0043, DEC-0064, DEC-0072, DEC-0107, DEC-0110, DEC-0127, DEC-0131, DEC-0132, DEC-0134, DEC-0135, DEC-0136]
---

# Glossary

Names marked *(working)* are not final ([OQ-01](open-questions.md)). When a name changes, update it here first, then search and replace across the docs.

| Term | Meaning |
|---|---|
| **Spark** | One small light in your flock. Its own physics body with light from 0 up to its limit (100 to start; Light crystals raise it, DEC-0132). |
| **Flock** | All the sparks travelling with you. The game's character (P2). |
| **Light** | A spark's health, brightness and strength against the Gloom, all at once. Sparks give it to beacons (and later to settlements) out of their own light. |
| **Collected light** | Light gathered from loose motes: it goes straight into your sparks, the emptiest first, up to their limit. There is no shared pool (DEC-0132). |
| **Loose light / motes** | Drifting light the flock collects by passing through. |
| **Crystal** | What a glowing rock may hold: kept in your stores, then set for good into a planet you hold. Swarm crystals help the whole swarm, planet crystals only their planet; lost if that planet is taken (DEC-0127). |
| **Glowing rock** | A rock in a group your swarm mines all at once; it holds a crystal or nothing and is used up once mined (DEC-0110, DEC-0127). |
| **Stores** | The crystals you have mined and not yet set into a planet (DEC-0127). |
| **Rock field** | A field of small rocks between the planets that makes rushing risky (DEC-0110). |
| **Lead** | The mode where you fly one group yourself: its leader stays mid-screen and each swipe pushes it (DEC-0035). Any group can be flown (DEC-0131). |
| **Send** | The mode where you move the camera freely, tap groups to select them and hold on a point to send them there at the safe speed (DEC-0035, DEC-0072). |
| **Leader** | The spark a group follows: an ordinary spark of the group, picked automatically, which can go out; then the nearest member leads. No spark is you (DEC-0131; was "at first it is you", DEC-0036). |
| **Thrust / push** | What a swipe gives the leader in Lead. The swipe's length sets its strength; pushes add up (DEC-0038). |
| **Safe speed** | The speed below which sparks always avoid what is in the way. Send never goes faster. Upgrades can raise it. |
| **Order** | What a group is doing: flying by your pushes (Lead), holding where it is (just switched to Send), or going to a point it was sent to (DEC-0043). |
| **Avoidance** | Sparks steering around planets and other things on their own; it can fail above the safe speed. |
| **Selected group** | A group picked in Send with a tap: the selected groups are sent together, and a double tap flies the selected one in Lead (DEC-0072, DEC-0131). Split makes a new group. |
| **Braking** | Swiping against your travel to slow down before something hits. A core flying skill. |
| **Planet** | Any body in space; older docs say **rock** (DEC-0037). |
| **Soft limit / hard limit** | Impact speeds above which a spark scatters / loses light. Scaled by toughness. |
| **Scatter** | A spark knocked out of the flock; drifts and glows, and can be gathered back. |
| **Go out** | A spark's light reaches 0 and it is lost for good. |
| **Group** | Sparks that travel together behind one leader. At first the whole flock is one group; you split off more with Split (DEC-0035, DEC-0072). No group is yours more than another (DEC-0131). |
| **Left behind** | Sparks that fall too far behind their group, after a scatter or a sharp turn at speed. They keep their light and can be gathered back. |
| **Stream / stream factor** | The dense river of light the flock becomes after a few seconds of straight travel; the stream factor (0 to 1) is how far each spark has gone from murmuration to stream. |
| **Rock pull** | Every rock's gentle attraction on sparks, letting them land, orbit or slingshot. |
| **Orbit** | Circling a rock under its pull. Populated rocks hold visitors in orbit instead of letting them land; you give or attack from orbit, and attack a Gloom planet from its planet card. |
| **Stray** | A spark on its own, away from the flock. It flies until it lands or orbits, then makes its own choices. |
| **Bound** | Sparks made from the light left over when you attack and destroy a settlement. They fly with your flock. |
| **Attack** | Destroying a settlement from orbit: the planet becomes yours and some of them join you, Bound; the fastest gain and the heaviest cost (P3, DEC-0110). |
| **Talk** | The kind way to meet a settlement (DEC-0110): they may let you land, where you charge with their light and they start to trust you. |
| **Resettling** | Empty rocks not held by you slowly gaining new residents while you play. |
| **Flocking model** | The swappable rule set for how sparks respond to neighbors: Blend (default: murmuration plus stream), Crowd, Murmuration only, or Lead stream. |
| **Murmuration** | The starling-inspired flocking model: nearest-neighbor alignment with turning inertia, so turns ripple across the flock as waves of light. |
| **Light wave** | A ripple of brightness travelling through the flock as sparks turn one after another. |
| **Momentum-neutral** | Flocking forces that cancel out over the flock, so its center moves only as steering and collisions dictate. |
| **System** | One piece of simulation behavior with a written contract (what it reads, owns, consumes and emits). |
| **Contract test** | A shared test suite every implementation of a swappable rule must pass. |
| **Knockout test** | A test that runs the game with one optional system switched off. |
| **Mockup** | A phone-viewable preview of UI or a visual effect, approved by the owner before it is built. |
| **Toughness** | A species' multiplier on impact limits. |
| **Ring** | A band of distance from home with one new physics rule and one new species. |
| **Hearthfield** *(working)* | Ring 1, round home. The other rings are named with their encounters (DEC-0107). |
| **Chunk** | A square piece of the world, generated from the seed and its coordinates. |
| **Region** | A group of chunks sharing one beacon. |
| **Beacon** | A dead light; feed it enough light and its whole region is lit for good. |
| **Lit region** | Area where your flock heals slowly and hidden things appear. |
| **Rock** | The older word for a planet (DEC-0037). |
| **Settlement** | A rock with a hearth and a species living on it. |
| **Hearth** | A settlement's light. You give to it from orbit. |
| **Gloom** | The rival that expands, and always the enemy: holds planets that make shades and sends them to take planets and attack yours and your groups (DEC-0064, DEC-0134). |
| **Shade** | One unit of the Gloom's swarm (DEC-0134; was "dark mote"): like a spark, but dark. A spark and a shade that meet drain each other's light until one goes out (LGT-33, DEC-0136). |
| **Gloom planet** | A planet the Gloom holds (was "Gloom rock"). It makes shades; attack it from its planet card and it is freed when its last shade is gone (GLM-10, GLM-33). |
| **Held** | Sparks of a people the Gloom keeps dim on their own planet (DEC-0135). Once you beat the Gloom there you take the planet, leave them, or give them light (GLM-41). |
| **Shadow** | The dark over a Gloom planet: the shades it holds, shrinking as they go (GLM-11). |
| **Species** | A people of sparks with one movement trait and one trust unlock. Glimmers, Clingers, Puffs, Stones, Menders, Beacons-folk *(working)*. |
| **Trust** | A settlement's feeling toward you, −100 to +100, never shown as a number in play. |
| **Kin reputation** | A species' combined feeling toward you, built from all its settlements. |
| **Kin gossip** | News of what you did spreading between settlements of the same species. |
| **Joining** | Settlement members becoming part of your flock when trust is high. |
| **Rival** | A species whose kin reputation fell below about −50. |
| **Amends** | Giving generously to a species you have hurt, to slowly recover trust. |
| **Home** | The empty planet you find and settle first (DEC-0110); the world's origin; makes sparks; grows as species settle; holds the memory sky. |
| **Flock capacity** | How many sparks your home can support. |
| **Outpost** | A rock where you left part of your flock to light, heal and hold that place. Makes sparks up to its limit (DEC-0064). |
| **Planet level** | How far a planet you hold has been upgraded by feeding it sparks; raises its limit and how fast it makes sparks (DEC-0064). |
| **Light line** | A safe corridor with a gentle current between two nearby outposts. |
| **Keeper** | A veteran left in charge of an outpost. |
| **Veteran** | A long-lived or notable spark with a name, trail color, small bonus and short history. Max 12. |
| **Memory sky** | The sky above home where lost veterans become named stars. |
| **Unfinished business** | Map markers for things worth returning to: passed Gloom planets, half-fed beacons, rivals, waiting joiners. |
| **Journal** | The paused, HTML panel holding every number and detail. |
| **Rock card** | The small glowing card from a long press on a planet. |
| **Quality tier** | T0–T3 render settings chosen from measured frame time. |
| **Tuning file** | `src/config/tuning.ts`; home of every gameplay number. |
| **Command** | One player intent (`thrust`, `send`, `mode`, `give`...) passed to the simulation. |
| **Sim event** | Something the simulation reports happened in a step (impact, freed, joined...). |
| **Gate** | The playable-build test a phase must pass before the next one starts. |
| **Fall prototype** | The earlier movement prototype whose feel the game starts from. |
