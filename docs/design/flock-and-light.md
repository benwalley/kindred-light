---
title: Flock, impacts, light and healing
status: approved
owner: Project owner
last_updated: 2026-12-06
decisions: [DEC-0013, DEC-0016, DEC-0017, DEC-0019, DEC-0020, DEC-0021, DEC-0032]
---

# Flock, impacts, light and healing

The flock is the character (**P2**). One gravity moves many small bodies, each with its own light. Light is health, brightness on screen and strength against the Gloom, all at once.

## Flock behavior

The flock is a **slow murmuration that you pull by one part**. A swipe grabs the sparks nearest where your finger lands, the pull spreads through the sparks touching them, and the rest follow like a stretchy cloth. Pull too hard and part of the flock tears away and is left behind. Keep it travelling straight and it draws itself out into a dense **stream of light**; turn, float or land and it loosens back into a murmuration (DEC-0016).

| ID | Rule |
|---|---|
| FLK-01 | How a swipe moves sparks (the **grab**), how sparks move around each other (the **flocking model**) and how the flock streams are separate rules, each swappable without touching anything else ([simulation.md](../technical/simulation.md#movement-and-flocking-models)). |
| FLK-02 | The flock reads as a living murmuration that becomes a stream when it travels straight. It moves much more slowly than the original plan, and steering it is a skill. |
| FLK-03 | The camera follows the **main group** (the largest group) with some look-ahead. Left-behind groups can go off screen. |
| FLK-04 | The species mix changes how the flock moves: sticky sparks (Clingers) cling to walls, floaty ones (Puffs) fall slower, heavy ones (Stones) push through currents. Species can also adjust grab, spread and stream values (for example Puffs spread a pull slowly and stream loosely). See [species-and-trust.md](species-and-trust.md#species). |
| FLK-05 | Each spark is simulated individually and keeps its own pull; there is no "flock object" with its own physics. Groups, the stream and the murmuration all emerge from per-spark rules. |
| FLK-06 | Neighbor lookups use a spatial hash so cost grows with spark count, not its square. See [simulation.md](../technical/simulation.md). |

> **Changed:** the flock was one crowd under one uniform gravity, at the Fall prototype's speeds (gravity about 850 px/s², top speed about 750 px/s). It is now much slower, it is pulled from where the swipe starts, and it streams when travelling straight ([DEC-0016](../DECISIONS.md)). This supersedes the murmuration proposal ([DEC-0013](../DECISIONS.md)), whose rules are now part of the default.

Mockup: [UI-001 rev 3](ui-mockups.md#registry). Exact numbers are tuning values ([tuning-reference.md](tuning-reference.md#flock)).

## The grab: how a swipe pulls the flock

| ID | Rule |
|---|---|
| FLK-40 | **Pulled from where you touch:** a swipe's gravity is applied first to the sparks nearest the point where the finger first touched. How strongly each spark is **held** falls off with its distance from the touch (the **reach**). If the touch misses the flock, the sparks nearest the touch count as the start. |
| FLK-41 | **Hold to grab more:** a quick touch-and-drag has a small reach (about 35 px). Holding still before dragging grows the reach to about 260 px over about 1 second. While the finger is down, held sparks glow and a faint ring shows the reach. |
| FLK-42 | **The pull spreads through touch:** held sparks pass the pull to sparks touching them (within about 24 px), at a tunable rate (about 1.2 per second) and slightly weaker at each hand-off. Sparks that are not touching don't receive it. |
| FLK-43 | **Each spark keeps its pull:** a spark keeps the last gravity it received until a new pull reaches it. Separate groups can therefore be sent in different directions, one swipe each. |
| FLK-44 | **Groups:** sparks linked through neighbors closer than about 30 px (more while streaming) form a **group**. Each group pulls its own sparks gently together, so a pulled edge drags the rest along like a stretchy cloth before it tears. |
| FLK-45 | **Left behind:** a hard, quick pull on a small grab can tear part of the flock away before the pull spreads. Sparks farther than about 110 px beyond the main group's edge are **left behind**: they keep their old pull, keep their light and rejoin when any group touches them (FLK-11). Small stragglers within that distance drift back to the main group on their own. Left-behind sparks that leave the active area become strays (FLK-70). |
| FLK-46 | **Tap floats what you touch:** a tap holds sparks the same way, and gravity-off spreads through the touched group. A tap with a long hold floats a large area. |

## How the flock moves together (murmuration)

These rules give the flock its look whenever it is not streaming. They come from the starling research in [research/flocking.md](../research/flocking.md).

| ID | Rule |
|---|---|
| FLK-30 | **Nearest neighbors, not a radius:** each spark responds to its nearest 7 neighbors (test 5 to 8), so a stretched flock stays one flock. |
| FLK-31 | **Turning inertia:** each spark has a heading and a turn rate; neighbors push on the turn rate, so a turn spreads across the flock as a wave. |
| FLK-32 | **Light waves:** a spark brightens and stretches while it turns, so turns read as ripples of light. A new swipe starts a wave in the held sparks. |
| FLK-33 | **Shimmer:** a small seeded heading noise and gentle wobble keep the flock alive instead of settling into a grid. |
| FLK-34 | **Shape follows state:** floating → a slow swirl (mill); resting → a loose swarm; falling → a flowing, elongated swarm. Shapes blend over about 1 second. |
| FLK-35 | **Density target:** spark glow covers roughly 30 to 40% of the flock's area, so it blooms but individual sparks still read. |
| FLK-36 | **Travelling disturbances:** an impact or the Gloom nearby starts a small agitation wave that travels through the whole group, as a telegraph. |

## The stream: straight travel draws the flock out

| ID | Rule |
|---|---|
| FLK-60 | **Stream factor:** each spark has a stream factor from 0 (murmuration) to 1 (stream). It grows while the spark has a pull, moves faster than about 30% of top speed and its smoothed heading turns slower than about 0.45 radians per second; it is full after about 4 seconds of straight travel. It falls back within about 0.8 seconds when the spark turns, floats, rests or touches a surface. |
| FLK-61 | **Becoming a stream:** as the factor grows, the murmuration's own motion, shimmer and group pull fade out. Sparks squeeze toward their line of travel and each follows the nearest spark just ahead of it, slightly offset across the width. The result is a dense, narrow river. |
| FLK-62 | **Follows its own path:** because each spark follows the one ahead, the stream travels along the path its front took. A tight turn makes the tail cut the corner, and turning loosens the stream back into a murmuration. |
| FLK-63 | **Light along the bends:** in the stream, brightness follows how fast a spark's travel direction turns, so each bend travels down the stream as light. |
| FLK-64 | **Readable glow:** each spark's glow dims with local density and stream factor, so a packed stream or pile glows without blowing out to white (P5). |
| FLK-65 | **Disturbances break it locally:** a ripple or impact knocks nearby sparks' stream factor down (to about 40%), so the stream frays there and re-forms. |

## Guarantees

Checked by contract tests ([testing-strategy.md](../technical/testing-strategy.md#contract-tests)).

| ID | Rule |
|---|---|
| FLK-20 | **Momentum-neutral within each group:** flocking and stream forces sum to zero over each group, so a group's center moves only as its sparks' pulls and collisions dictate. |
| FLK-21 | **Bounded internal motion:** a spark's speed relative to its group's mean velocity is capped, so flocking alone can't push a spark past the soft impact limit. The cap loosens while streaming, since the stream moves as one. |
| FLK-22 | **Fade near surfaces:** flocking fades to zero as a spark approaches a surface, so landings are decided by the pull. |
| FLK-23 | Removed; replaced by FLK-53 (DEC-0016). |
| FLK-24 | Removed; replaced by FLK-52 (DEC-0016). |
| FLK-50 | **Honest preview:** while the finger is down, the preview path is drawn from the held sparks' weighted center, using the same gravity and rock-pull code (WLD-42), and ends where it meets a rock. The glow on held sparks and the reach ring show exactly what the swipe will move. |
| FLK-51 | **Readable danger:** anything that can hurt or lose sparks besides a direct impact (tearing part of the flock away, the tail cutting a corner) is visible as it starts and grows with something the player controls: grab size, swipe strength, turn tightness. |
| FLK-52 | **Deterministic and allocation-free** (SIM-02, SIM-05). Shimmer and any other noise use the seeded flock stream. |
| FLK-53 | **Only moving sparks are moved:** scattered, captured and outpost sparks are left to their own rules; regathering (FLK-11) is separate. |

## Alternative models (kept for comparison)

Built behind the same interfaces so they can be switched on in the tuning panel. They are not the plan unless a later decision says so.

| Model | Look | Based on |
|---|---|---|
| **Uniform gravity** | Setting `grab.reach` to the whole flock: every swipe pulls every spark at once, as in the original plan | The original plan |
| **Crowd** | Loose physical crowd; gentle boids forces, no light waves | Reynolds boids |
| **Murmuration only** | FLK-30 to FLK-36 under uniform gravity, never streaming | Starling research |
| **Lead stream** | A path-following stream led from the front with limited turning and wander (UI-001 rev 2) | Reynolds path following |

## Impacts

Every spark has light from 0 to 100.

| Impact speed into a surface | Result |
|---|---|
| Below the soft limit (about a third of top speed, about 55 px/s) | Bounce and settle. No loss. |
| Soft to hard limit (about 55 to 105 px/s) | The spark **scatters**: it leaves the stream and drifts slowly, keeping its light. |
| Above the hard limit (about two thirds of top speed, about 105 px/s) | The spark loses light in proportion to how far over the limit it was. |
| Light reaches 0 | The spark goes out and is gone, unless it was next to the Gloom, in which case the Gloom captures it and it can be freed later. |

> **Changed:** the limits were about 250 and 500 px/s at the old speeds. They keep the same proportions to top speed after the slowdown (DEC-0016).

| ID | Rule |
|---|---|
| LGT-01 | Impact speed is the velocity component along the surface normal at contact. |
| LGT-02 | Soft and hard limits scale with each species' toughness. |
| LGT-03 | Light loss above the hard limit is proportional to overspeed: `loss = (speed − hard) × lossPerOverspeed × (1 / toughness)`. The coefficient is a tuning value. |
| LGT-04 | A spark at 0 light goes out permanently unless it is within Gloom range, in which case it becomes **captured** and is stored on that Gloom rock ([gloom.md](gloom.md)). |
| LGT-05 | Braking (pulling against the direction of travel before landing), choosing how much of the flock to grab and taking wide turns are the core skills; the slow-motion preview exists to make them learnable. |
| LGT-06 | Every light loss is visible as it happens (flash, dimming, a sound in PH8). No silent damage. |
| LGT-07 | Danger is telegraphed: the preview path tints when the predicted landing speed is above the soft limit, and more strongly above the hard limit. (Tint style decided in PH2 playtests.) |

## Scattering and gathering

| ID | Rule |
|---|---|
| FLK-10 | Scattered sparks drift and glow faintly for about 60 seconds, then dim slowly. |
| FLK-11 | Scattered and left-behind sparks rejoin when any group of the flock passes within about 60 px: the pull spreads into them (FLK-42) and they become part of that group. |
| FLK-12 | Scattering costs time; only hard hits cost light. |
| FLK-13 | Rival species may collect your scattered sparks before you can ([species-and-trust.md](species-and-trust.md#rivals)). |
| FLK-14 | Left-behind sparks (FLK-45) follow the same rules as scattered ones while near: they keep their light, glow, and can be gathered back. Once out of reach they become strays (FLK-70). |

## Strays: sparks on their own

Sparks that leave the flock live their own stories (DEC-0019). The player never commands them; the sparks choose, from their species, character and light.

| ID | Rule |
|---|---|
| FLK-70 | **Strays:** a left-behind or scattered spark that drifts out of the active area around your flock becomes a **stray**. It keeps its pull and flies, bent by rock pull (WLD-40), until it lands on a rock or is drawn into orbit. |
| FLK-71 | **Their own choice:** what a stray does when it arrives is chosen by the stray, from its species, character (veteran traits) and light. Choices are seeded and deterministic (SIM-02). |
| FLK-72 | **At a populated rock:** strays orbit. Over time they may become friends with the residents, joining that settlement and raising its trust in you, or be attacked by them, depending on who lives there ([species-and-trust.md](species-and-trust.md#strays-at-settlements)). |
| FLK-73 | **At an empty rock:** strays may settle there, making a small outpost of yours ([outposts.md](outposts.md#strays-who-settle)). |
| FLK-74 | **At the Gloom:** strays may attack the Gloom, or orbit and be slowly picked off by it ([gloom.md](gloom.md#strays-and-the-gloom)). |
| FLK-75 | **Only while you play:** strays travel and choose only while the game runs (NO-06, WLD-32). |
| FLK-76 | **Found by looking:** there are no notices about strays. You learn what became of them only by going to look: their orbit, their new outpost, or the Gloom rock that holds them is there to find (DEC-0021). |

## Healing

| Source | Speed | Condition |
|---|---|---|
| Being in a lit region | Slow | Always |
| Orbiting a friendly settlement | Fast | That species trusts you enough (trust above about 30) (SOC-55) |
| Home | Fastest, grows with home | Always |
| Spending collected light | Instant | Costs light you could use to grow |
| Healer species (Menders) in the flock | Slow, nearby sparks | Must have rescued one |
| Resting at your own outpost | Fast | Always ([outposts.md](outposts.md)) |

| ID | Rule |
|---|---|
| LGT-10 | Healing sources stack additively up to a per-second cap (tuning value) so no combination is instant except spending light. |
| LGT-11 | Healing never happens while the app is closed (NO-06). |

## Collected light

Loose light motes drift in the world; the flock collects them by passing through. Collected light is a shared pool (not per spark) that you can spend to heal instantly, give to hearths, or feed beacons. See [world.md](world.md#what-sits-in-the-world).

> **Open:** whether collected light is shown anywhere during play (for example as a faint glow at the flock's center) or only in the Journal. Decide in PH2 playtests.

## Future extensions

- Veteran-specific flight quirks ([EP-015](../roadmap/backlog.md)).
- Spark lineage: sparks born at outposts inherit traits ([EP-017](../roadmap/backlog.md)).
- Pairs of bonded veterans that try to stay together ([EP-016](../roadmap/backlog.md)).
