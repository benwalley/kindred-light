/**
 * The simulation's state and the catalogue of its fields.
 *
 * Every piece of state that a system reads or writes is named here, so contracts can refer to
 * it and the pipeline can check that each field has exactly one writer (MOD-02, MOD-08).
 * `saved` fields persist between steps (and, from PH4.5, in the save), so a system may read
 * them before their owner runs this step; the others are rebuilt every step and must be
 * written by an earlier system before anyone reads them.
 *
 * Fields arrive with the step that first needs them. Sparks are a structure of typed arrays
 * sized to a capacity (simulation.md#spark-data-layout). PH1.8: the leader you fly (DEC-0036)
 * and the sparks following it (FLK-80); since DEC-0131 no spark is you, and `led` names the group
 * you fly, each with its own place in the swarm. PH1.9: the
 * group's order, Lead or Send (DEC-0043); groups, each with its own order, come with PH1.12.
 * PH1.10: the planets near the flock, and the avoidance and planet-pull accelerations
 * (DEC-0044). PH1.11: each spark's heading, turn rate and stream factor, the flock's shape, and
 * the leader's trail the stream follows (DEC-0047). PH1.11 again (DEC-0056): the leader's path
 * by distance and the plume's state for the `orbits` look, and each spark's depth. PH1.12
 * (DEC-0066 to DEC-0068): which group each spark is in, and the groups you sent elsewhere;
 * from DEC-0072 each group has a name and a colour. PH2.1 (DEC-0086): each spark's light.
 * PH2.2 (DEC-0089): sparks that went out (`GONE`) and how long a scattered spark stays loose.
 * PH2.5 (DEC-0098): the motes already gathered (the pool went with DEC-0132). PH4.3
 * (DEC-0118): each beacon's light, the beacons lit, and where you have been. PH4.4 (DEC-0122):
 * home, your first planet: whether it is settled and the sparks on it (`HELD`), with room in the
 * spark arrays for the sparks it makes.
 */

import { createRng } from './rng';
import { IdSet } from './motes/taken';
import { ExploredMap } from './sight/explored';
import { createRockList, type RockList } from './rocks';
import { SpatialGrid } from './spatial-grid';

