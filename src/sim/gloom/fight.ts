import type { Tuning } from '../../config/tuning';
import { EventType, NO_ID } from '../events';
import type { SpatialGrid } from '../spatial-grid';
import { outOfPlay, SHADE_ROOM, SWARM_ROOM, SwarmKind, type SimState } from '../state';
import type { StepContext } from '../system';
import { len } from '../vec';
import { RaidRules } from './raids';
import { leaderOf, RING_GAP, type SwarmRules } from './swarms';

/**
 * The fight (PH5.3, LGT-30 to LGT-33, GLM-32, DEC-0136, DEC-0137, DEC-0140, DEC-0141), as mockup
 * UI-024 rev 4 plays it, with the same rules for every spark and shade:
 *
 * - **Picking a foe:** a hunting shade near its group (within `AIM_NEAR` of its leader) picks a
 *   spark of any group within `AIM_REACH` × `gloom.reach`, the one fewest other shades are on or
 *   heading for first, then the nearest, and heads for it; it picks again now and then, so they
 *   share the sparks out one to a spark before they double up (UI-024). One far from its group
 *   heads for a spot round the leader.
 * - **Locking:** a shade within `gloom.reach` of the spark it picked locks onto it; one that has
 *   picked none locks onto the nearest spark in play within reach, a waiting one too (GLM-20).
 *   The lock breaks once they are more than `gloom.breakAt` apart, so moving out of reach ends a
 *   fight (LGT-33), or when the spark is out of play or out of light.
 * - **Draining, both ways:** each shade drains its spark `gloom.drain` light a second. Each spark
 *   with shades on it drains one of them back, `gloom.drain` × `gloom.worth` a second (LGT-31,
 *   worth 1 until species, veterans and upgrades). Spare sparks (no shade on them) within reach of
 *   a shade in a fight drain it too, each the nearest with room, up to `gloom.gang` on one shade:
 *   so outnumbering wins sooner, either way (LGT-33). Not one for one: light,
 *   worth and numbers decide it (GLM-32).
 * - **Going out:** a spark's loss is asked of Light (`LightDelta`, MOD-02), which puts it out at
 *   none (`SparkOut`); a shade at none goes out here (`ShadeOut`) and its slot is free.
 * - **Defenders** (PH5.4, GLM-44, DEC-0140): a planet's shades out to meet attackers stand in a
 *   short line `gloom.post` off its surface on the attackers' side, one to three rows deep, and
 *   lock onto any spark in reach; locked, each leans in to its spark and back from its place.
 * - **Raids** (PH5.5, GLM-37): a raid's shades head for its planet, no faster than
 *   `RaidRules.speed` (slowly, then faster once in its light); near it they pick the sparks
 *   defending it as hunters pick their group's, and with none to pick settle onto its ring on the
 *   side they come from. They lock onto any spark in reach on the way, too.
 * - **Moving:** a shade in a fight stands about `gloom.duel` from its spark and keeps moving,
 *   pressing in, backing off and circling a little, each at its own pace (DEC-0140); one heading
 *   for a spark comes to that distance from it; one going home heads for its planet's ring.
 *   Shades turn by `gloom.shadeSpring` and `gloom.shadeDamp`, never faster than
 *   `gloom.shadeSpeed`, which is below a sent group's speed so a group can pull back (DEC-0136).
 *   Shades of a swarm keep a little room between them. They pass over planets: they are
 *   darkness, not bodies.
 *
 * The duels are written to `gloom.duels` for the renderer's beams: a shade and its spark, and a
 * spare spark and the shade it drains.
 *
 * How it scales (DEC-0079): every step looks at the shade slots (`SHADE_ROOM`); for each shade out
 * it looks at the sparks in the spatial hash's cells within reach, and a shade near its group now
 * and then at those within `AIM_REACH` × reach; while any shade fights, each spark is passed over
 * with one look at a mask unless a fight is near, and then looks at the shades round it. Nothing grows with the world, the
 * distances or play time.
 */

