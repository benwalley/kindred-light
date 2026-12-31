import type { Tuning } from '../../config/tuning';
import { createHeadingPredictor, type HeadingPath } from '../heading';
import { groupRadius } from '../groups/system';
import { nextGroupColour } from '../groups/names';
import { pickSpread } from '../groups/pick';
import { BeaconSites, cellOf, cellPx, fillOf } from '../beacons/sites';
import { BoostedTuning } from '../crystals/boosts';
import {
  createRockSite,
  rockCellOf,
  rockCellPx,
  rockId,
  RockSites,
  type RockSite,
} from '../crystals/sites';
import { GloomFinder, type GloomList } from '../gloom/find';
import { createGloomSite } from '../gloom/sites';
import { GloomStatus, gloomStatus, heldLit, type PlanetGloom } from '../gloom/status';
import { yourPlanet } from '../gloom/raids';
import { MoteField, type MoteList } from '../motes/field';
import { RockField, type RockList } from '../rocks';
import {
  flying,
  GONE,
  GroupKind,
  HeldChoice,
  HomePhase,
  inGroup,
  ledLeader,
  MAX_GROUPS,
  orderOf,
  outOfPlay,
  createGloom,
  SHADE_ROOM,
  SWARM_ROOM,
  SwarmKind,
  type Crystals,
  type Duels,
  type Hold,
  type Home,
  type Order,
  type OrderKind,
  type Shades,
  type SimState,
  type Swarms,
} from '../state';
import { len } from '../vec';

/**
 * Read-only views of the simulation for render, UI and debug tools (MOD-06, TEC-02). Code
 * outside src/sim reads through these, never the raw state, so the data layout can change
 * without touching the renderer or the Journal.
 *
 * Queries arrive with the state they read. Group summaries, spark cards and colony summaries
 * come with the systems that own that state.
 */