export interface SimState {
  /** Steps since the world began. Written by the pipeline at the end of each step. */
  tick: number;
  /** Sparks in use: the first `sparkCount` entries of every spark array. */
  sparkCount: number;
  /** The world's seed: every random stream derives from it (SIM-06). */
  seed: number;
  /**
   * The group you fly in Lead, or flew last, or -1 with none (Groups; DEC-0131): its kind is
   * `lead` while you fly it, and the plume, trail and path are its. No spark is you: its leader is
   * an ordinary spark of it.
   */
  led: number;
  /** Spark position, px. */
  posX: Float32Array;
  posY: Float32Array;
  /** Spark velocity, px/s. */
  velX: Float32Array;
  velY: Float32Array;
  /**
   * Each spark's place in the swarm round its leader (FLK-80): an angle, rad, and a share of
   * the swarm's radius, 0 to 1. Set when the spark is made, from the seeded `spawn` stream.
   */
  placeAngle: Float32Array;
  placeShare: Float32Array;
  /** Each spark's own number from -1 to 1, setting its shimmer's pace (and later its lane). */
  lateral: Float32Array;
  /** Turning away from planets ahead this step, px/s² (Avoidance; rebuilt every step). */
  avoidX: Float32Array;
  avoidY: Float32Array;
  /** Steering acceleration for this step, px/s² (Steering; rebuilt every step). */
  steerX: Float32Array;
  steerY: Float32Array;
  /** Planet pull this step, px/s² (Forces; rebuilt every step). */
  forceX: Float32Array;
  forceY: Float32Array;
  /** Flocking acceleration for this step, px/s² (Flocking; rebuilt every step). */
  flockX: Float32Array;
  flockY: Float32Array;
  /** Each spark's heading, rad, and how fast it turns, rad/s (Flocking: FLK-31, FLK-32). */
  heading: Float32Array;
  turnRate: Float32Array;
  /** Each spark's stream factor, 0 (murmuration) to 1 (stream) (Flocking: FLK-60). */
  streamFactor: Float32Array;
  /** Each spark's smoothed velocity, px/s, and how fast its direction turns, rad/s (FLK-60). */
  smoothVelX: Float32Array;
  smoothVelY: Float32Array;
  bendRate: Float32Array;
  /** Neighbours packed close round each spark this step (Flocking; rebuilt every step: FLK-64). */
  density: Float32Array;
  /** The followers' shape, blending between mill, swarm and flowing (Flocking: FLK-34). */
  shape: FlockShape;
  /** Where the leader has been, newest last, one point per step (Steering: FLK-62). */
  trail: Trail;
  /** Where the leader has been by distance, one point every `orbit.pathStep` px (Steering: DEC-0056). */
  path: Path;
  /** How far the plume has formed, how fast it goes and its clock (Steering: DEC-0056). */
  plume: Plume;
  /** Each spark's depth, -1 far to 1 near, drawn as size and brightness (Steering; rebuilt every step: DEC-0048, DEC-0056). */
  depth: Float32Array;
  /** Which sparks are near which, this step (Spatial hash; rebuilt every step). */
  grid: SpatialGrid;
  /**
   * The planets near each patch of sparks this step (Field; rebuilt every step, never saved;
   * DEC-0077): a spark looks only at the list `rockSlot` names, which holds every planet within
   * reach of it, so a spark's checks never grow with how far its group has spread.
   */
  rocks: RockList[];
  /** Which list in `rocks` each spark looks at this step (Field; rebuilt every step: DEC-0077). */
  rockSlot: Uint32Array;
  /** This step's pushes, as Input apply read them (rebuilt every step). */
  thrust: Thrust;
  /**
   * Seconds left in which a planet's orbit lets the leader go after a push (Steering; CTL-20,
   * DEC-0080). 0 outside Lead.
   */
  orbitFree: number;
  /** A finger is held still in Lead: the leader brakes (Input apply; CTL-21, DEC-0082). */
  braking: boolean;
  /**
   * Which group each spark is in, a slot of `groups` (Groups, PH1.12; no slot is yours, DEC-0131);
   * `LONE` for a spark left behind, waiting where it stopped (FLK-14, DEC-0078, DEC-0090);
   * `GONE` for a spark that went out (LGT-04, DEC-0089).
   */
  group: Uint8Array;
  /**
   * Seconds a spark knocked loose by a hit drifts on its momentum, unsteered, before flying back
   * to its group (Groups; FLK-12, DEC-0089, DEC-0090): 0 for every spark that wasn't just hit.
   */
  loose: Float32Array;
  /** The groups, each with its own leader spark and order (Groups, PH1.12, DEC-0131). */
  groups: Groups;
  /**
   * Each spark's light, 0 up to the limit, `lightLimit` (Light, PH2.1, DEC-0132): its health,
   * drawn as its size and brightness against the limit (UI-011). Every spark starts full.
   */
  light: Float32Array;
  /**
   * The loose light motes already gathered, by ID (Motes, PH2.5, DEC-0098): motes come from the
   * seed, so only which are gone is kept, as the world's deltas will be (GEN-04).
   */
  motesTaken: IdSet;
  /**
   * Light poured into beacons not yet lit, by beacon ID (Beacons, PH4.3, WLD-12): a half-fed
   * beacon keeps its light for good. Beacons come from the seed; only their light is kept.
   */
  beaconFill: Map<number, number>;
  /** The beacons lit for good, by ID (Beacons, PH4.3, WLD-10, WLD-11). */
  beaconsLit: IdSet;
  /** Where you have been, for good (Sight, PH4.3, WLD-15, WLD-17). */
  explored: ExploredMap;
  /**
   * Home, your first planet (Home, PH4.4, WLD-20, OUT-02, DEC-0119, DEC-0122): empty, settling or
   * settled, the sparks on it and flying down to it (`HELD`), and the sparks it is making.
   */
  home: Home;
  /**
   * The other planets you hold or are settling, by planet ID (Home, PH5.4, OUT-01, OUT-02,
   * DEC-0152): each as home is, with where it is and how big. Only planets you have put sparks on
   * or taken are kept, so it grows with what you hold, never with the world.
   */
  holds: Map<number, Hold>;
  /**
   * Glowing rocks and crystals (Crystals, PH4.7, PRG-09, DEC-0127): the rocks mined, the groups
   * of rocks being mined and their miners (`HELD`), the crystals in your stores, those set into
   * planets, and what they give (`boosts`).
   */
  crystals: Crystals;
  /**
   * The Gloom (Gloom, PH5.2, GLM-30): which planets it holds comes from the seed (gloom/sites.ts);
   * only those whose shades have changed are kept here, each brought up to date from play time.
   */
  gloom: Gloom;
}

/**
 * The kinds of crystal (DEC-0127), by number (saved). Swarm crystals help the whole swarm wherever
 * they are set; planet crystals only the planet they are set in. Defence waits for PH5.
 */
export const CrystalKind = {
  speed: 0,
  tough: 1,
  sight: 2,
  light: 3,
  holds: 4,
  buds: 5,
} as const;
export type CrystalKindId = (typeof CrystalKind)[keyof typeof CrystalKind];
/** How many kinds a rock can hold. */
export const CRYSTAL_KINDS = 6;
/** Whether kind `k` helps the whole swarm (Speed, Toughness, Sight, Light). */
export function swarmKind(k: number): boolean {
  return k >= 0 && k < 4;
}

/** A crystal: its kind and the ring it was found in (farther is richer). */
export interface Crystal {
  kind: number;
  ring: number;
}

/** A crystal set into a planet (`planet`, a rock ID), for good (DEC-0127). */
export interface SetCrystal extends Crystal {
  planet: number;
}

/**
 * A spark mining (PH4.7): its group, to rejoin when the rocks are mined out; its rock (an index
 * in its group of rocks); and its flight there, from (`x`, `y`) at tick `from` to tick `to`.
 */
export interface Miner {
  spark: number;
  group: number;
  rock: number;
  x: number;
  y: number;
  from: number;
  to: number;
}

/**
 * A group of glowing rocks being mined (PH4.7): its ID (`siteId`), the groups on their way, each
 * rock's progress (0 to 1; done rocks are in `mined`), and the sparks on it.
 */
export interface MiningJob {
  site: number;
  /** Groups sent to mine it that haven't arrived, and the tick each was sent. */
  wait: { group: number; since: number }[];
  progress: number[];
  miners: Miner[];
}