const TAU = Math.PI * 2;
/** Shades of one swarm keep this much room between them, px, easing apart this fast a second. */
const ROOM = 10;
const ROOM_EASE = 6;
/** Far from any spark, a shade heads for a spot round its group's leader this many reaches out. */
const HUNT_SPREAD = 0.5;
/** A shade picks its spark from those within this many `gloom.reach`... */
const AIM_REACH = 3;
/** ...once within this of its group's leader, px... */
const AIM_NEAR = 600;
/** ...and picks again every this many steps, each on its own step. */
const AIM_EVERY = 8;
/** A spark another shade is on or heading for counts this many reaches farther when picking. */
const CLAIMED = 2;
/** The spatial hash is built before this step's movement: sparks move less than this a step, px. */
const MOVED = 4;
/** Slots in the bin of shades in a fight, for spare sparks to find them (a power of 2). */
const BIN = 64;
/** Slots in the mask of cells near a shade in a fight (a power of 2). */
const MASK = 4096;
/** Defenders' line (DEC-0140, UI-024): px between shades along it, and between its rows. */
const LINE_GAP = 12;
const ROW_GAP = 10;
/** Duel motion (DEC-0140): how far it presses in and backs off, and circles, of `gloom.duel`. */
const PRESS = 0.4;
const PRESS_FAST = 0.12;
const CIRCLE = 0.35;
/** A raid's shades come onto its planet's ring spread over this much of a turn, rad (PH5.5). */
const RAID_SPREAD = 2.4;

