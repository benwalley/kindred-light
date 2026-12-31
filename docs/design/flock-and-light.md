---
title: Flock, impacts, light and healing
status: approved
owner: Project owner
last_updated: 2026-12-30
decisions: [DEC-0013, DEC-0016, DEC-0017, DEC-0019, DEC-0020, DEC-0021, DEC-0032, DEC-0035, DEC-0036, DEC-0038, DEC-0043, DEC-0044, DEC-0047, DEC-0048, DEC-0054, DEC-0055, DEC-0056, DEC-0057, DEC-0064, DEC-0068, DEC-0071, DEC-0072, DEC-0075, DEC-0078, DEC-0083, DEC-0084, DEC-0085, DEC-0086, DEC-0088, DEC-0089, DEC-0090, DEC-0091, DEC-0092, DEC-0093, DEC-0094, DEC-0095, DEC-0096, DEC-0097, DEC-0098, DEC-0107, DEC-0109, DEC-0115, DEC-0122, DEC-0130, DEC-0131, DEC-0132, DEC-0134, DEC-0136, DEC-0137, DEC-0139, DEC-0141, DEC-0145, DEC-0146, DEC-0151]
---

# Flock, impacts, light and healing

The flock is the character (**P2**). Many small bodies follow a leader, each with its own light. No spark is you: each group's leader is one of its own sparks (DEC-0131). Light is health, brightness on screen and strength against the Gloom, all at once.

## Flock behavior

The flock is a **slow murmuration that follows its leader** (DEC-0035). In Lead it streams after the leader of the group you fly; in Send it travels to where you tapped and mills there. Keep it travelling straight and it draws itself out into a dense **stream of light**; turn, stop or land and it loosens back into a murmuration. On its own it steers around planets, as long as it isn't going too fast.