/**
 * What the crystals set give (DEC-0127), worked out again only when one is set: shares added to
 * the swarm's values (0.05 is 5%), and to home's: more sparks it holds, and a share faster budding.
 */
export interface Boosts {
  speed: number;
  tough: number;
  sight: number;
  light: number;
  holds: number;
  buds: number;
}

export interface Crystals {
  /** The glowing rocks mined, by rock ID: used up for good. */
  mined: IdSet;
  /** Groups of rocks being mined: a handful at most. */
  jobs: MiningJob[];
  /** The crystals in your stores, oldest first. */
  stores: Crystal[];
  /** The crystals set into planets, for good. */
  set: SetCrystal[];
  /** What the crystals set give. */
  boosts: Boosts;
  /** How many set crystals `boosts` was worked out from; -1 to work it out again (on load). */
  boostsOf: number;
}

export function noBoosts(): Boosts {
  return { speed: 0, tough: 0, sight: 0, light: 0, holds: 0, buds: 0 };
}

export function createCrystals(): Crystals {
  return { mined: new IdSet(), jobs: [], stores: [], set: [], boosts: noBoosts(), boostsOf: -1 };
}

/**
 * A Gloom planet whose shades have changed (PH5.2, GLM-30): it held `shades` at tick `since`, and
 * makes one more every `gloom.refill` seconds of play after, up to its limit (gloom/shades.ts).
 */
export interface GloomPlanet {
  shades: number;
  since: number;
  /** Freed (PH5.4, GLM-33): its last shade is gone; it never fills again. */
  freed?: true;
  /** Its Held, once it is freed (GLM-41): the choice made about them. */
  choice?: HeldChoiceId;
  /** How bright its Held are, 0 to 1, at tick `litAt`; they brighten from there (GLM-41, GLM-42). */
  lit?: number;
  litAt?: number;
  /**
   * Taken by the Gloom (PH5.5, GLM-31, GLM-37): a planet the seed didn't give it (yours, home
   * too, or an empty one) is the Gloom's while this is set and it isn't freed, holding shades by
   * its size and ring (sites.ts `takenSite`). Never dropped while it is the Gloom's.
   */
  taken?: true;
}

/** What became of a freed planet's Held (PH5.4, GLM-41, DEC-0135). */
export const HeldChoice = {
  /** Not chosen yet: the card asks. */
  choose: 0,
  /** Left free and dim, brightening slowly. */
  left: 1,
  /** Given light. */
  given: 2,
  /** Taken: they went out, the planet is yours, a third joined you. */
  taken: 3,
} as const;
export type HeldChoiceId = (typeof HeldChoice)[keyof typeof HeldChoice];

export interface Gloom {
  /**
   * By planet ID. A Gloom planet not here holds its full limit: so a world played for months
   * keeps only the planets it has fought over, never one per planet seen (DEC-0079).
   */
  planets: Map<number, GloomPlanet>;
  /**
   * The tick the Gloom system last ran, or -1 (PH5.4): a system before it reads whether the Gloom
   * is on (Home won't settle a Gloom planet while it is, MOD-07).
   */
  ranAt: number;
  /** Shades out of their planets, each in a swarm (PH5.3, GLM-35): a pool of fixed size. */
  readonly shades: Shades;
  /** The swarms out (PH5.3, GLM-35): a few slots, `gloom.swarmCap` in use at most. */
  readonly swarms: Swarms;
  /** How long each group has stayed in one place (PH5.3, GLM-35): staying draws swarms. */
  readonly stay: Stay;
  /**
   * This step's duels (PH5.3, LGT-33): each a spark and a shade draining each other, for the
   * renderer's beams. Worked out again every step from the shades and sparks, so never saved.
   */
  readonly duels: Duels;
}

/**
 * Room for shades out of their planets at once (PH5.3): a capacity, not a feel number.
 * `gloom.swarmCap` × `gloom.swarmMax` stays within it, so a step's cost has a ceiling (DEC-0079).
 */
export const SHADE_ROOM = 256;
/** Room for swarms out at once (PH5.3): a capacity; `gloom.swarmCap` stays within it. */
export const SWARM_ROOM = 8;

/** What a swarm slot holds (PH5.3, GLM-35). */
export const SwarmKind = {
  /** An empty slot. */
  free: 0,
  /** Hunting a group of yours (`group`). */
  hunt: 1,
  /** Gave up: going back to its planet, where its shades rejoin the ring. */
  home: 2,
  /**
   * Its planet's defenders (PH5.4, GLM-44): its shades out to meet group `group`, attacking the
   * planet, in a short line on the attackers' side (`dx`, `dy`).
   */
  defend: 3,
  /**
   * A raid (PH5.5, GLM-31, GLM-37): going for planet `to`, yours or nobody's, slowly at first and
   * faster once in its light; at it, its shades fight whatever sparks defend it, and with none
   * left for `gloom.takeTime` the planet is the Gloom's.
   */
  raid: 4,
} as const;
export type SwarmKindId = (typeof SwarmKind)[keyof typeof SwarmKind];

/**
 * Shades out of their planets (PH5.3, LGT-33, GLM-35), `SHADE_ROOM` slots. A shade holds light as
 * a spark does (its planet's shades' strength), and goes out at none.
 */