export interface SimQueries {
  /** Steps since the world began. */
  getTick(): number;
  /** Simulated seconds since the world began. */
  getSimSeconds(): number;
  /** Names of the systems that currently run, in step order. */
  getActiveSystems(): readonly string[];
  /**
   * Spark slots in use: the spark arrays are valid up to here. Sparks that went out keep their
   * slot (DEC-0089); `isOut` tells them apart and `countLit` counts the rest.
   */
  getSparkCount(): number;
  /** Whether spark `i` went out (LGT-04, DEC-0089): it is gone from play and not drawn. */
  isOut(i: number): boolean;
  /**
   * Sparks still in play, yours included: every slot but those that went out (DEC-0089) and
   * those on a planet (`HELD`, PH4.4).
   */
  countLit(): number;
  /** Whether spark `i` is in play: neither gone nor on a planet (PH4.4, DEC-0122). */
  inPlay(i: number): boolean;
  /**
   * Home, your first planet (PH4.4, DEC-0122): its phase, the gold settling ring, when it was
   * settled and the sparks on it, landing and budding. The live state: read only.
   */
  getHome(): Readonly<Home>;
  /** The other planets you hold or are settling, by planet ID (PH5.4, DEC-0152). */
  getHolds(): ReadonlyMap<number, Readonly<Hold>>;
  /**
   * Glowing rocks and crystals (PH4.7, DEC-0127): the rocks mined, the groups of rocks being mined
   * and their miners, your stores, the crystals set and what they give. The live state: read only.
   */
  getCrystals(): Readonly<Crystals>;
  /**
   * The tuning the systems see this step: the live tuning with the crystals' boosts in it
   * (DEC-0127). Read what crystals change from here (top speed, safe speed, sight, home's limit).
   */
  getTuning(): Tuning;
  /**
   * The glowing rocks of the groups whose middle is in the box (PH4.7), each with its group, place,
   * size and how far it is mined; never what it holds, a surprise until mined (DEC-0127).
   */
  getRockSites(
    minX: number,
    minY: number,
    maxX: number,
    maxY: number,
    out: GlowRockList,
  ): GlowRockList;
  /**
   * The group of glowing rocks with rocks left whose middle is nearest world `x`, `y`, within
   * `reach` px of its nearest rock, or -1 (a tap on rocks, DEC-0128).
   */
  getRockSiteAt(x: number, y: number, reach: number): number;
  /** Group of rocks `id`, copied into `out` (its rocks' `kind` must not be shown before mined). */
  getRockSite(id: number, out: RockSite): RockSite;
  /** How many of group `id`'s rocks are mined. */
  getRocksMined(id: number): number;
  /**
   * The renderer's fast path to the spark arrays (MOD-06): the live arrays, valid up to
   * `getSparkCount()`. Read only; render code reaches them through one adapter
   * (render/flock-view.ts).
   */
  getSparkArrays(): SparkArrays;
  /**
   * The leader of the group you fly, or flew last (`led`, DEC-0131), written into `out`: an
   * ordinary spark of it. `index` -1 with none.
   */
  getLeader(out: LeaderSummary): LeaderSummary;
  /** The heading line (UI-003): where the leader goes with no more commands. See sim/heading.ts. */
  headingPath(path: HeadingPath): void;
  /** What the group you fly or flew last is doing, Lead or Send (DEC-0043), written into `out`. */
  getOrder(out: OrderSummary): OrderSummary;
  /**
   * Whether everything is lost (DEC-0131): no group left, nothing on, landing on or budding at
   * home, no sparks out mining, and home not settled (a settled home buds more). The app then
   * starts a new world.
   */
  isLost(): boolean;
  /**
   * The planets whose disc, widened by `padRadii` × its radius (a halo, say), overlaps the box
   * from (`minX`, `minY`) to (`maxX`, `maxY`), written into `out` (PH1.10). Planets come from
   * the world seed, so this works anywhere, near the flock or not. Allocates only to grow `out`.
   */
  getRocks(
    minX: number,
    minY: number,
    maxX: number,
    maxY: number,
    padRadii: number,
    out: RockList,
  ): RockList;
  /**
   * The loose light motes not yet gathered that are inside the box from (`minX`, `minY`) to
   * (`maxX`, `maxY`) at sim time `seconds` (PH2.5, LGT-13), written into `out`. Motes come from
   * the world seed, so this works anywhere. Allocates only to grow `out`.
   */
  getMotes(
    minX: number,
    minY: number,
    maxX: number,
    maxY: number,
    seconds: number,
    out: MoteList,
  ): MoteList;
  /**
   * The beacons whose middle is inside the box from (`minX`, `minY`) to (`maxX`, `maxY`), lit or
   * not, with how full each is (PH4.3, WLD-10 to WLD-12), written into `out`. Beacons come from
   * the seed, so this works anywhere. Allocates only to grow `out`.
   */
  getBeacons(minX: number, minY: number, maxX: number, maxY: number, out: BeaconList): BeaconList;
  /** Where beacon `id` is, world px, written into `out`; false if `id` names no beacon. */
  getBeaconAt(id: number, out: { x: number; y: number }): boolean;
  /**
   * Changes whenever where you have been grows (PH4.3, WLD-15), so a reader copies the map
   * again only after a change.
   */
  getExploredVersion(): number;
  /** World px across a cell of the map of where you have been. */
  getExploredCell(): number;
  /**
   * Copies the map of where you have been, `w` × `h` cells from cell (`ox`, `oy`), into `out`,
   * `stride` bytes apart: 0 never seen, 128 the edge of sight, 255 well inside (WLD-15).
   */
  readExplored(
    ox: number,
    oy: number,
    w: number,
    h: number,
    out: Uint8Array | Uint8ClampedArray,
    stride?: number,
  ): void;
  /** How many chunks the map of where you have been holds: what it costs (WLD-17). */
  getExploredChunks(): number;
  /**
   * When chunk `kx`, `ky` of the map of where you have been (`EXPLORED_CHUNK` cells a side) last
   * changed, comparable with `getExploredVersion`; 0 if it has never been made. The map caches
   * chunks by it (PH4.6).
   */
  getExploredStamp(kx: number, ky: number): number;
  /**
   * How far from world `x`, `y` the farthest place you have seen lies, px, or 0 (the Journal,
   * PH4.6). Costs about the chunks made: ask when the Journal opens, never per frame.
   */
  getExploredFarthest(x: number, y: number): number;
  /** Totals for the Journal (PH4.6): motes gathered, beacons lit, beacons started but not lit. */
  getTally(out: WorldTally): WorldTally;
  /**
   * The beacons with light poured in but not yet lit (PH4.3), up to `out.length` of them, their
   * ids written into `out`; returns how many there are in all. Costs those beacons, not the world.
   */
  getBeaconsStarted(out: Uint32Array): number;
  /** Every group in use, yours first, written into `out` (PH1.12, DEC-0068). */
  getGroups(out: GroupList): GroupList;
  /** Group `group`'s name, or '' for a free slot (DEC-0072). */
  getGroupName(group: number): string;
  /**
   * Which sparks a `split` of `count` would take from group `group` (the split card's preview,
   * UI-007): `out[i]` is 1 for each, 0 for every other spark. Returns how many. Allocates only
   * to grow its scratch.
   */
  chooseSplit(group: number, count: number, out: Uint8Array): number;
  /** The colour a group split off now would get (the split card's preview, UI-007). */
  getNextGroupColour(): number;
  /** How wide a group of `followers` sparks round its leader is, px (a split's new group, UI-007). */
  getGroupRadius(followers: number): number;
  /**
   * The Gloom planets whose disc, widened by `pad` px, overlaps the box, written into `out` with
   * the shades each holds now, its limit, its shades' light and the Held it keeps (PH5.2,
   * GLM-30, GLM-39). None while the Gloom is switched off. Allocates only to grow `out`.
   */
  getGloomPlanets(
    minX: number,
    minY: number,
    maxX: number,
    maxY: number,
    pad: number,
    out: GloomList,
  ): GloomList;
  /**
   * The Gloom planet nearest (`x`, `y`) within `reach` px of its surface, as `out`'s only entry,
   * or `out.count` 0 (debug tools, PH5.2).
   */
  getGloomNear(x: number, y: number, reach: number, out: GloomList): GloomList;
  /**
   * Whose planet `id` (at `x`, `y`, radius `r`, look `look`, as `getRocks` gives it) is, as far as
   * the Gloom goes (PH5.4): nobody's, the Gloom's or its Held's (`GloomStatus`), with its Held and
   * the choice made about them, written into `out`. With the Gloom off, nobody's.
   */
  getPlanetGloom(
    id: number,
    x: number,
    y: number,
    r: number,
    look: number,
    out: PlanetGloom,
  ): PlanetGloom;
  /**
   * The shades out of their planets (PH5.3, GLM-35): the renderer's fast path onto their arrays
   * (MOD-06), read only. A slot whose `swarm` is -1 is free; one that just went out (`ShadeOut`)
   * keeps its place there for its pop. All free while the Gloom is switched off.
   */
  getShades(): Readonly<Shades>;
  /** This step's duels (PH5.3, LGT-33): each spark and the shade it drains or is drained by. */
  getDuels(): Readonly<Duels>;
  /** The swarms out (PH5.3, GLM-35): what each hunts and where it came from (debug tools). */
  getSwarms(): Readonly<Swarms>;
  /**
   * How many raids have warned you and go on (PH5.5, GLM-37): each in the light of a planet you
   * hold. The Journal's glyph is red while there are any. Looks at the swarm slots only.
   */
  countRaidsWarned(): number;
  /** Those raids, for the Journal (PH5.5): a new list each time, so not for every frame. */
  getRaids(): RaidInfo[];
}