| ID | Rule |
|---|---|
| FLK-01 | How sparks follow (the **steering model**: following the leader or going to a point), how they avoid obstacles (the **avoidance model**), how sparks move around each other (the **flocking model**) and how the flock streams are separate rules, each swappable without touching anything else ([simulation.md](../technical/simulation.md#movement-and-flocking-models)). |
| FLK-02 | The flock reads as a living murmuration that becomes a stream when it travels straight. It can fly fast (top speed about 420 px/s, DEC-0038), and flying it fast without crashing is the skill. |
| FLK-03 | In Lead the camera keeps the leader of the group you fly in the middle of the screen. In Send the camera is yours to move (CTL-08). Other groups can be off screen. |
| FLK-04 | The species mix changes how the flock moves (to be re-thought for space with the species, [OQ-38](../open-questions.md#oq-38); the old ring rules are gone, DEC-0107): sticky sparks (Clingers) cling to walls, floaty ones (Puffs) fall slower, heavy ones (Stones) push through currents. Species can also adjust grab, spread and stream values (for example Puffs spread a pull slowly and stream loosely). See [species-and-trust.md](species-and-trust.md#species). |
| FLK-05 | Each spark is simulated individually; there is no "flock object" with its own physics. Which group a spark belongs to is chosen by the player (CTL-16), but the stream and the murmuration emerge from per-spark rules. |
| FLK-06 | Neighbor lookups use a spatial hash so cost grows with spark count, not its square. See [simulation.md](../technical/simulation.md). |
| FLK-07 | **Sparks may overlap and cross** (DEC-0048): the screen is a 2D view of something happening in 3D, so sparks pass in front of and behind each other and nothing has to keep them apart. Depth may show as size and brightness. The flock stays fast with thousands of sparks (PERF-03). |

> **Approved and built (mockup UI-004 rev 8, DEC-0054 to DEC-0056):** the look for thousands of sparks is open again. The `trail` line (DEC-0051 to DEC-0053) was turned down: the owner wants a flock that is natural, beautiful and interesting to watch, all following the leader with fewer direction changes than a murmuration, some spiralling that isn't obvious, overlapping but never a narrow stream. The owner chose Orbits from the rev 6 study (DEC-0054): at rest small groups circle you on slow, tilted orbits; flying, the groups keep orbiting in a plume with its point just behind you and a ragged back, sliding slowly up towards the point and back, its tail longer the faster you fly but capped, and no spark passes you once you fly steadily; slow turbulence and a vague clumping keep it alive, and denser patches glow brighter (DEC-0055). Rev 8 shows it and was approved on 2026-12-13; it is built as the `orbits` look, the default (`flock.model` 2, DEC-0056), where it replaces how FLK-30 to FLK-36 and FLK-60 to FLK-65 are built: no murmuration waves or stream, the plume's shape instead. The `blend` look stays on the tuning panel. Since DEC-0075 (mockup UI-009 rev 4) each spark is drawn **sharp**: a small solid dot with a short faint glow, so each spark reads on its own instead of the flock melting into haze; past the safe speed its colour warms towards amber.

> **Changed:** the flock was pulled by gravity from where the swipe started (DEC-0016). It now follows a leader or goes where it is sent, and avoids planets on its own ([DEC-0035](../DECISIONS.md)). The slow murmuration and the stream carry forward.

Mockup: [UI-001 rev 3](ui-mockups.md#registry). Exact numbers are tuning values ([tuning-reference.md](tuning-reference.md#flock)).

## Following and avoiding

How a group travels (DEC-0035). Built in the new PH1.

| ID | Rule |
|---|---|
| FLK-80 | **Following:** in Lead, the sparks of the group you fly steer toward its leader, settling around and behind it. Moving fast, they form the stream behind the leader (FLK-60). |
| FLK-81 | **Going to a point:** in Send, the selected group steers to the destination at the safe speed, slows as it arrives, and mills there as a murmuration until it is given somewhere else to go. As built in PH1.9 (DEC-0043), the leader flies there and its followers keep round it; the murmuration's look comes with PH1.11. |
| FLK-82 | **Avoiding:** each spark looks ahead along its path, farther the faster it goes, and steers around planets and other obstacles, limited by how fast it can turn (its **agility**). **Sparks flow round planets like water round a rock, without slowing** (DEC-0071, UI-008): near a planet, the part of a spark's heading that goes into it bends along it instead, more the closer it is, from about 35 px beyond the clearance (plus 0.35 s of its speed, so faster sparks bend earlier), and its speed is kept; it never brakes. The closer the planet and the more squarely it heads in, the more of its agility the turn takes, and steering gets the rest. Its place in the flock, if it falls on a planet, is spread over a band round it rather than stacked on the rim, and where it wants to go bends the same way, so a flock circling or passing a planet swirls round it instead of piling up on it. (Built first in PH1.10, DEC-0044, from UI-003: it looked 1.1 s of its speed ahead plus 18 px, up to 110 px, turned away from the planet ahead and braked a little; `avoid.model` 0 keeps that for comparison.) It keeps a wide berth: it steers to pass about 24 px clear of a planet's surface, or down the middle of a narrower gap between two planets (DEC-0057; it was 9 px). The leader avoids only in Send: in Lead you fly it yourself. A sent leader also aims past any planet in its way, and each follower's place in the swarm keeps clear of planets, so the group flows round them. |
| FLK-83 | **Safe speed:** below the safe speed, avoidance always succeeds. Above it, the faster the group goes, the more sparks fail to turn in time and hit things; impacts then follow the [impact rules](#impacts). Send never goes above the safe speed (CTL-15). Upgrades can raise the safe speed and agility ([OQ-26](../open-questions.md)). Flowing (DEC-0071) still fails above it: a spark rushing head-on at top speed starts bending far too late. As built in PH1.10 (DEC-0044), "succeeds" means no spark ever hits a planet: a big planet's pull can draw a spark crossing its face onto the surface at a crawl (under a tenth of the safe speed) while it turns away, a brush far below the soft limit. Checked by the avoidance contract suite. |
| FLK-84 | **Readable rush:** when a group is above the safe speed it shows it, so a crash always reads as "I went too fast" (PRG-06). How it shows is decided in mockup UI-003: as built (PH1.7, PH1.10), every spark warms to amber past the safe speed, the speed ring turns amber past its tick, the heading line ends in a cross where you would hit (pale, amber past the soft limit, red past the hard), and a hit past the soft limit flashes with a ring. |
| FLK-85 | **A new leader at once** (DEC-0131): if a group's leader goes out, the member nearest it leads at once, so a group is never leaderless while it has sparks; this holds for the group you fly too. A group whose last spark goes out is gone. (Was: a leaderless group drifted and, if no leader came, its sparks forgot you and became strays (DEC-0036), to be built with strays in PH5.3; the nearest member led in the meantime, PH2.2, DEC-0089.) |
| FLK-86 | **Gathering:** a group passing within about 60 px of scattered or left-behind sparks, takes them in: they follow its leader. **As built (PH1.12, DEC-0068):** groups that each have a leader merge only where one stops: one sent to arrive within `group.gatherReach` (60 px) of another's edge, or called back to you. Scattered and left-behind sparks come with PH2.  **From DEC-0072:** groups with a leader merge only when you press Merge, or when one you call back reaches you. |

### Removed: the grab

FLK-40 to FLK-46 (pulled from where you touch, hold to grab more, the pull spreading through touch, each spark keeping its own pull, groups linked by nearness, tearing away by a hard pull, tap to float) are removed by DEC-0035. Groups are now chosen by the player (CTL-16).

## How the flock moves together (murmuration)

These rules give the flock its look whenever it is not streaming. They come from the starling research in [research/flocking.md](../research/flocking.md).

| ID | Rule |
|---|---|
| FLK-30 | **Nearest neighbors, not a radius:** each spark responds to its nearest 7 neighbors (test 5 to 8), so a stretched flock stays one flock. |
| FLK-31 | **Turning inertia:** each spark has a heading and a turn rate; neighbors push on the turn rate, so a turn spreads across the flock as a wave. |
| FLK-32 | **Light waves:** a spark brightens and stretches while it turns, so turns read as ripples of light. A new swipe starts a wave that runs back from the leader. |
| FLK-33 | **Shimmer:** a small seeded heading noise and gentle wobble keep the flock alive instead of settling into a grid. |
| FLK-34 | **Shape follows state:** floating → a slow swirl (mill); resting → a loose swarm; falling → a flowing, elongated swarm. Shapes blend over about 1 second. As built (PH1.11, DEC-0047): mill while the group is held or sent in Send and its leader is nearly still, flow while it travels, a loose swarm otherwise. |
| FLK-35 | **Density target:** spark glow covers roughly 30 to 40% of the flock's area, so it blooms but individual sparks still read. |
| FLK-36 | **Travelling disturbances:** an impact or the Gloom nearby starts a small agitation wave that travels through the whole group, as a telegraph. As built (PH1.11): a hit past the soft limit kicks the turns of the sparks round it; the Gloom's comes with the Gloom (PH5). |

## The stream: straight travel draws the flock out

| ID | Rule |
|---|---|
| FLK-60 | **Stream factor:** each spark has a stream factor from 0 (murmuration) to 1 (stream). It grows while the spark is following or being sent, moves faster than about 30% of top speed and its smoothed heading turns slower than about 0.45 radians per second; it is full after about 4 seconds of straight travel. It falls back within about 0.8 seconds when the spark turns, floats, rests or touches a surface. |
| FLK-61 | **Becoming a stream:** as the factor grows, the murmuration's own motion, shimmer and group pull fade out. Sparks squeeze toward their line of travel and each follows the nearest spark just ahead of it, slightly offset across the width. The result is a dense, narrow river. As built (PH1.11, DEC-0047), as in UI-003 rev 2: each spark's place slides to its own point on the leader's trail, further back by its rank, so each follows the path the sparks ahead took. |
| FLK-62 | **Follows its own path:** because each spark follows the one ahead, the stream travels along the path its front took. A tight turn makes the tail cut the corner, and turning loosens the stream back into a murmuration. |
| FLK-63 | **Light along the bends:** in the stream, brightness follows how fast a spark's travel direction turns, so each bend travels down the stream as light. |
| FLK-64 | **Readable glow:** each spark's glow dims with local density and stream factor, so a packed stream or pile glows without blowing out to white (P5). |
| FLK-65 | **Disturbances break it locally:** a ripple or impact knocks nearby sparks' stream factor down (to about 40%), so the stream frays there and re-forms. |

## Guarantees

Checked by contract tests ([testing-strategy.md](../technical/testing-strategy.md#contract-tests)).

| ID | Rule |
|---|---|
| FLK-20 | **Momentum-neutral within each group:** flocking and stream forces sum to zero over each group, so a group's center moves only as steering, avoidance and collisions dictate. |
| FLK-21 | **Bounded internal motion:** a spark's speed relative to its group's mean velocity is capped, so flocking alone can't push a spark past the soft impact limit. The cap loosens while streaming, since the stream moves as one. |
| FLK-22 | **Fade near surfaces:** flocking fades to zero as a spark approaches a surface, so landings are decided by steering and avoidance. |
| FLK-23 | Removed; replaced by FLK-53 (DEC-0016). |
| FLK-24 | Removed; replaced by FLK-52 (DEC-0016). |
| FLK-50 | Removed: the gravity preview (DEC-0035). Whether Lead shows where the leader is heading is decided in mockup UI-003. |
| FLK-51 | **Readable danger:** anything that can hurt or lose sparks besides a direct impact (sparks falling behind, the tail cutting a corner) is visible as it starts and grows with something the player controls: speed and turn tightness. |
| FLK-52 | **Deterministic and allocation-free** (SIM-02, SIM-05). Shimmer and any other noise use the seeded flock stream. |
| FLK-53 | **Only moving sparks are moved:** scattered and outpost sparks are left to their own rules; regathering (FLK-11) is separate. |

## Alternative models (kept for comparison)

Built behind the same interfaces so they can be switched on in the tuning panel. They are not the plan unless a later decision says so. So far `crowd` is built (`flock.model` 0 on the tuning panel, DEC-0047); the others are not.

| Model | Look | Based on |
|---|---|---|
| **Crowd** | Loose physical crowd; gentle boids forces, no light waves | Reynolds boids |
| **Murmuration only** | FLK-30 to FLK-36 under uniform gravity, never streaming | Starling research |
| **Lead stream** | A path-following stream led from the front with limited turning and wander (UI-001 rev 2) | Reynolds path following |

## Impacts

Every spark has light from 0 up to its **limit**, `light.limit` (100 to start, the same for every spark; DEC-0085, closing [OQ-25](../open-questions.md#oq-25)). Light crystals raise the limit (PRG-09, DEC-0132); species or age may give each its own limit later. Light shows as each spark's size and brightness against its limit (LGT-09). Any spark can go out (DEC-0131).

| Impact speed into a surface | Result |
|---|---|
| Below the soft limit (about a third of top speed, about 140 px/s) | Bounce and settle. No loss. Sparks at the safe speed never hit anything (FLK-83). Since PH1.10 every touch bounces: 0.35 of the speed into the surface back, and 0.7 of the velocity kept (DEC-0044). |
| Soft to hard limit (about 140 to 280 px/s) | The spark **scatters**: it leaves the stream and drifts slowly, keeping its light. |
| Above the hard limit (about two thirds of top speed, about 280 px/s) | The spark loses light in proportion to how far over the limit it was. |
| Light reaches 0 | The spark goes out and is gone, wherever it is; the Gloom captures nothing (DEC-0134). |

> **Changed:** the limits were about 250 and 500 px/s at the old speeds. They keep the same proportions to top speed after the slowdown (DEC-0016).

> **Built in PH2.2** (DEC-0089): the bands add up, so a hit past the hard limit also scatters the spark. A scattered spark stays in its group and drifts on the momentum the bounce left it for `group.scatterWait` (1 s), unsteered and unbraked, then flies back to its group like any follower (DEC-0090); only one knocked farther than `group.leaveDistance` from its leader is left behind and waits (FLK-14). It keeps its light while it waits (FLK-10, DEC-0091). Light lost is 1.2 per px/s over the hard limit (`impact.lossPerOverspeed`, from UI-003), so a head-on hit at about 365 px/s puts out a full spark. A spark going out swells to twice its size in amber and fades over a second where it was, as in UI-003, and is gone. A group's leader is never scattered. Since DEC-0131 no spark is you, and any spark can go out, a leader too: the member nearest it leads.

| ID | Rule |
|---|---|
| LGT-01 | Impact speed is the velocity component along the surface normal at contact. |
| LGT-02 | Soft and hard limits scale with each species' toughness. |
| LGT-03 | Light loss above the hard limit is proportional to overspeed: `loss = (speed − hard) × lossPerOverspeed × (1 / toughness)`. The coefficient is a tuning value. |
| LGT-04 | A spark at 0 light goes out permanently, near the Gloom too: nothing is captured (DEC-0134; was: captured and held by the Gloom until freed). Every spark can go out, the one leading the group you fly included (DEC-0131). As built (PH2.2, DEC-0089): Light emits `SparkOut` and the spark is gone from play, skipped by every system, keeping its slot in the arrays. |
| LGT-05 | Judging how fast you can fly through what is ahead, slowing down in time (swiping against your travel) and taking wide turns at speed are the core flying skills (DEC-0035). |
| LGT-06 | Every light loss is visible as it happens (flash, dimming, a sound in PH8). No silent damage. |
| LGT-08 | Removed (DEC-0131): your spark never went out, its light stopping at `light.youMin` (DEC-0084). No spark is you now, and any spark can go out (LGT-04). |
| LGT-09 | **Light shows as size and brightness** (mockup UI-011, Shrink, DEC-0083): a spark losing light is drawn smaller, down to `light.shrinkTo` (0.4) of its size with none, and a little dimmer, down to `light.dimTo` (0.68), and its short glow and whiteness fade with it, so a nearly spent spark is a small bare dot while a full one glows. A group's leader shows its light the same way. The drawn light follows the sim's within about 0.2 s, so a loss is seen as it happens (LGT-06). Built in PH2.1 (DEC-0086). Never shown as a number (STD-D05). |
| LGT-07 | Danger is telegraphed: a group above the safe speed shows it (FLK-84), more strongly the closer it is to hitting something. (Style decided in UI-003 and PH2.2.) |

## Fighting the Gloom's swarm

DEC-0064, as in Auralux but not one for one; a fight drains both sides over a few seconds (DEC-0134, DEC-0136). The numbers are tuning values, set by feel in PH5.3.

| ID | Rule |
|---|---|
| LGT-30 | Where your sparks meet the Gloom's shades ([GLM-32](gloom.md#the-glooms-swarm)) they wipe each other out. |
| LGT-31 | **Not one for one:** how many shades a spark outlasts comes from its **light** and its **worth**: its **species** (for example Beacons-folk count double), its **age and veteran status** (PRG-01) and its **upgrades** ([OQ-26](../open-questions.md)); see LGT-33. |
| LGT-32 | Every loss in a fight is visible as it happens (LGT-06), and before you commit you judge the Gloom's strength by what you see, its ring of shades and its smoke; the planet card says nothing about it (PRG-06, DEC-0146). |
| LGT-33 | **A fight takes time and drains both ways** (DEC-0136): a spark and a shade that come within reach lock together, a beam of light from each meeting in a bright knot (DEC-0139; look approved in UI-024, DEC-0141), and each drains the other's light while they stay close; a shade holds light as a spark does (its strength, more farther out). Several can drain one at once when they outnumber it. The one whose light runs out goes out in a tiny pop (LGT-04, DEC-0139). A one-on-one fight lasts long enough to send more sparks or pull back, longer than DEC-0136's several seconds, and it is plain who is winning (DEC-0137); moving out of reach ends it. A spark's worth (LGT-31) scales how fast it drains a shade, 1 until species, veterans and upgrades are built. (Was: the shade was gone at once and the spark lost its strength, DEC-0134.) |

**As built (PH5.3, DEC-0151):** shades coming into a group share its sparks out, one to a spark before doubling up, and lock on within `gloom.reach` (48 px); the lock breaks past `gloom.breakAt` (80 px). Each shade drains its spark 1.5 light a second (`gloom.drain`) and each spark with shades on it drains one back, times its worth (1 for now); spare sparks nearby join in, up to `gloom.gang` (2) on one shade, so a group that outnumbers its shades wins sooner. A ring 2 shade (45 light) on its own lasts about 30 s; your spark (100) about a minute. Shades never fly faster than `gloom.shadeSpeed` (65 px/s), below a sent group's 75, so pulling back always works. The shades shrink and dim as they lose light, and go out in a burst; a spark's loss goes through Light, which puts it out as any other loss. Every number is on the tuning panel under `gloom`.

## Scattering and gathering

| ID | Rule |
|---|---|
| FLK-10 | Scattered and left-behind sparks **keep their light** however long they wait; nothing takes it over time, only the Gloom (GLM-20, PH5; DEC-0091). They look like any spark while they wait (mockup UI-012, DEC-0093). (Was: they glow faintly for about 60 seconds, then dim slowly.) |
| FLK-11 | Scattered and left-behind sparks rejoin when any group of the flock passes within about 60 px: they follow its leader (FLK-86). A spark found this way glints: a quick pale gold ring spreads from it and fades (UI-012, DEC-0093). |
| FLK-12 | Scattering costs time; only hard hits cost light. As built (PH2.2, DEC-0090): a knocked-loose spark keeps its momentum and drifts off course for `group.scatterWait` (1 s), then flies back to its group if it is within `group.leaveDistance`; it never just stops. |
| FLK-13 | Rival species may collect your scattered sparks before you can ([species-and-trust.md](species-and-trust.md#rivals)). |
| FLK-14 | Left-behind sparks (sparks that fall more than about 110 px behind their group, for example after a scatter or a sharp turn at speed) follow the same rules as scattered ones while near: they keep their light, glow, and can be gathered back. Once out of reach, more than `group.leaveDistance` (1,500 px) from their group's leader, they leave the group, slow to a stop (`group.waitBrake`) and **wait where they stopped** until a group comes by (FLK-11; DEC-0078). They no longer drift off as strays. |

## Strays: sparks on their own

Sparks that leave the flock live their own stories (DEC-0019). The player never commands them; the sparks choose, from their species, character and light.

| ID | Rule |
|---|---|
| FLK-70 | **Strays:** groups no longer turn into strays (FLK-85, DEC-0131); where strays come from is for the strays phase; left-behind sparks wait where they stopped instead (FLK-14, DEC-0078), and whether they ever become strays is for the strays phase ([OQ-19](../open-questions.md#oq-19)). Strays are built in PH5.6 (DEC-0092, DEC-0134). It keeps drifting, bent by planet pull (WLD-40), until it lands on a planet or is drawn into orbit. |
| FLK-71 | **Their own choice:** what a stray does when it arrives is chosen by the stray, from its species, character (veteran traits) and light. Choices are seeded and deterministic (SIM-02). |
| FLK-72 | **At a populated rock:** strays orbit. Over time they may become friends with the residents, joining that settlement and raising its trust in you, or be attacked by them, depending on who lives there ([species-and-trust.md](species-and-trust.md#strays-at-settlements)). |
| FLK-73 | **At an empty rock:** strays may settle there, making a small outpost of yours ([outposts.md](outposts.md#strays-who-settle)). |
| FLK-74 | **At the Gloom:** strays may attack the Gloom, or orbit and be slowly picked off by it ([gloom.md](gloom.md#strays-and-the-gloom)). |
| FLK-75 | **Only while you play:** strays travel and choose only while the game runs (NO-06, WLD-32). |
| FLK-76 | **Found by looking:** there are no notices about strays. You learn what became of them only by going to look: their orbit, their new outpost, or the Gloom planet they fought is there to find (DEC-0021). |

## Healing

| Source | Speed | Condition |
|---|---|---|
| Being in a lit region | Slow | Always |
| Orbiting a friendly settlement | Fast | That species trusts you enough (trust above about 30) (SOC-55) |
| Home | Fastest, grows with home | Always |
| Gathering loose light | At once, the emptiest sparks first (LGT-13) | Only where loose light lies, farther out |
| Healer species (Menders) in the flock | Slow, nearby sparks | Must have rescued one |
| Resting at your own outpost | Fast | Always ([outposts.md](outposts.md)) |

| ID | Rule |
|---|---|
| LGT-10 | Healing sources stack additively up to a per-second cap (tuning value) so no combination is instant except gathering loose light (LGT-13). As built (PH4.4, DEC-0122): home's light heals `heal.homeRate` (2 light a second, empty to full in 50 s) once home is settled, and a lit beacon's light `heal.beaconRate` (PH4.3), added up to `heal.cap` (15). The lit zone and the hearth of PH2.4 (DEC-0094, DEC-0095) went with PH4.4. |
| LGT-12 | **Healing shows** (mockup UI-013, DEC-0094): home's light (and a lit beacon's) is bright against the dark (WLD-15); home glows warm from within (Glow, UI-019); a healing spark grows back (LGT-09) and twinkles a little brighter and whiter until it is full (Glimmer), steady with reduced motion. Wisps of light from the hearth were tried and turned down for now (UI-013 revs 2 and 3, DEC-0096). |
| LGT-11 | Healing never happens while the app is closed (NO-06). |

## Collected light

Loose light motes drift in the world; the flock collects them by passing through. Since DEC-0132 there is no shared pool: gathered light goes straight into the sparks, up to each one's limit, and the sparks give their own light to beacons (and later to settlements). See [world.md](world.md#what-sits-in-the-world).

| ID | Rule |
|---|---|
| LGT-13 | **Gathering** (mockup UI-014, DEC-0097): a loose mote drifts slowly where it lies, alone or in a drift of about 20. A spark of yours passing within `motes.reach` (48 px, DEC-0130) gathers it: the mote is drawn into that spark in a quick streak and the spark flashes whiter for a moment (Absorb). Its light, `motes.worth` (100, one spark's full light at the starting limit), spreads at once over every spark you have in play, the emptiest first: the lowest are raised to the next lowest, and so on, up to each spark's limit, so hurt sparks heal first and then every spark grows together. Light left over when every spark is full is lost (DEC-0132; until then it went into the pool). A mote looks like a soft warm orb with a small bright heart that breathes slowly (Ember), steady with reduced motion. |
| LGT-14 | Removed (DEC-0132): the pool showed as Halo, a warm halo round the leader of the group you fly (UI-014, DEC-0097). With no pool there is no Halo: each spark's own size and brightness show its light (LGT-09). |
| LGT-15 | **Sparks feed beacons from their own light** (DEC-0132, replacing Auto spending of the pool, DEC-0097, DEC-0115): when a group's leader stops beside an unlit beacon (WLD-10), that group's sparks pour their light into it, `beacons.rate` a second in all, the fullest giving most. Each spark keeps `light.keep` (20%) of its limit and never gives below it, so feeding never puts a spark out; a spark already at or under that gives nothing. When the group has nothing left above it, feeding stops, and the beacon keeps what it got (WLD-12). |

As built (PH2.5, DEC-0098): motes lie in tiles of `motes.tileSize` (1,000 px), a drift in about half of them (`motes.driftChance`) and a few lone motes, none within `motes.clearStart` (900 px) of the start; any spark in play gathers, sent or waiting on its own. (The spend model `motes.spend` went with the pool, DEC-0132.)

A gathered mote is gone for good (DEC-0109, closes [OQ-36](../open-questions.md#oq-36)): fresh loose light is always farther out, and near home the flock heals in home's light and lit beacons' (PH4.4, DEC-0122).

## Future extensions

- Veteran-specific flight quirks ([EP-015](../roadmap/backlog.md)).
- Spark lineage: sparks born at outposts inherit traits ([EP-017](../roadmap/backlog.md)).
- Pairs of bonded veterans that try to stay together ([EP-016](../roadmap/backlog.md)).