export interface Shades {
  /** Per slot: the swarm it is in, or -1 for a free slot. */
  readonly swarm: Int8Array;
  /** Per slot: where it is, world px, and how fast it goes, px/s. */
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly vx: Float32Array;
  readonly vy: Float32Array;
  /** Per slot: its light now and when full. */
  readonly light: Float32Array;
  readonly full: Float32Array;
  /** Per slot: the spark it is locked onto and draining (LGT-33), or -1. */
  readonly foe: Int32Array;
  /**
   * Per slot: the spark it is heading for, not yet locked, or -1: each picks its own as it nears
   * its group, the one fewest others have picked first (UI-024).
   */
  readonly aim: Int32Array;
}

/** The swarms out (PH5.3, GLM-35), `SWARM_ROOM` slots. */
export interface Swarms {
  /** Per slot: a `SwarmKind`. */
  readonly kind: Uint8Array;
  /** Per slot: the Gloom planet it came from (a rock ID), and where it is: it goes back there. */
  readonly from: Uint32Array;
  readonly fromX: Float32Array;
  readonly fromY: Float32Array;
  readonly fromR: Float32Array;
  /** Per slot: the most shades its planet holds, so those that come back fill it no further. */
  readonly limit: Uint16Array;
  /** Per slot: the group slot it hunts, or -1. */
  readonly group: Int8Array;
  /** Per slot: seconds since any of its shades last fought. */
  readonly calm: Float32Array;
  /** Per slot, defenders (PH5.4): the way from the planet to the attackers, a unit vector. */
  readonly dx: Float32Array;
  readonly dy: Float32Array;
  /** Per slot, raids (PH5.5): the planet it goes for (a rock ID), where it is and how big. */
  readonly to: Uint32Array;
  readonly toX: Float32Array;
  readonly toY: Float32Array;
  readonly toR: Float32Array;
  /** Per slot, raids: the tick its shades entered the light of a planet of yours, or -1. */
  readonly warnedAt: Int32Array;
  /** Per slot, raids: 1 while any of its shades is within `gloom.alert` of its planet's surface. */
  readonly near: Uint8Array;
  /** Per slot, raids: seconds its planet has had no defender, while it is there. */
  readonly took: Float32Array;
}

/** Per group slot (PH5.3, GLM-35): where it settled, and seconds it has stayed near there. */
export interface Stay {
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly seconds: Float32Array;
}

/** This step's duels (PH5.3, LGT-33): spark `spark[k]` and shade slot `shade[k]` drain each other. */
export interface Duels {
  count: number;
  readonly spark: Int32Array;
  readonly shade: Int16Array;
}

export function createGloom(): Gloom {
  return {
    planets: new Map(),
    ranAt: -1,
    shades: {
      swarm: new Int8Array(SHADE_ROOM).fill(-1),
      x: new Float32Array(SHADE_ROOM),
      y: new Float32Array(SHADE_ROOM),
      vx: new Float32Array(SHADE_ROOM),
      vy: new Float32Array(SHADE_ROOM),
      light: new Float32Array(SHADE_ROOM),
      full: new Float32Array(SHADE_ROOM),
      foe: new Int32Array(SHADE_ROOM).fill(-1),
      aim: new Int32Array(SHADE_ROOM).fill(-1),
    },
    swarms: {
      kind: new Uint8Array(SWARM_ROOM),
      from: new Uint32Array(SWARM_ROOM),
      fromX: new Float32Array(SWARM_ROOM),
      fromY: new Float32Array(SWARM_ROOM),
      fromR: new Float32Array(SWARM_ROOM),
      limit: new Uint16Array(SWARM_ROOM),
      group: new Int8Array(SWARM_ROOM).fill(-1),
      calm: new Float32Array(SWARM_ROOM),
      dx: new Float32Array(SWARM_ROOM),
      dy: new Float32Array(SWARM_ROOM),
      to: new Uint32Array(SWARM_ROOM),
      toX: new Float32Array(SWARM_ROOM),
      toY: new Float32Array(SWARM_ROOM),
      toR: new Float32Array(SWARM_ROOM),
      warnedAt: new Int32Array(SWARM_ROOM).fill(-1),
      near: new Uint8Array(SWARM_ROOM),
      took: new Float32Array(SWARM_ROOM),
    },
    stay: {
      x: new Float32Array(MAX_GROUPS),
      y: new Float32Array(MAX_GROUPS),
      seconds: new Float32Array(MAX_GROUPS),
    },
    // A shade's lock, and a spare spark's on a shade: at most one each.
    duels: {
      count: 0,
      spark: new Int32Array(SHADE_ROOM * 2),
      shade: new Int16Array(SHADE_ROOM * 2),
    },
  };
}

/** Where home is in its life (DEC-0119). */
export const HomePhase = {
  /** An empty planet: nothing on it yet. */
  empty: 0,
  /** Enough sparks are on it: the gold settling ring is closing. */
  settling: 1,
  /** Settled: it lights round it, heals in its light and makes sparks (WLD-20, OUT-02). */
  home: 2,
} as const;
export type HomePhaseId = (typeof HomePhase)[keyof typeof HomePhase];

/**
 * Home's state (PH4.4, DEC-0122). The planet itself is the start planet (`field.startPlanet*`),
 * from tuning like every planet; only what changes is kept. Every list is bounded by
 * `home.holds` (OUT-15), so nothing here grows with play time (DEC-0079).
 */