/** A raid that warned you (PH5.5, GLM-37), as the Journal says it. */
export interface RaidInfo {
  /** The planet it goes for, and where it is. */
  readonly planet: number;
  readonly x: number;
  readonly y: number;
  /** Whether its shades are fighting there yet. */
  readonly fighting: boolean;
  /** Sparks on the planet (its ring, landing and budding), and out guarding it. */
  readonly on: number;
  readonly guarding: number;
}

/** The groups in use (PH1.12): `count` entries, yours first. Fixed room for `MAX_GROUPS`. */
export interface GroupList {
  count: number;
  /** Its slot: the `group` a command names. */
  readonly id: Int32Array;
  /** Its leader spark and where it is, world px. */
  readonly leader: Int32Array;
  readonly x: Float32Array;
  readonly y: Float32Array;
  /** Its sparks, its leader included. */
  readonly size: Int32Array;
  /** A `GroupKind`: yours, hold, goto or join. */
  readonly kind: Uint8Array;
  /** For a `join` group, the group it is joining (0 yours), else -1 (DEC-0072). */
  readonly into: Int8Array;
  /** Its colour, an index into the groups' palette; 0 is yours, gold (DEC-0072). */
  readonly colour: Uint8Array;
  /** Where it is going, world px (`goto`, `join`). */
  readonly toX: Float32Array;
  readonly toY: Float32Array;
  /** 1 while it is on its way somewhere (not yet arrived). */
  readonly moving: Uint8Array;
  /** How wide it is round its leader, px. */
  readonly radius: Float32Array;
  /** The middle of its sparks, world px, and their rms distance from it, px: where it is for
   * the eye, as a just-split group trails its leader until it gathers. */
  readonly cx: Float32Array;
  readonly cy: Float32Array;
  readonly spread: Float32Array;
}