/** A steady number from 0 to 1 for `a`, `b`: the same on every engine (integer hashing). */
export function hash01(a: number, b: number): number {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export class FightRules {
  /** Per spark, this step: the shades locked on it, and those locked on or heading for it. */
  private on = new Uint16Array(0);
  private claims = new Uint16Array(0);
  /** Per spark, this step: the shade it drains, or -1; and how far, for a spare spark. */
  private pick = new Int32Array(0);
  /** Per spark, this step: the light it loses. */
  private loss = new Float32Array(0);
  /** Per spark: whether it is in `touched`, the sparks whose numbers above to put back. */
  private mark = new Uint8Array(0);
  private touched = new Int32Array(0);
  private touchedCount = 0;
  /** The sparks near a point, from the spatial hash. */
  private near = new Int32Array(0);
  /** Per shade slot, this step: the light it loses, and the spare sparks draining it. */
  private readonly drained = new Float32Array(SHADE_ROOM);
  private readonly gang = new Uint8Array(SHADE_ROOM);
  /** The shade slots in use, this step. */
  private readonly active = new Int16Array(SHADE_ROOM);
  private activeCount = 0;
  /** Per shade, defenders: its place in its swarm's line; per swarm, how many are in it. */
  private readonly lineRank = new Int16Array(SHADE_ROOM);
  private readonly lineCount = new Int16Array(SWARM_ROOM);
  /** Per swarm slot, this step: whether any of its shades fought. */
  private readonly fought = new Uint8Array(SWARM_ROOM);
  /** The shades in a fight, binned by `gloom.reach` cells: slot starts, order and each one's cell. */
  private readonly binStart = new Int32Array(BIN + 1);
  private readonly binFill = new Int32Array(BIN);
  private readonly mask = new Uint8Array(MASK);
  private readonly binOrder = new Int16Array(SHADE_ROOM);
  private readonly binX = new Int32Array(SHADE_ROOM);
  private readonly binY = new Int32Array(SHADE_ROOM);

  /** Where a shade wants to be, from `duelAt`. */
  private readonly at = { x: 0, y: 0 };

  constructor(private readonly swarms: SwarmRules) {}

  private fit(capacity: number): void {
    if (this.on.length >= capacity) return;
    this.on = new Uint16Array(capacity);
    this.claims = new Uint16Array(capacity);
    this.pick = new Int32Array(capacity).fill(-1);
    this.loss = new Float32Array(capacity);
    this.mark = new Uint8Array(capacity);
    this.touched = new Int32Array(capacity);
    this.near = new Int32Array(capacity);
  }

  private touch(j: number): void {
    if (this.mark[j] === 1) return;
    this.mark[j] = 1;
    this.touched[this.touchedCount++] = j;
  }

  /** Whether spark `j` can fight: in use, in play and with light. */
  private static fights(state: Readonly<SimState>, j: number): boolean {
    return (
      j >= 0 && j < state.sparkCount && !outOfPlay(state.group[j] ?? 0) && (state.light[j] ?? 0) > 0
    );
  }

  /**
   * The sparks that can fight whose cell is within `r` of (`x`, `y`), written into `near`;
   * returns how many. Distances are not checked: the grid was built before this step's movement.
   */
  private sparksNear(
    state: Readonly<SimState>,
    grid: SpatialGrid,
    x: number,
    y: number,
    r: number,
  ) {
    const cell = grid.cellSize;
    const x0 = Math.floor((x - r) / cell);
    const x1 = Math.floor((x + r) / cell);
    const y0 = Math.floor((y - r) / cell);
    const y1 = Math.floor((y + r) / cell);
    let n = 0;
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const s = grid.slot(cx, cy);
        const end = grid.start[s + 1] ?? 0;
        for (let k = grid.start[s] ?? 0; k < end; k++) {
          const j = grid.order[k] ?? 0;
          if (grid.cellX[j] !== cx || grid.cellY[j] !== cy) continue;
          if (!FightRules.fights(state, j)) continue;
          this.near[n++] = j;
        }
      }
    }
    return n;
  }

  /**
   * The start of a step: the shades out, each lock kept or broken, each aim kept or dropped, and
   * how many shades are on and heading for each spark.
   */
  prepare(state: SimState, tuning: Tuning): void {
    const { shades, swarms } = state.gloom;
    this.fit(state.posX.length);
    this.activeCount = 0;
    for (let i = 0; i < SHADE_ROOM; i++) {
      const s = shades.swarm[i] ?? -1;
      if (s < 0) continue;
      this.active[this.activeCount++] = i;
      // Raids (PH5.5) hunt the sparks defending their planet as hunters do their group.
      const hunting = swarms.kind[s] === SwarmKind.hunt || swarms.kind[s] === SwarmKind.raid;
      const fighting = hunting || swarms.kind[s] === SwarmKind.defend;
      const f = shades.foe[i] ?? -1;
      if (f >= 0) {
        const gone =
          !fighting ||
          !FightRules.fights(state, f) ||
          len(
            (shades.x[i] ?? 0) - (state.posX[f] ?? 0),
            (shades.y[i] ?? 0) - (state.posY[f] ?? 0),
          ) > tuning.gloom.breakAt;
        if (gone) shades.foe[i] = -1;
        else {
          this.touch(f);
          this.on[f] = (this.on[f] ?? 0) + 1;
          this.claims[f] = (this.claims[f] ?? 0) + 1;
        }
      }
      const a = shades.aim[i] ?? -1;
      if (a >= 0) {
        if (!hunting || (shades.foe[i] ?? -1) >= 0 || !FightRules.fights(state, a)) {
          shades.aim[i] = -1;
        } else {
          this.touch(a);
          this.claims[a] = (this.claims[a] ?? 0) + 1;
        }
      }
    }
  }

  /** Shade `i`, hunting and not locked, picks the spark to head for (see the class notes). */
  private aimAt(state: SimState, tuning: Tuning, i: number): void {
    const { shades } = state.gloom;
    const g = tuning.gloom;
    const x = shades.x[i] ?? 0;
    const y = shades.y[i] ?? 0;
    const had = shades.aim[i] ?? -1;
    const n = this.sparksNear(state, state.grid, x, y, g.reach * AIM_REACH);
    let best = -1;
    let bestScore = g.reach * AIM_REACH;
    for (let k = 0; k < n; k++) {
      const j = this.near[k] ?? 0;
      const d = len((state.posX[j] ?? 0) - x, (state.posY[j] ?? 0) - y);
      if (d > g.reach * AIM_REACH) continue;
      // Its own pick doesn't count against it.
      const others = (this.claims[j] ?? 0) - (j === had ? 1 : 0);
      const score = d + CLAIMED * g.reach * others;
      if (score < bestScore || best < 0) {
        bestScore = score;
        best = j;
      }
    }
    if (best === had) return;
    if (had >= 0) this.claims[had] = Math.max(0, (this.claims[had] ?? 0) - 1);
    shades.aim[i] = best;
    if (best >= 0) {
      this.touch(best);
      this.claims[best] = (this.claims[best] ?? 0) + 1;
    }
  }

  /** Moves every shade out (see the class notes), and brings home those at their planet. */
  move(state: SimState, tuning: Tuning, dt: number): void {
    const g = tuning.gloom;
    const { shades, swarms } = state.gloom;
    const t = state.tick / tuning.sim.hz;
    // Each defender's place in its line, in slot order (PH5.4).
    this.lineCount.fill(0);
    for (let a = 0; a < this.activeCount; a++) {
      const i = this.active[a] ?? 0;
      const s = shades.swarm[i] ?? -1;
      if (s < 0 || swarms.kind[s] !== SwarmKind.defend) continue;
      this.lineRank[i] = this.lineCount[s] ?? 0;
      this.lineCount[s] = (this.lineCount[s] ?? 0) + 1;
    }
    for (let a = 0; a < this.activeCount; a++) {
      const i = this.active[a] ?? 0;
      const s = shades.swarm[i] ?? -1;
      if (s < 0) continue;
      const x = shades.x[i] ?? 0;
      const y = shades.y[i] ?? 0;
      let tx = x;
      let ty = y;
      if (swarms.kind[s] === SwarmKind.defend) {
        // A short line, two or three rows deep, off its planet on the attackers' side (DEC-0140).
        const n = this.lineCount[s] ?? 1;
        const k = this.lineRank[i] ?? 0;
        const rows = n > 18 ? 3 : n > 7 ? 2 : 1;
        const cols = Math.ceil(n / rows);
        const col = Math.floor(k / rows);
        const row = k % rows;
        const along = (col - (cols - 1) / 2) * LINE_GAP + (row % 2 === 1 ? LINE_GAP / 2 : 0);
        const pr = swarms.fromR[s] ?? 0;
        const out = Math.max(pr + 6, pr + g.post - row * ROW_GAP);
        const ox = swarms.dx[s] ?? 1;
        const oy = swarms.dy[s] ?? 0;
        tx = (swarms.fromX[s] ?? 0) + ox * out - oy * along;
        ty = (swarms.fromY[s] ?? 0) + oy * out + ox * along;
        const f = shades.foe[i] ?? -1;
        if (f >= 0) {
          // In its place, it leans in to the one it drains and back, and shifts along the line.
          const fx = (state.posX[f] ?? x) - x;
          const fy = (state.posY[f] ?? y) - y;
          const d = len(fx, fy) || 1;
          const pace = 0.3 + 0.35 * hash01(i, 9);
          const phase = hash01(i, 8) * TAU;
          const lean = 2 + 7 * Math.sin(t * pace + phase);
          const slide = 4 * Math.sin(t * pace * 0.8 + phase * 2);
          tx += (fx / d) * Math.min(lean, d) - oy * slide;
          ty += (fy / d) * Math.min(lean, d) + ox * slide;
        }
      } else if (swarms.kind[s] === SwarmKind.raid) {
        // A raid (PH5.5, GLM-37): to its planet; there, at the sparks defending it.
        const f = shades.foe[i] ?? -1;
        const px = swarms.toX[s] ?? 0;
        const py = swarms.toY[s] ?? 0;
        const pr = swarms.toR[s] ?? 0;
        if (f >= 0) {
          this.duelAt(state, tuning, i, f, t);
          tx = this.at.x;
          ty = this.at.y;
        } else {
          const there = len(x - px, y - py) - pr <= g.alert + g.reach * AIM_REACH;
          const turn = (state.tick + i) % AIM_EVERY === 0;
          if (there && (turn || (shades.aim[i] ?? -1) < 0)) this.aimAt(state, tuning, i);
          const aim = shades.aim[i] ?? -1;
          if (aim >= 0) {
            const ax = state.posX[aim] ?? x;
            const ay = state.posY[aim] ?? y;
            const d = len(x - ax, y - ay) || 1;
            tx = ax + ((x - ax) / d) * g.duel;
            ty = ay + ((y - ay) / d) * g.duel;
          } else {
            // Onto its ring, each to its own place on the side it comes from.
            const d = len(x - px, y - py) || 1;
            const a = (hash01(i, 6) - 0.5) * RAID_SPREAD;
            const ca = Math.cos(a);
            const sa = Math.sin(a);
            const ux = (x - px) / d;
            const uy = (y - py) / d;
            const out = pr + RING_GAP;
            tx = px + (ux * ca - uy * sa) * out;
            ty = py + (ux * sa + uy * ca) * out;
          }
        }
      } else if (swarms.kind[s] === SwarmKind.home) {
        if (this.swarms.home(state, i)) {
          this.swarms.rejoin(state, tuning, i);
          continue;
        }
        tx = swarms.fromX[s] ?? x;
        ty = swarms.fromY[s] ?? y;
      } else {
        const f = shades.foe[i] ?? -1;
        if (f < 0) {
          const leader = leaderOf(state, swarms.group[s] ?? -1);
          const lx = state.posX[leader] ?? x;
          const ly = state.posY[leader] ?? y;
          const near = leader >= 0 && len(lx - x, ly - y) <= AIM_NEAR;
          const turn = (state.tick + i) % AIM_EVERY === 0;
          if (near && (turn || (shades.aim[i] ?? -1) < 0)) this.aimAt(state, tuning, i);
          else if (!near && (shades.aim[i] ?? -1) >= 0) {
            const had = shades.aim[i] ?? -1;
            this.claims[had] = Math.max(0, (this.claims[had] ?? 0) - 1);
            shades.aim[i] = -1;
          }
          const aim = shades.aim[i] ?? -1;
          if (aim < 0 && leader >= 0) {
            // Far from any spark: into its group, each to its own spot round the leader.
            const ang = hash01(i, 5) * TAU;
            const r = g.reach * HUNT_SPREAD;
            tx = lx + Math.cos(ang) * r;
            ty = ly + Math.sin(ang) * r;
          } else if (aim >= 0) {
            // Coming to its spark: to a duel's distance from it, on the side it comes from.
            const ax = state.posX[aim] ?? x;
            const ay = state.posY[aim] ?? y;
            const d = len(x - ax, y - ay) || 1;
            tx = ax + ((x - ax) / d) * g.duel;
            ty = ay + ((y - ay) / d) * g.duel;
          }
        } else {
          // In a duel: stand off from the spark, pressing in, backing off, circling a little.
          this.duelAt(state, tuning, i, f, t);
          tx = this.at.x;
          ty = this.at.y;
        }
      }
      let vx = shades.vx[i] ?? 0;
      let vy = shades.vy[i] ?? 0;
      vx += ((tx - x) * g.shadeSpring - vx * g.shadeDamp) * dt;
      vy += ((ty - y) * g.shadeSpring - vy * g.shadeDamp) * dt;
      const v = len(vx, vy);
      // A raid comes slowly, then faster once in its planet's light (PH5.5, GLM-37).
      const top =
        swarms.kind[s] === SwarmKind.raid
          ? Math.min(g.shadeSpeed, RaidRules.speed(state, tuning, s))
          : g.shadeSpeed;
      if (v > top) {
        vx *= top / v;
        vy *= top / v;
      }
      shades.vx[i] = vx;
      shades.vy[i] = vy;
      shades.x[i] = x + vx * dt;
      shades.y[i] = y + vy * dt;
    }
    // A little room between the shades of a swarm, so they don't pile up on one spark.
    const ease = Math.min(1, dt * ROOM_EASE) * 0.5;
    for (let a = 0; a < this.activeCount; a++) {
      const i = this.active[a] ?? 0;
      if ((shades.swarm[i] ?? -1) < 0) continue;
      for (let b = a + 1; b < this.activeCount; b++) {
        const j = this.active[b] ?? 0;
        if (shades.swarm[i] !== shades.swarm[j]) continue;
        const dx = (shades.x[j] ?? 0) - (shades.x[i] ?? 0);
        const dy = (shades.y[j] ?? 0) - (shades.y[i] ?? 0);
        if (dx > ROOM || dx < -ROOM || dy > ROOM || dy < -ROOM) continue;
        const d = len(dx, dy) || 0.01;
        if (d >= ROOM) continue;
        const push = ((ROOM - d) / d) * ease;
        shades.x[i] = (shades.x[i] ?? 0) - dx * push;
        shades.y[i] = (shades.y[i] ?? 0) - dy * push;
        shades.x[j] = (shades.x[j] ?? 0) + dx * push;
        shades.y[j] = (shades.y[j] ?? 0) + dy * push;
      }
    }
  }

  /** Where shade `i`, in a duel with spark `f`, wants to be at `t` s, written into `at`. */
  private duelAt(state: Readonly<SimState>, tuning: Tuning, i: number, f: number, t: number) {
    const g = tuning.gloom;
    const { shades } = state.gloom;
    const x = shades.x[i] ?? 0;
    const y = shades.y[i] ?? 0;
    const fx = state.posX[f] ?? x;
    const fy = state.posY[f] ?? y;
    const d = len(x - fx, y - fy) || 1;
    const pace = 0.3 + 0.35 * hash01(i, 9);
    const phase = hash01(i, 8) * TAU;
    const dd =
      g.duel *
      (1 + PRESS * Math.sin(t * pace + phase) + PRESS_FAST * Math.sin(t * pace * 2.6 + phase * 2));
    const side = CIRCLE * g.duel * Math.sin(t * pace * 0.7 + phase * 3);
    const ux = (x - fx) / d;
    const uy = (y - fy) / d;
    this.at.x = fx + ux * dd - uy * side;
    this.at.y = fy + uy * dd + ux * side;
  }

  private static hash(cx: number, cy: number): number {
    return Math.imul(cx, 73856093) ^ Math.imul(cy, 19349663);
  }

  /**
   * Each spare spark (no shade on it) in play drains the nearest shade in a fight within `reach`
   * that has fewer than `gang` spare sparks on it already, the sparks taken in order. The shades
   * in a fight are binned by `reach` cells first, with a mask of the cells round them: a spark
   * far from every fight is passed over at a glance, and one near looks only at the shades in
   * the cells round it that still have room (a shade leaves the bin once it has `gang`).
   */
  private spares(state: SimState, gang: number, reach: number): void {
    const { shades } = state.gloom;
    const { posX, posY } = state;
    const cell = Math.max(1, reach);
    const { binStart, binFill, binOrder, binX, binY, mask } = this;
    binStart.fill(0);
    mask.fill(0);
    let fighting = 0;
    for (let a = 0; a < this.activeCount; a++) {
      const i = this.active[a] ?? 0;
      if ((shades.foe[i] ?? -1) < 0) continue;
      const cx = Math.floor((shades.x[i] ?? 0) / cell);
      const cy = Math.floor((shades.y[i] ?? 0) / cell);
      binX[i] = cx;
      binY[i] = cy;
      const b = (FightRules.hash(cx, cy) & (BIN - 1)) + 1;
      binStart[b] = (binStart[b] ?? 0) + 1;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) mask[FightRules.hash(cx + dx, cy + dy) & (MASK - 1)] = 1;
      }
      fighting++;
    }
    if (fighting === 0) return;
    for (let b = 0; b < BIN; b++) binStart[b + 1] = (binStart[b + 1] ?? 0) + (binStart[b] ?? 0);
    binFill.set(binStart.subarray(0, BIN));
    for (let a = 0; a < this.activeCount; a++) {
      const i = this.active[a] ?? 0;
      if ((shades.foe[i] ?? -1) < 0) continue;
      const b = FightRules.hash(binX[i] ?? 0, binY[i] ?? 0) & (BIN - 1);
      const at = binFill[b] ?? 0;
      binFill[b] = at + 1;
      binOrder[at] = i;
    }
    // From here `binFill` is where each slot's shades with room end.
    let room = fighting;
    for (let j = 0; j < state.sparkCount && room > 0; j++) {
      if ((this.on[j] ?? 0) > 0 || (this.pick[j] ?? -1) >= 0) continue;
      const x = posX[j] ?? 0;
      const y = posY[j] ?? 0;
      const cx = Math.floor(x / cell);
      const cy = Math.floor(y / cell);
      if (mask[FightRules.hash(cx, cy) & (MASK - 1)] === 0 || !FightRules.fights(state, j))
        continue;
      let best = -1;
      let bestK = -1;
      let bestB = -1;
      let bestD = reach;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const b = FightRules.hash(cx + dx, cy + dy) & (BIN - 1);
          const end = binFill[b] ?? 0;
          for (let k = binStart[b] ?? 0; k < end; k++) {
            const i = binOrder[k] ?? 0;
            if (binX[i] !== cx + dx || binY[i] !== cy + dy) continue;
            const d = len((shades.x[i] ?? 0) - x, (shades.y[i] ?? 0) - y);
            if (d <= bestD) {
              bestD = d;
              best = i;
              bestK = k;
              bestB = b;
            }
          }
        }
      }
      if (best < 0) continue;
      this.touch(j);
      this.pick[j] = best;
      const n = (this.gang[best] ?? 0) + 1;
      this.gang[best] = n;
      if (n < gang) continue;
      // Full: out of the bin, swapped with the last of its slot that has room.
      const last = (binFill[bestB] ?? 0) - 1;
      binOrder[bestK] = binOrder[last] ?? 0;
      binOrder[last] = best;
      binFill[bestB] = last;
      room--;
    }
  }

  /** Locks, drains both ways, puts out shades with no light left and lists the duels. */
  fight(state: SimState, ctx: StepContext): void {
    const g = ctx.tuning.gloom;
    const dt = ctx.dt;
    const { shades, swarms, duels } = state.gloom;
    const { grid, posX, posY } = state;
    const reach = g.reach;
    const search = reach + MOVED;
    duels.count = 0;
    this.fought.fill(0);
    this.gang.fill(0);

    // Locking: onto the spark it picked once within reach; with none picked, the nearest in reach.
    for (let a = 0; a < this.activeCount; a++) {
      const i = this.active[a] ?? 0;
      const s = shades.swarm[i] ?? -1;
      const kind = swarms.kind[s];
      const locks = kind === SwarmKind.hunt || kind === SwarmKind.defend || kind === SwarmKind.raid;
      if (s < 0 || !locks) continue;
      if ((shades.foe[i] ?? -1) >= 0) continue;
      const x = shades.x[i] ?? 0;
      const y = shades.y[i] ?? 0;
      let foe = -1;
      const aim = shades.aim[i] ?? -1;
      if (aim >= 0) {
        if (len((posX[aim] ?? 0) - x, (posY[aim] ?? 0) - y) <= reach) foe = aim;
      } else {
        const n = this.sparksNear(state, grid, x, y, search);
        let bestScore = Infinity;
        for (let k = 0; k < n; k++) {
          const j = this.near[k] ?? 0;
          const d = len((posX[j] ?? 0) - x, (posY[j] ?? 0) - y);
          if (d > reach) continue;
          const score = d + reach * (this.on[j] ?? 0);
          if (score < bestScore) {
            bestScore = score;
            foe = j;
          }
        }
      }
      if (foe < 0) continue;
      shades.foe[i] = foe;
      shades.aim[i] = -1;
      this.touch(foe);
      this.on[foe] = (this.on[foe] ?? 0) + 1;
    }

    // Each spark with shades on it drains the first of them back.
    for (let a = 0; a < this.activeCount; a++) {
      const i = this.active[a] ?? 0;
      const f = shades.foe[i] ?? -1;
      if (f >= 0 && (this.pick[f] ?? -1) < 0) this.pick[f] = i;
    }

    // Spare sparks join in: each the nearest shade in a fight within reach with room for one more.
    if (g.gang >= 1) this.spares(state, g.gang, reach);

    // Drains: each shade its spark; each spark the shade it picked.
    const drain = g.drain * dt;
    const back = g.drain * Math.max(0, g.worth) * dt;
    this.drained.fill(0);
    for (let a = 0; a < this.activeCount; a++) {
      const i = this.active[a] ?? 0;
      const f = shades.foe[i] ?? -1;
      const s = shades.swarm[i] ?? -1;
      if (f < 0 || s < 0) continue;
      this.loss[f] = (this.loss[f] ?? 0) + drain;
      this.fought[s] = 1;
    }
    for (let k = 0; k < this.touchedCount; k++) {
      const j = this.touched[k] ?? 0;
      const i = this.pick[j] ?? -1;
      if (i < 0) continue;
      this.drained[i] = (this.drained[i] ?? 0) + back;
    }
    for (let k = 0; k < this.touchedCount; k++) {
      const j = this.touched[k] ?? 0;
      const lost = this.loss[j] ?? 0;
      if (lost > 0) ctx.emit(EventType.LightDelta, j, NO_ID, -lost);
    }
    for (let a = 0; a < this.activeCount; a++) {
      const i = this.active[a] ?? 0;
      const s = shades.swarm[i] ?? -1;
      const lost = this.drained[i] ?? 0;
      if (s < 0 || !(lost > 0)) continue;
      const left = (shades.light[i] ?? 0) - lost;
      if (left > 0) {
        shades.light[i] = left;
        continue;
      }
      // Out: its place stays in the arrays for the renderer's pop.
      shades.light[i] = 0;
      shades.swarm[i] = -1;
      shades.foe[i] = -1;
      shades.aim[i] = -1;
      ctx.emit(EventType.ShadeOut, i, swarms.from[s] ?? NO_ID, 0);
    }

    // The duels, for the beams: each shade and its spark, and each spare spark and its shade.
    for (let a = 0; a < this.activeCount; a++) {
      const i = this.active[a] ?? 0;
      const f = shades.foe[i] ?? -1;
      if (f < 0 || (shades.swarm[i] ?? -1) < 0) continue;
      duels.spark[duels.count] = f;
      duels.shade[duels.count++] = i;
    }
    for (let k = 0; k < this.touchedCount; k++) {
      const j = this.touched[k] ?? 0;
      const i = this.pick[j] ?? -1;
      if (i < 0 || (this.on[j] ?? 0) > 0 || (shades.swarm[i] ?? -1) < 0) continue;
      duels.spark[duels.count] = j;
      duels.shade[duels.count++] = i;
    }

    // A swarm that fought is not calm; one that didn't grows calmer, and in time gives up.
    for (let s = 0; s < SWARM_ROOM; s++) {
      if (swarms.kind[s] === SwarmKind.free) continue;
      swarms.calm[s] = this.fought[s] === 1 ? 0 : (swarms.calm[s] ?? 0) + dt;
    }

    // Put the per-spark numbers back for the next step.
    for (let k = 0; k < this.touchedCount; k++) {
      const j = this.touched[k] ?? 0;
      this.on[j] = 0;
      this.claims[j] = 0;
      this.pick[j] = -1;
      this.loss[j] = 0;
      this.mark[j] = 0;
    }
    this.touchedCount = 0;
  }
}