export interface Home {
  phase: HomePhaseId;
  /** The gold settling ring, 0 to 1 (`settling`). */
  progress: number;
  /** The tick it was settled, or -1. */
  settledAt: number;
  /** Seconds until it next buds a spark (`home`). */
  next: number;
  /** The sparks on its ring, oldest first, each `HELD`. */
  readonly ring: number[];
  /** Sparks flying down to it, each `HELD`: the spark, where it set off and its ticks. */
  readonly landing: Landing[];
  /** Sparks budding on its surface, each `HELD`: the spark and the tick it pops into the ring. */
  readonly buds: Bud[];
  /**
   * Its sparks out guarding it from a raid (PH5.5, GLM-37, GLM-44): taken off its ring to meet
   * the shades, in play in a group, and put back on when the raid is over. At most its limit.
   */
  readonly guards: number[];
}

/**
 * Another planet you hold or are settling (PH5.4, DEC-0152): as home, with the planet's place and
 * size (from the seed, kept so it needs no looking up). It holds sparks by its size: `home.holds`
 * for a planet as big as the start planet (`holdsOf`).
 */
export interface Hold extends Home {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly r: number;
}

export function createHold(id: number, x: number, y: number, r: number): Hold {
  return { ...createHome(), id, x, y, r };
}

export interface Landing {
  spark: number;
  x: number;
  y: number;
  from: number;
  to: number;
}

export interface Bud {
  spark: number;
  /** Where on the surface it swells, 0 to 1 of a turn (from the seed). */
  at: number;
  from: number;
  to: number;
}

export function createHome(): Home {
  return {
    phase: HomePhase.empty,
    progress: 0,
    settledAt: -1,
    next: 0,
    ring: [],
    landing: [],
    buds: [],
    guards: [],
  };
}

/**
 * The light every spark of a new world starts with, and the limit before any Light crystal
 * (OQ-25, DEC-0085, DEC-0132). The live limit is `lightLimit` of the boosted tuning.
 */
export const LIGHT_START = 100;

/**
 * The most light a spark can hold now (DEC-0132): `light.limit`, raised by Light crystals in the
 * boosted tuning (`BoostedTuning`), the same for every spark. Never below 1.
 */
export function lightLimit(tuning: { readonly light: { readonly limit: number } }): number {
  const limit = tuning.light.limit;
  return limit >= 1 ? limit : 1;
}

/** Room for groups (PH1.12, DEC-0068): a capacity, not a feel number. */
export const MAX_GROUPS = 32;

/**
 * The `group` of a spark in no group: left too far behind, it slows to a stop and waits there
 * until a group comes by (FLK-11, FLK-14, DEC-0078). Never a slot: code that counts per group
 * skips it.
 */
export const LONE = 255;

/**
 * The `group` of a spark that went out (LGT-04, DEC-0089): it is gone from play. Every system
 * skips it; its slot stays so no other spark's index changes. Never a slot.
 */
export const GONE = 254;

/**
 * The `group` of a spark on a planet, or flying down to one, or not yet made (PH4.4, DEC-0122):
 * out of play like `GONE` (every system skips it), but kept: the planet's sparks (OUT-02), taken
 * off with its planet card (CTL-23). The spark arrays' spare room is `HELD` too, so a spark home
 * makes is one more of the sparks in use. Never a slot.
 */
export const HELD = 253;

/** Whether `group` value `g` is out of play: gone (`GONE`) or on a planet (`HELD`). */
export function outOfPlay(g: number): boolean {
  return g === GONE || g === HELD;
}

/** Whether `group` value `g` names a group slot, not `LONE`, `GONE` or `HELD`. */
export function inGroup(g: number): boolean {
  return g < MAX_GROUPS;
}

/** What a group slot holds (DEC-0068). No slot is special (DEC-0131). */
export const GroupKind = {
  /** An empty slot. */
  free: 0,
  /** Stopped where it is, milling. */
  hold: 1,
  /** Sent to a point at the safe speed; it mills there (CTL-15, FLK-81). */
  goto: 2,
  /**
   * Joining another group: it goes to group `into`'s leader and becomes part of it there. A
   * group called to another joins it; Merge sends the others to one (DEC-0072, DEC-0131).
   */
  join: 3,
  /**
   * Flown by you in Lead (`led`): your swipes kick its leader (DEC-0131). Was `yours`, slot 0
   * only, with the same number.
   */
  lead: 4,
} as const;
export type GroupKindId = (typeof GroupKind)[keyof typeof GroupKind];

/**
 * The groups (PH1.12, DEC-0068), one slot each, `MAX_GROUPS` slots. Each is led by one of its
 * own sparks (DEC-0036, DEC-0131: at a split, the one nearest where it goes; when a leader goes
 * out, the member nearest it) and goes where its order says: flown in Lead, or at the safe
 * speed in Send; its sparks circle that leader. Each group has a name and a colour (DEC-0072):
 * the first is Vega in gold (colour 0); new ones are named after stars and take the first
 * colour not in use.
 */