export function createGroupList(): GroupList {
  return {
    count: 0,
    id: new Int32Array(MAX_GROUPS),
    leader: new Int32Array(MAX_GROUPS),
    x: new Float32Array(MAX_GROUPS),
    y: new Float32Array(MAX_GROUPS),
    size: new Int32Array(MAX_GROUPS),
    kind: new Uint8Array(MAX_GROUPS),
    into: new Int8Array(MAX_GROUPS),
    colour: new Uint8Array(MAX_GROUPS),
    toX: new Float32Array(MAX_GROUPS),
    toY: new Float32Array(MAX_GROUPS),
    moving: new Uint8Array(MAX_GROUPS),
    radius: new Float32Array(MAX_GROUPS),
    cx: new Float32Array(MAX_GROUPS),
    cy: new Float32Array(MAX_GROUPS),
    spread: new Float32Array(MAX_GROUPS),
  };
}

export interface SparkArrays {
  readonly posX: Float32Array;
  readonly posY: Float32Array;
  readonly velX: Float32Array;
  readonly velY: Float32Array;
  /** Each spark's heading, rad, and turn rate, rad/s, for light waves (FLK-31, FLK-32). */
  readonly heading: Float32Array;
  readonly turnRate: Float32Array;
  /** Each spark's stream factor, 0 to 1, and how fast its direction bends, rad/s (FLK-60, FLK-63). */
  readonly streamFactor: Float32Array;
  readonly bendRate: Float32Array;
  /** Neighbours packed close round each spark (FLK-64). */
  readonly density: Float32Array;
  /** Each spark's depth, -1 far to 1 near, for size and brightness (DEC-0048, DEC-0056). */
  readonly depth: Float32Array;
  /** Which group each spark is in: 0 yours (PH1.12); `GONE` once it went out (DEC-0089). */
  readonly group: Uint8Array;
  /** Each spark's light, 0 to 100, drawn as its size and brightness (PH2.1, UI-011). */
  readonly light: Float32Array;
}

/** Glowing rocks found by `getRockSites` (PH4.7): `count` entries, one per rock. */
export interface GlowRockList {
  count: number;
  /** The rock's ID, and its group's. */
  id: Float64Array;
  site: Float64Array;
  x: Float64Array;
  y: Float64Array;
  r: Float64Array;
  /** How far mined, 0 to 1 (1 once mined out). */
  progress: Float32Array;
  /** 1 once mined out. */
  mined: Uint8Array;
  /** The ring its group is in. */
  ring: Uint8Array;
}

export function createGlowRockList(capacity = 64): GlowRockList {
  return {
    count: 0,
    id: new Float64Array(capacity),
    site: new Float64Array(capacity),
    x: new Float64Array(capacity),
    y: new Float64Array(capacity),
    r: new Float64Array(capacity),
    progress: new Float32Array(capacity),
    mined: new Uint8Array(capacity),
    ring: new Uint8Array(capacity),
  };
}

function growGlowRocks(out: GlowRockList): void {
  const next = createGlowRockList(out.id.length * 2);
  next.id.set(out.id);
  next.site.set(out.site);
  next.x.set(out.x);
  next.y.set(out.y);
  next.r.set(out.r);
  next.progress.set(out.progress);
  next.mined.set(out.mined);
  next.ring.set(out.ring);
  Object.assign(out, { ...next, count: out.count });
}

/** Beacons found by `getBeacons` (PH4.3): `count` entries. */
/** Totals for the Journal (PH4.6). */
export interface WorldTally {
  /** Loose light motes gathered since the world began (PH2.5). */
  motes: number;
  /** Beacons lit for good (PH4.3). */
  beaconsLit: number;
  /** Beacons with light poured in, not yet lit. */
  beaconsStarted: number;
}

export function createWorldTally(): WorldTally {
  return { motes: 0, beaconsLit: 0, beaconsStarted: 0 };
}

export interface BeaconList {
  count: number;
  id: Uint32Array;
  x: Float64Array;
  y: Float64Array;
  /** How full, 0 to 1 (1 when lit). */
  fill: Float32Array;
  /** 1 once lit for good. */
  lit: Uint8Array;
}

export function createBeaconList(capacity = 32): BeaconList {
  return {
    count: 0,
    id: new Uint32Array(capacity),
    x: new Float64Array(capacity),
    y: new Float64Array(capacity),
    fill: new Float32Array(capacity),
    lit: new Uint8Array(capacity),
  };
}