export interface Groups {
  /** Per slot: a `GroupKind`. */
  readonly kind: Uint8Array;
  /** Per slot: its leader spark. */
  readonly leader: Int32Array;
  /** Per slot: where it was sent, or for `join` where the group it joins is, world px. */
  readonly x: Float32Array;
  readonly y: Float32Array;
  /** Per slot: its sparks, its leader included, as counted at the start of this step. */
  readonly size: Int32Array;
  /** Per slot: 1 once a `goto` group reached its point (it mills there). */
  readonly arrived: Uint8Array;
  /** Per slot: the group a `join` group is joining, else -1 (DEC-0072). */
  readonly into: Int8Array;
  /** Per slot: its name, shown only in its info and the send toast (DEC-0072). */
  readonly name: string[];
  /** Per slot: its colour, an index into the groups' palette (render/group-colours.ts); 0 is gold. */
  readonly colour: Uint8Array;
  /** How many groups were named "Group n" once the star names ran out: the next is n + 1. */
  numbered: number;
}

/** The first group's name (DEC-0131): the first star name (groups/names.ts `STAR_NAMES`). */
export const FIRST_GROUP_NAME = 'Vega';

/**
 * The leader spark of the group you fly or flew last (`led`), or -1 with none (DEC-0131). An
 * ordinary spark: it can go out, and then the member nearest it leads.
 */
export function ledLeader(
  state: Readonly<Pick<SimState, 'led' | 'groups' | 'sparkCount'>>,
): number {
  const g = state.led;
  if (!(g >= 0 && g < MAX_GROUPS) || state.groups.kind[g] === GroupKind.free) return -1;
  const i = state.groups.leader[g] ?? -1;
  return i >= 0 && i < state.sparkCount ? i : -1;
}

/**
 * Group `g`'s order as Steering reads it (DEC-0131), written into `out`: `lead` while you fly
 * it, `hold`, or `goto` its point (a joining group's point is the group it joins).
 */
export function orderOf(state: Readonly<Pick<SimState, 'groups'>>, g: number, out: Order): Order {
  const kind = g >= 0 && g < MAX_GROUPS ? state.groups.kind[g] : GroupKind.free;
  out.kind =
    kind === GroupKind.lead
      ? 'lead'
      : kind === GroupKind.goto || kind === GroupKind.join
        ? 'goto'
        : 'hold';
  out.x = state.groups.x[g] ?? 0;
  out.y = state.groups.y[g] ?? 0;
  return out;
}

/** Whether you are flying a group in Lead now: `led`'s kind is `lead` (DEC-0131). */
export function flying(state: Readonly<Pick<SimState, 'led' | 'groups'>>): boolean {
  const g = state.led;
  return g >= 0 && g < MAX_GROUPS && state.groups.kind[g] === GroupKind.lead;
}

export function createGroups(): Groups {
  const groups: Groups = {
    kind: new Uint8Array(MAX_GROUPS),
    leader: new Int32Array(MAX_GROUPS).fill(-1),
    x: new Float32Array(MAX_GROUPS),
    y: new Float32Array(MAX_GROUPS),
    size: new Int32Array(MAX_GROUPS),
    arrived: new Uint8Array(MAX_GROUPS),
    into: new Int8Array(MAX_GROUPS).fill(-1),
    name: Array.from({ length: MAX_GROUPS }, () => ''),
    colour: new Uint8Array(MAX_GROUPS),
    numbered: 1,
  };
  groups.kind[0] = GroupKind.lead;
  groups.name[0] = FIRST_GROUP_NAME;
  groups.leader[0] = 0;
  return groups;
}

/**
 * What a group is doing (CTL-13, CTL-15, FLK-81, DEC-0043):
 * - `lead`: flying by your pushes, coasting between them (CTL-14);
 * - `hold`: you switched to Send: it brakes to a stop where it is and mills there;
 * - `goto`: sent to world point `x`, `y`: it goes there at the safe speed and mills there.
 */
export interface Order {
  kind: OrderKind;
  /** Where it was sent, world px (`goto` only). */
  x: number;
  y: number;
}

export type OrderKind = 'lead' | 'hold' | 'goto';

/** The pushes given this step (CTL-14). Pushes in the same step add up. */
export interface Thrust {
  /** Sum of each push's strength (0 to 1) along its direction; 0 when there was none. */
  x: number;
  y: number;
}

/** How much the followers mill, flow and swarm, each 0 to 1, summing to 1 (FLK-34). */
export interface FlockShape {
  mill: number;
  flow: number;
  swarm: number;
}

/** The leader's last positions, a ring of one point per step (FLK-62, DEC-0047). */
export interface Trail {
  readonly x: Float32Array;
  readonly y: Float32Array;
  /** Index of the newest point. */
  head: number;
}

/** Steps of trail kept: 4.3 s at 120 Hz, enough for a stream of about 300 sparks. */
export const TRAIL_LENGTH = 512;

/**
 * The leader's path by distance (DEC-0056): a ring of points `orbit.pathStep` px apart, newest
 * at `head`, so the plume keeps its length whatever the speed and bends along the path.
 */
export interface Path {
  readonly x: Float32Array;
  readonly y: Float32Array;
  /** Index of the newest point. */
  head: number;
}

/** Points of path kept: 3,200 px at 2 px apart, longer than any plume. */
export const PATH_LENGTH = 1600;

/**
 * The plume's state (DEC-0054, DEC-0056), eased so the flock is heavy: how far it has formed
 * (0 a round cloud round the leader at rest, 1 a plume behind it), the leader's speed eased,
 * px/s, the leader's last heading while moving, and the clock its orbits and patterns run on
 * (seconds × `orbit.pace`).
 */
export interface Plume {
  /** The group the plume, trail and path are of: `led` when they were last moved (DEC-0131). */
  of: number;
  form: number;
  speed: number;
  headX: number;
  headY: number;
  clock: number;
}