function growBeacons(out: BeaconList): void {
  const n = out.id.length * 2;
  const grow = <T extends Uint32Array | Float64Array | Float32Array | Uint8Array>(a: T): T => {
    const b = new (a.constructor as new (n: number) => T)(n);
    b.set(a);
    return b;
  };
  out.id = grow(out.id);
  out.x = grow(out.x);
  out.y = grow(out.y);
  out.fill = grow(out.fill);
  out.lit = grow(out.lit);
}

export interface LeaderSummary {
  /** Spark index, or -1 when there is no leader. */
  index: number;
  /** Its group (`led`), or -1 with none (DEC-0131). */
  group: number;
  /** Whether you fly it in Lead now (its kind is `lead`). */
  flying: boolean;
  /** Position, world px. */
  x: number;
  y: number;
  /** Velocity, px/s. */
  velX: number;
  velY: number;
  /** Speed, px/s. */
  speed: number;
  /** A finger is held still in Lead and the leader is braking (DEC-0082). */
  braking: boolean;
}

export function createLeaderSummary(): LeaderSummary {
  return {
    index: -1,
    group: -1,
    flying: false,
    x: 0,
    y: 0,
    velX: 0,
    velY: 0,
    speed: 0,
    braking: false,
  };
}

export interface OrderSummary {
  /** `lead`, `hold` (just switched to Send) or `goto` (sent somewhere). */
  kind: OrderKind;
  /** Where the group was sent, world px (`goto` only). */
  x: number;
  y: number;
  /** Sent, and the leader is within `send.arriveRadius` of the point: it is milling there. */
  arrived: boolean;
}

export function createOrderSummary(): OrderSummary {
  return { kind: 'lead', x: 0, y: 0, arrived: false };
}