export interface FieldInfo {
  /** Persists from step to step (and in the save), rather than being rebuilt every step. */
  readonly saved: boolean;
  readonly note: string;
}

export const STATE_FIELDS = {
  tick: { saved: true, note: 'Steps since the world began' },
  sparkCount: { saved: true, note: 'Sparks in use' },
  seed: { saved: true, note: 'World seed (SIM-06)' },
  led: { saved: true, note: 'The group you fly in Lead, or flew last; -1 none (DEC-0131)' },
  posX: { saved: true, note: 'Spark position x' },
  posY: { saved: true, note: 'Spark position y' },
  velX: { saved: true, note: 'Spark velocity x' },
  velY: { saved: true, note: 'Spark velocity y' },
  placeAngle: { saved: true, note: "Angle of the spark's place in the swarm (FLK-80)" },
  placeShare: { saved: true, note: "Share of the swarm's radius at the spark's place (FLK-80)" },
  lateral: { saved: true, note: "The spark's own number, -1 to 1 (shimmer pace)" },
  avoidX: { saved: false, note: 'Avoidance acceleration x this step (FLK-82)' },
  avoidY: { saved: false, note: 'Avoidance acceleration y this step (FLK-82)' },
  steerX: { saved: false, note: 'Steering acceleration x this step' },
  steerY: { saved: false, note: 'Steering acceleration y this step' },
  forceX: { saved: false, note: 'Planet pull x this step (WLD-40)' },
  forceY: { saved: false, note: 'Planet pull y this step (WLD-40)' },
  flockX: { saved: false, note: 'Flocking acceleration x this step' },
  flockY: { saved: false, note: 'Flocking acceleration y this step' },
  heading: { saved: true, note: "Each spark's heading (FLK-31)" },
  turnRate: { saved: true, note: "Each spark's turn rate (FLK-31)" },
  streamFactor: { saved: true, note: "Each spark's stream factor (FLK-60)" },
  smoothVelX: { saved: true, note: "Each spark's smoothed velocity x (FLK-60)" },
  smoothVelY: { saved: true, note: "Each spark's smoothed velocity y (FLK-60)" },
  bendRate: { saved: true, note: "How fast each spark's direction turns (FLK-60, FLK-63)" },
  density: { saved: false, note: 'Neighbours packed close round each spark this step (FLK-64)' },
  shape: { saved: true, note: "The followers' shape: mill, flow, swarm (FLK-34)" },
  trail: { saved: true, note: "The leader's last positions (FLK-62)" },
  path: { saved: true, note: "The leader's path by distance (DEC-0056)" },
  plume: { saved: true, note: "The plume's form, speed, heading and clock (DEC-0056)" },
  depth: {
    saved: false,
    note: "Each spark's depth this step, drawn as size and brightness (DEC-0056)",
  },
  grid: { saved: false, note: 'Which sparks are near which this step' },
  rocks: { saved: false, note: 'The planets near each patch of sparks this step (from the seed)' },
  rockSlot: { saved: false, note: 'Which planet list each spark checks this step' },
  thrust: { saved: false, note: "This step's pushes (CTL-14)" },
  orbitFree: { saved: true, note: 'Seconds an orbit still lets the leader go (DEC-0080)' },
  braking: { saved: true, note: 'A finger held still in Lead brakes the leader (DEC-0082)' },
  group: {
    saved: true,
    note: 'Which group each spark is in, LONE none, GONE out, HELD on a planet (DEC-0068, DEC-0078, DEC-0089)',
  },
  groups: {
    saved: true,
    note: 'The groups, each with a leader, order, name and colour (PH1.12, DEC-0072)',
  },
  loose: {
    saved: true,
    note: 'Seconds a knocked-loose spark drifts before flying back (DEC-0090)',
  },
  light: { saved: true, note: "Each spark's light, 0 to 100 (PH2.1, DEC-0086)" },
  motesTaken: { saved: true, note: 'The loose light motes already gathered (PH2.5, DEC-0098)' },
  beaconFill: { saved: true, note: 'Light poured into each unlit beacon (PH4.3, WLD-12)' },
  beaconsLit: { saved: true, note: 'The beacons lit for good (PH4.3, WLD-10)' },
  explored: { saved: true, note: 'Where you have been, a coarse grid in chunks (PH4.3, WLD-17)' },
  home: {
    saved: true,
    note: 'Home: settled or not, the sparks on it and those it is making (PH4.4, DEC-0122)',
  },
  holds: {
    saved: true,
    note: 'The other planets you hold or are settling, each as home (PH5.4, DEC-0152)',
  },
  crystals: {
    saved: true,
    note: 'Glowing rocks mined and being mined, your stores, crystals set and what they give (PH4.7, DEC-0127)',
  },
  gloom: {
    saved: true,
    note: 'The Gloom planets whose shades have changed, and when (PH5.2, GLM-30); the swarms out and their shades (PH5.3, GLM-35)',
  },
} as const satisfies Record<string, FieldInfo>;

export type StateField = keyof typeof STATE_FIELDS;

/**
 * Fields no system writes. The pipeline advances `tick`. The rest are set when the state is
 * made or loaded and nothing changes them yet. Home adds sparks (PH4.4) and owns `sparkCount`;
 * each spark's place is made with the state for its spare room too, so it needs no writer.
 * Groups writes `led` (DEC-0131).
 */
export const PIPELINE_WRITES: readonly StateField[] = [
  'tick',
  'seed',
  'placeAngle',
  'placeShare',
  'lateral',
];

/** Seed of a new world until worlds are generated from one (PH4.2). */
export const DEFAULT_SEED = 1;

export interface StateOptions {
  /** Sparks to start with, the leader included. Defaults to the leader alone. */
  readonly sparks?: number;
  /**
   * Room in the spark arrays. Defaults to `sparks`. The room past `sparks` is `HELD`, at full
   * light, each with its place in the swarm, for the sparks home makes (PH4.4, DEC-0122).
   */
  readonly capacity?: number;
  /** The world's seed (SIM-06). */
  readonly seed?: number;
  /** Followers start at random in a disc this wide round `startX`, px. */
  readonly startRadius?: number;
  /** Centre of the followers' starting disc, px from the leader along x. */
  readonly startX?: number;
}

/**
 * A new world: one group, Vega, flown in Lead and led by spark 0, at the origin, at rest. The other sparks start at rest, scattered
 * over a disc (UI-003: 60 px wide, 30 px behind), each with its place in the swarm, all from
 * the seeded `spawn` stream (SIM-06).
 */
export function createState(options: StateOptions = {}): SimState {
  const sparks = options.sparks ?? 1;
  const capacity = Math.max(sparks, options.capacity ?? sparks);
  const seed = options.seed ?? DEFAULT_SEED;
  const state: SimState = {
    tick: 0,
    seed,
    sparkCount: sparks,
    led: 0,
    posX: new Float32Array(capacity),
    posY: new Float32Array(capacity),
    velX: new Float32Array(capacity),
    velY: new Float32Array(capacity),
    placeAngle: new Float32Array(capacity),
    placeShare: new Float32Array(capacity),
    lateral: new Float32Array(capacity),
    avoidX: new Float32Array(capacity),
    avoidY: new Float32Array(capacity),
    steerX: new Float32Array(capacity),
    steerY: new Float32Array(capacity),
    forceX: new Float32Array(capacity),
    forceY: new Float32Array(capacity),
    flockX: new Float32Array(capacity),
    flockY: new Float32Array(capacity),
    heading: new Float32Array(capacity),
    turnRate: new Float32Array(capacity),
    streamFactor: new Float32Array(capacity),
    smoothVelX: new Float32Array(capacity),
    smoothVelY: new Float32Array(capacity),
    bendRate: new Float32Array(capacity),
    density: new Float32Array(capacity),
    shape: { mill: 0, flow: 0, swarm: 1 },
    trail: { x: new Float32Array(TRAIL_LENGTH), y: new Float32Array(TRAIL_LENGTH), head: 0 },
    path: { x: new Float32Array(PATH_LENGTH), y: new Float32Array(PATH_LENGTH), head: 0 },
    plume: { of: 0, form: 0, speed: 0, headX: 1, headY: 0, clock: 0 },
    depth: new Float32Array(capacity),
    grid: new SpatialGrid(capacity),
    rocks: [createRockList()],
    rockSlot: new Uint32Array(capacity),
    thrust: { x: 0, y: 0 },
    orbitFree: 0,
    braking: false,
    group: new Uint8Array(capacity),
    groups: createGroups(),
    loose: new Float32Array(capacity),
    light: new Float32Array(capacity).fill(LIGHT_START),
    motesTaken: new IdSet(),
    beaconFill: new Map(),
    beaconsLit: new IdSet(),
    explored: new ExploredMap(),
    home: createHome(),
    holds: new Map(),
    crystals: createCrystals(),
    gloom: createGloom(),
  };
  const rng = createRng(seed, 'spawn');
  const radius = options.startRadius ?? 0;
  const startX = options.startX ?? 0;
  for (let i = 1; i < sparks; i++) {
    const angle = rng.next() * TAU;
    const r = Math.sqrt(rng.next()) * radius;
    state.posX[i] = startX + Math.cos(angle) * r;
    state.posY[i] = Math.sin(angle) * r;
    state.placeAngle[i] = rng.next() * TAU;
    // UI-003: share = random^0.7, so places crowd a little towards the edge.
    state.placeShare[i] = rng.next() ** PLACE_SHARE_POWER;
    state.lateral[i] = rng.next() * 2 - 1;
  }
  // The spare room (PH4.4): out of play until home makes a spark there. Drawn after the sparks
  // in use, so a world's first sparks are the same with or without it.
  for (let i = sparks; i < capacity; i++) {
    state.group[i] = HELD;
    state.placeAngle[i] = rng.next() * TAU;
    state.placeShare[i] = rng.next() ** PLACE_SHARE_POWER;
    state.lateral[i] = rng.next() * 2 - 1;
  }
  return state;
}

/**
 * Spare room in a new world's spark arrays for the sparks home makes (PH4.4, DEC-0122): a
 * capacity, not a feel number. Home makes a spark in the place of one that went out (`GONE`)
 * first, so the room is used only while your sparks outnumber any before; played for months, the
 * arrays never grow.
 */
export const SPARK_ROOM = 256;

const TAU = Math.PI * 2;
/** How places spread over the swarm (UI-003 rev 2): the shape of the swarm, not a feel number. */
const PLACE_SHARE_POWER = 0.7;