export function createQueries(
  state: Readonly<SimState>,
  tuning: Tuning,
  activeSystems: () => readonly string[],
): SimQueries {
  const heading = createHeadingPredictor(state, tuning);
  const field = new RockField();
  const gloomFinder = new GloomFinder();
  /** What the fight queries give while the Gloom is switched off: nothing out. */
  const noGloom = createGloom();
  const statusSite = createGloomSite();
  const motes = new MoteField();
  const beaconSites = new BeaconSites();
  const rockSites = new RockSites();
  const rockSite = createRockSite();
  const boosted = new BoostedTuning();
  let picked = new Int32Array(0);
  const order: Order = { kind: 'lead', x: 0, y: 0 };
  const sumX = new Float64Array(MAX_GROUPS);
  const sumY = new Float64Array(MAX_GROUPS);
  const sumR = new Float64Array(MAX_GROUPS);
  return {
    getTick: () => state.tick,
    getSimSeconds: () => state.tick / tuning.sim.hz,
    getActiveSystems: activeSystems,
    getSparkCount: () => state.sparkCount,
    isOut: (i) => state.group[i] === GONE,
    inPlay: (i) => i >= 0 && i < state.sparkCount && !outOfPlay(state.group[i] ?? 0),
    getHome: () => state.home,
    getHolds: () => state.holds,
    getCrystals: () => state.crystals,
    getTuning: () => boosted.get(tuning, state.crystals.boosts),
    getRockSites(minX, minY, maxX, maxY, out) {
      out.count = 0;
      const size = rockCellPx(tuning.crystals, tuning.field);
      const pad = Math.max(0, tuning.crystals.spread) + Math.max(1, tuning.crystals.size) * 3;
      for (let cy = rockCellOf(minY - pad, size); cy <= rockCellOf(maxY + pad, size); cy++) {
        for (let cx = rockCellOf(minX - pad, size); cx <= rockCellOf(maxX + pad, size); cx++) {
          const site = rockSites.site(state.seed, tuning, cx, cy, rockSite);
          if (!site.real) continue;
          if (
            site.x < minX - pad ||
            site.x > maxX + pad ||
            site.y < minY - pad ||
            site.y > maxY + pad
          )
            continue;
          const job = state.crystals.jobs.find((j) => j.site === site.id);
          for (let k = 0; k < site.count; k++) {
            if (out.count === out.id.length) growGlowRocks(out);
            const n = out.count++;
            const id = rockId(site.id, k);
            const mined = state.crystals.mined.has(id);
            out.id[n] = id;
            out.site[n] = site.id;
            out.x[n] = site.rx[k] ?? 0;
            out.y[n] = site.ry[k] ?? 0;
            out.r[n] = site.rr[k] ?? 0;
            out.mined[n] = mined ? 1 : 0;
            out.progress[n] = mined ? 1 : (job?.progress[k] ?? 0);
            out.ring[n] = site.ring;
          }
        }
      }
      return out;
    },
    getRockSiteAt(x, y, reach) {
      const size = rockCellPx(tuning.crystals, tuning.field);
      let best = -1;
      let bestD = Infinity;
      for (let cy = rockCellOf(y, size) - 1; cy <= rockCellOf(y, size) + 1; cy++) {
        for (let cx = rockCellOf(x, size) - 1; cx <= rockCellOf(x, size) + 1; cx++) {
          const site = rockSites.site(state.seed, tuning, cx, cy, rockSite);
          if (!site.real) continue;
          for (let k = 0; k < site.count; k++) {
            if (state.crystals.mined.has(rockId(site.id, k))) continue;
            const d = len((site.rx[k] ?? 0) - x, (site.ry[k] ?? 0) - y) - (site.rr[k] ?? 0);
            if (d <= reach && d < bestD) {
              bestD = d;
              best = site.id;
            }
          }
        }
      }
      return best;
    },
    getRockSite: (id, out) => rockSites.siteById(state.seed, tuning, id, out),
    getRocksMined(id) {
      const site = rockSites.siteById(state.seed, tuning, id, rockSite);
      let n = 0;
      for (let k = 0; k < site.count; k++) if (state.crystals.mined.has(rockId(id, k))) n++;
      return n;
    },
    countLit() {
      let lit = 0;
      for (let i = 0; i < state.sparkCount; i++) if (!outOfPlay(state.group[i] ?? 0)) lit++;
      return lit;
    },
    // The state's arrays are replaced only when it grows (not yet), so this stays current.
    getSparkArrays: () => state,
    getLeader(out) {
      const i = ledLeader(state);
      if (i < 0) {
        out.index = -1;
        out.group = -1;
        out.flying = false;
        out.x = out.y = out.velX = out.velY = out.speed = 0;
        out.braking = false;
        return out;
      }
      out.index = i;
      out.group = state.led;
      out.flying = flying(state);
      out.x = state.posX[i] ?? 0;
      out.y = state.posY[i] ?? 0;
      out.velX = state.velX[i] ?? 0;
      out.velY = state.velY[i] ?? 0;
      out.speed = len(out.velX, out.velY);
      out.braking = state.braking && out.flying;
      return out;
    },
    headingPath: (path) => heading.predict(path),
    getOrder(out) {
      const leader = ledLeader(state);
      orderOf(state, state.led, order);
      out.kind = order.kind;
      out.x = order.x;
      out.y = order.y;
      out.arrived = false;
      if (order.kind === 'goto' && leader >= 0) {
        const dx = order.x - (state.posX[leader] ?? 0);
        const dy = order.y - (state.posY[leader] ?? 0);
        out.arrived = len(dx, dy) < tuning.send.arriveRadius;
      }
      return out;
    },
    isLost() {
      const { groups, home, crystals } = state;
      for (let g = 0; g < MAX_GROUPS; g++) if (groups.kind[g] !== GroupKind.free) return false;
      if (home.phase === HomePhase.home) return false;
      if (home.ring.length > 0 || home.landing.length > 0 || home.buds.length > 0) return false;
      for (const job of crystals.jobs) if (job.miners.length > 0) return false;
      return true;
    },
    getRocks: (minX, minY, maxX, maxY, padRadii, out) =>
      field.gather(state.seed, tuning.field, minX, minY, maxX, maxY, 0, padRadii, out),
    getMotes: (minX, minY, maxX, maxY, seconds, out) =>
      motes.gather(
        state.seed,
        tuning.motes,
        tuning.field,
        seconds,
        state.motesTaken,
        minX,
        minY,
        maxX,
        maxY,
        out,
      ),
    getBeacons(minX, minY, maxX, maxY, out) {
      out.count = 0;
      const { beacons, field: f } = tuning;
      const size = cellPx(beacons, f);
      const cost = Math.max(1e-9, beacons.cost);
      // A beacon stays in its cell's middle half, so cells reaching the box are enough.
      for (let cy = cellOf(minY, size); cy <= cellOf(maxY, size); cy++) {
        for (let cx = cellOf(minX, size); cx <= cellOf(maxX, size); cx++) {
          const site = beaconSites.site(state.seed, beacons, f, cx, cy);
          if (!site.real) continue;
          if (site.x < minX || site.x > maxX || site.y < minY || site.y > maxY) continue;
          if (out.count === out.id.length) growBeacons(out);
          const k = out.count++;
          const lit = state.beaconsLit.has(site.id);
          out.id[k] = site.id;
          out.x[k] = site.x;
          out.y[k] = site.y;
          out.lit[k] = lit ? 1 : 0;
          out.fill[k] = lit
            ? 1
            : Math.min(1, fillOf(beaconSites, state, beacons, f, cx, cy) / cost);
        }
      }
      return out;
    },
    getBeaconAt(id, out) {
      const cx = Math.floor(id / 65536) - 32768;
      const cy = (id & 0xffff) - 32768;
      if (!Number.isInteger(cx) || (cx === 0 && cy === 0)) return false;
      const site = beaconSites.site(state.seed, tuning.beacons, tuning.field, cx, cy);
      out.x = site.x;
      out.y = site.y;
      return true;
    },
    getExploredVersion: () => state.explored.version,
    getExploredCell: () => state.explored.cell,
    readExplored: (ox, oy, w, h, out, stride = 1) => state.explored.read(ox, oy, w, h, out, stride),
    getExploredChunks: () => state.explored.chunkCount,
    getExploredStamp: (kx, ky) => state.explored.stamp(kx, ky),
    getExploredFarthest: (x, y) => state.explored.farthest(x, y),
    getTally(out) {
      out.motes = state.motesTaken.size;
      out.beaconsLit = state.beaconsLit.size;
      let started = 0;
      for (const [id, fill] of state.beaconFill)
        if (fill > 0 && !state.beaconsLit.has(id)) started++;
      out.beaconsStarted = started;
      return out;
    },
    getBeaconsStarted(out) {
      let n = 0;
      for (const [id, fill] of state.beaconFill) {
        if (!(fill > 0) || state.beaconsLit.has(id)) continue;
        if (n < out.length) out[n] = id;
        n++;
      }
      return n;
    },
    getGroups(out) {
      const { groups } = state;
      const n = state.sparkCount;
      sumX.fill(0);
      sumY.fill(0);
      sumR.fill(0);
      for (let i = 0; i < n; i++) {
        const g = state.group[i] ?? 0;
        // A spark left behind is in no group (DEC-0078), nor one that went out (DEC-0089).
        if (!inGroup(g)) continue;
        sumX[g] = (sumX[g] ?? 0) + (state.posX[i] ?? 0);
        sumY[g] = (sumY[g] ?? 0) + (state.posY[i] ?? 0);
      }
      for (let g = 0; g < MAX_GROUPS; g++) {
        const m = Math.max(1, groups.size[g] ?? 0);
        sumX[g] = (sumX[g] ?? 0) / m;
        sumY[g] = (sumY[g] ?? 0) / m;
      }
      for (let i = 0; i < n; i++) {
        const g = state.group[i] ?? 0;
        if (!inGroup(g)) continue;
        const dx = (state.posX[i] ?? 0) - (sumX[g] ?? 0);
        const dy = (state.posY[i] ?? 0) - (sumY[g] ?? 0);
        sumR[g] = (sumR[g] ?? 0) + dx * dx + dy * dy;
      }
      let k = 0;
      for (let g = 0; g < MAX_GROUPS; g++) {
        const kind = groups.kind[g] ?? GroupKind.free;
        const lead = groups.leader[g] ?? -1;
        if (kind === GroupKind.free || lead < 0 || lead >= state.sparkCount) continue;
        const x = state.posX[lead] ?? 0;
        const y = state.posY[lead] ?? 0;
        const size = groups.size[g] ?? 0;
        out.id[k] = g;
        out.leader[k] = lead;
        out.x[k] = x;
        out.y[k] = y;
        out.size[k] = size;
        out.kind[k] = kind;
        out.into[k] = groups.into[g] ?? -1;
        out.colour[k] = groups.colour[g] ?? 0;
        const toX = groups.x[g] ?? 0;
        const toY = groups.y[g] ?? 0;
        out.toX[k] = toX;
        out.toY[k] = toY;
        const going = kind === GroupKind.goto || kind === GroupKind.join;
        const there = len(toX - x, toY - y) < tuning.send.arriveRadius;
        out.moving[k] = going && !there && groups.arrived[g] !== 1 ? 1 : 0;
        out.radius[k] = groupRadius(tuning, Math.max(0, size - 1));
        out.cx[k] = sumX[g] ?? x;
        out.cy[k] = sumY[g] ?? y;
        out.spread[k] = Math.sqrt((sumR[g] ?? 0) / Math.max(1, size));
        k++;
      }
      out.count = k;
      return out;
    },
    getGroupName: (group) =>
      Number.isInteger(group) && group >= 0 && group < MAX_GROUPS
        ? (state.groups.name[group] ?? '')
        : '',
    getGroupRadius: (followers) => groupRadius(tuning, followers),
    getGloomPlanets(minX, minY, maxX, maxY, pad, out) {
      out.count = 0;
      if (!activeSystems().includes('gloom')) return out;
      const { seed, gloom, tick } = state;
      return gloomFinder.inBox(seed, tuning, gloom, tick, minX, minY, maxX, maxY, pad, out);
    },
    getPlanetGloom(id, x, y, r, look, out) {
      out.status = GloomStatus.free;
      out.held = 0;
      out.freed = false;
      out.choice = HeldChoice.choose;
      out.lit = 0;
      if (!activeSystems().includes('gloom')) return out;
      const { seed, gloom, tick } = state;
      out.status = gloomStatus(seed, tuning, gloom, tick, id, x, y, r, look, statusSite);
      if (!statusSite.gloom) return out;
      const planet = gloom.planets.get(id);
      out.freed = planet?.freed === true;
      out.held = out.freed && planet?.choice === HeldChoice.taken ? 0 : statusSite.held;
      out.choice = planet?.choice ?? HeldChoice.choose;
      out.lit = heldLit(planet, tick, tuning);
      return out;
    },
    getGloomNear(x, y, reach, out) {
      out.count = 0;
      if (!activeSystems().includes('gloom')) return out;
      return gloomFinder.nearest(state.seed, tuning, state.gloom, state.tick, x, y, reach, out);
    },
    getShades: () => (activeSystems().includes('gloom') ? state.gloom : noGloom).shades,
    getDuels: () => (activeSystems().includes('gloom') ? state.gloom : noGloom).duels,
    getSwarms: () => (activeSystems().includes('gloom') ? state.gloom : noGloom).swarms,
    countRaidsWarned() {
      if (!activeSystems().includes('gloom')) return 0;
      const { swarms } = state.gloom;
      let n = 0;
      for (let s = 0; s < SWARM_ROOM; s++) {
        if (swarms.kind[s] !== SwarmKind.raid || (swarms.warnedAt[s] ?? -1) < 0) continue;
        if (yourPlanet(state, swarms.to[s] ?? 0)) n++;
      }
      return n;
    },
    getRaids() {
      const list: RaidInfo[] = [];
      if (!activeSystems().includes('gloom')) return list;
      const { swarms, shades } = state.gloom;
      for (let s = 0; s < SWARM_ROOM; s++) {
        if (swarms.kind[s] !== SwarmKind.raid || (swarms.warnedAt[s] ?? -1) < 0) continue;
        const planet = swarms.to[s] ?? 0;
        const rec = yourPlanet(state, planet);
        if (!rec) continue;
        let fighting = false;
        for (let i = 0; i < SHADE_ROOM && !fighting; i++)
          fighting = shades.swarm[i] === s && (shades.foe[i] ?? -1) >= 0;
        let guarding = 0;
        for (const i of rec.guards) if (!outOfPlay(state.group[i] ?? 0)) guarding++;
        list.push({
          planet,
          x: swarms.toX[s] ?? 0,
          y: swarms.toY[s] ?? 0,
          fighting,
          on: rec.ring.length + rec.landing.length + rec.buds.length,
          guarding,
        });
      }
      return list;
    },
    getNextGroupColour: () => nextGroupColour(state.groups, firstFreeSlot(state)),
    chooseSplit(group, count, out) {
      const n = state.sparkCount;
      out.fill(0, 0, n);
      if (!Number.isInteger(group) || group < 0 || group >= MAX_GROUPS) return 0;
      if (picked.length < n) picked = new Int32Array(state.posX.length);
      const lead = state.groups.leader[group] ?? -1;
      const m = pickSpread(state.group, state.lateral, n, group, lead, count, picked);
      for (let k = 0; k < m; k++) out[picked[k] ?? 0] = 1;
      return m;
    },
  };
}

/** The first free group slot, or 0 if none is free. */
function firstFreeSlot(state: Readonly<SimState>): number {
  for (let g = 0; g < MAX_GROUPS; g++) if (state.groups.kind[g] === GroupKind.free) return g;
  return 0;
}
