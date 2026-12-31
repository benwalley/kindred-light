import type { Tuning } from '../../config/tuning';
import { EventType, NO_ID } from '../events';
import { hashName, RngStream } from '../rng';
import { createRockList, RockField, START_PLANET_ID } from '../rocks';
import { ROCK_LOOK } from '../rings-field';
import {
  HeldChoice,
  HomePhase,
  MAX_GROUPS,
  outOfPlay,
  SHADE_ROOM,
  SWARM_ROOM,
  SwarmKind,
  type Home,
  type SimState,
} from '../state';
import type { StepContext } from '../system';
import { len } from '../vec';
import { createGloomList, GloomFinder } from './find';
import { createGloomSite, takenSite } from './sites';
import { GloomStatus, gloomStatus } from './status';
import { leaderOf, type SwarmRules } from './swarms';

/**
 * Raids (PH5.5, GLM-31, GLM-37, GLM-38): the Gloom coming for your planets, and taking empty ones.
 *
 * - **Who is raided:** every `gloom.swarmEvery` seconds, each planet you hold (home once it is
 *   yours, and every planet in `holds`) with no raid on it may draw one: a chance of
 *   `gloom.raidChance`, from the nearest Gloom planet within `gloom.raidReach` screens of it with
 *   at least `gloom.swarmMin` shades. It sends `gloom.raidShare` of them, at most
 *   `gloom.raidMax`; at most `gloom.raidCap` raids are out at once. The roll is the seed's, by
 *   tick and planet, so a replay or a loaded save draws the same raids (SIM-02).
 * - **The Gloom spreads** (GLM-31): at the same check, near each of your planets and groups, with
 *   a chance of `gloom.spreadChance`, the nearest Gloom planet within `raidReach` raids the empty
 *   planet nearest it within `gloom.spreadReach` screens: one nobody holds, or one whose Held you
 *   left free or gave light (never home, unless it is yours, and never a rock-field rock).
 * - **Coming in** (fight.ts): a raid drifts toward its planet at `gloom.raidSpeed`; once a shade
 *   is in the planet's light (its surface plus `sight.homeLight`) it slows to `gloom.raidSlow` and
 *   comes `gloom.raidAccel` faster each second, up to `gloom.shadeSpeed` (GLM-37, UI-026): slowly
 *   at first, then faster. At a planet of yours that is the warning (`RaidWarned`).
 * - **At the planet:** within `gloom.alert` of its surface its shades fight the sparks defending
 *   it: its guards, which Home takes off its ring to meet them (GLM-44), and any group of yours
 *   there. With no spark of yours in play within `gloom.alert` of its surface and none on it,
 *   landing or budding, for `gloom.takeTime` seconds, the planet is taken (`PlanetTaken`): it is a
 *   Gloom planet from then on (`GloomPlanet.taken`), holding the raid's shades on its ring, and
 *   Home lets it go and Crystals loses the crystals set in it (OUT-16).
 * - **Over:** a raid with no shades left is over, the planet held (`RaidOver` 0 if it had warned
 *   you); one whose planet is no longer one it can take goes home.
 *
 * How it scales (DEC-0079): the check every `swarmEvery` seconds looks at the planets you hold
 * and your groups (at most `MAX_GROUPS`), each with a look round it for Gloom planets; a step
 * looks at the swarm and shade slots, and for each raid at its planet, the sparks within
 * `gloom.alert` of it through the spatial hash. A raid far from you is the same few shades in the
 * fixed room. Nothing grows with the world's size, the distances or play time, only with the
 * planets you choose to hold.
 */

const NAME = hashName('raid');
const SPREAD = hashName('spread');

/** Home's record of planet `id` if it is yours: home once settling or with sparks, or a hold. */
export function yourPlanet(state: Readonly<SimState>, id: number): Readonly<Home> | undefined {
  if (id === START_PLANET_ID) {
    const h = state.home;
    const used =
      h.phase !== HomePhase.empty || h.ring.length > 0 || h.landing.length > 0 || h.buds.length > 0;
    return used ? h : undefined;
  }
  return state.holds.get(id);
}

export class RaidRules {
  private readonly finder = new GloomFinder();
  private readonly found = createGloomList(16);
  private readonly rng = new RngStream();
  private readonly field = new RockField();
  private readonly rocks = createRockList(32);
  private readonly site = createGloomSite();
  /** Per swarm slot, this step: its shades. */
  private readonly members = new Int16Array(SWARM_ROOM);
  /** Per swarm slot, this step: where its shades are, summed, for the way to them. */
  private readonly sumX = new Float64Array(SWARM_ROOM);
  private readonly sumY = new Float64Array(SWARM_ROOM);

  constructor(private readonly swarms: SwarmRules) {}

  /** Raids out, and whether one goes for planet `id`. */
  private raids(state: Readonly<SimState>, id = -1): number {
    const { kind, to } = state.gloom.swarms;
    let n = 0;
    for (let s = 0; s < SWARM_ROOM; s++) {
      if (kind[s] !== SwarmKind.raid) continue;
      if (id < 0 || to[s] === id) n++;
    }
    return n;
  }

  /**
   * Whether planet `id` (with `look`, at `x`, `y`, radius `r`) is one a raid can take: yours, or
   * nobody's (not home), or its Held's once you left them free or gave them light (GLM-31).
   */
  private takeable(
    state: Readonly<SimState>,
    tuning: Tuning,
    id: number,
    x: number,
    y: number,
    r: number,
    look: number,
  ): boolean {
    if (look === ROCK_LOOK) return false;
    if (yourPlanet(state, id)) return true;
    if (id === START_PLANET_ID) return false;
    const { seed, gloom, tick } = state;
    const status = gloomStatus(seed, tuning, gloom, tick, id, x, y, r, look, this.site);
    if (status === GloomStatus.free) return true;
    if (status !== GloomStatus.held) return false;
    const choice = gloom.planets.get(id)?.choice;
    return choice === HeldChoice.left || choice === HeldChoice.given;
  }

  /** The check every `gloom.swarmEvery` seconds: raids on your planets, and the Gloom spreading. */
  consider(state: SimState, ctx: StepContext): void {
    const { tuning } = ctx;
    const { field: f } = tuning;
    // Raids on your planets (GLM-37).
    if (yourPlanet(state, START_PLANET_ID) && f.startPlanetRadius > 0)
      this.raidOn(state, ctx, START_PLANET_ID, f.startPlanetX, f.startPlanetY, f.startPlanetRadius);
    for (const hold of state.holds.values())
      this.raidOn(state, ctx, hold.id, hold.x, hold.y, hold.r);
    // The Gloom spreads to empty planets near you (GLM-31): one roll for each of your planets and
    // groups.
    let place = 0;
    if (yourPlanet(state, START_PLANET_ID) && f.startPlanetRadius > 0)
      this.spreadFrom(state, ctx, f.startPlanetX, f.startPlanetY, ++place);
    for (const hold of state.holds.values()) this.spreadFrom(state, ctx, hold.x, hold.y, ++place);
    for (let group = 0; group < MAX_GROUPS; group++) {
      place++;
      const leader = leaderOf(state, group);
      if (leader >= 0)
        this.spreadFrom(state, ctx, state.posX[leader] ?? 0, state.posY[leader] ?? 0, place);
    }
  }

  /** Whether another raid may set out now (`gloom.raidCap`). */
  private room(state: Readonly<SimState>, tuning: Tuning): boolean {
    const cap = Math.min(SWARM_ROOM, Math.max(0, Math.round(tuning.gloom.raidCap)));
    return this.raids(state) < cap;
  }

  /** Planet `id` of yours may draw a raid from the nearest Gloom planet within reach. */
  private raidOn(state: SimState, ctx: StepContext, id: number, x: number, y: number, r: number) {
    const { tuning } = ctx;
    const g = tuning.gloom;
    if (!this.room(state, tuning) || this.raids(state, id) > 0) return;
    this.rng.reset(state.seed, NAME, state.tick, id | 0);
    if (!(this.rng.next() < g.raidChance)) return;
    const reach = g.raidReach * Math.max(1, tuning.field.screen) + r;
    this.finder.nearest(state.seed, tuning, state.gloom, state.tick, x, y, reach, this.found);
    if (this.found.count === 0 || (this.found.shades[0] ?? 0) < g.swarmMin) return;
    this.launch(state, ctx, id, x, y, r, this.size(tuning, this.found.shades[0] ?? 0));
  }

  /**
   * Place number `place` (one of your planets or groups, at `x`, `y`) may see the Gloom spread:
   * the nearest Gloom planet within reach raids the empty planet nearest it (GLM-31).
   */
  private spreadFrom(state: SimState, ctx: StepContext, x: number, y: number, place: number) {
    const { tuning } = ctx;
    const g = tuning.gloom;
    if (!this.room(state, tuning)) return;
    this.rng.reset(state.seed, SPREAD, state.tick, place);
    if (!(this.rng.next() < g.spreadChance)) return;
    const screen = Math.max(1, tuning.field.screen);
    const reach = g.raidReach * screen;
    this.finder.nearest(state.seed, tuning, state.gloom, state.tick, x, y, reach, this.found);
    if (this.found.count === 0 || (this.found.shades[0] ?? 0) < g.swarmMin) return;
    const gx = this.found.x[0] ?? 0;
    const gy = this.found.y[0] ?? 0;
    const gid = this.found.id[0] ?? 0;
    const shades = this.found.shades[0] ?? 0;
    const far = g.spreadReach * screen;
    const rocks = this.field.gather(
      state.seed,
      tuning.field,
      gx - far,
      gy - far,
      gx + far,
      gy + far,
      0,
      0,
      this.rocks,
    );
    let best = -1;
    let bestD = far;
    for (let k = 0; k < rocks.count; k++) {
      const id = rocks.id[k] ?? 0;
      if (id === gid || yourPlanet(state, id) || this.raids(state, id) > 0) continue;
      const px = rocks.x[k] ?? 0;
      const py = rocks.y[k] ?? 0;
      const pr = rocks.r[k] ?? 0;
      const d = len(px - gx, py - gy) - pr;
      if (d >= bestD) continue;
      if (!this.takeable(state, tuning, id, px, py, pr, rocks.look[k] ?? 0)) continue;
      best = k;
      bestD = d;
    }
    if (best < 0) return;
    this.launch(
      state,
      ctx,
      rocks.id[best] ?? 0,
      rocks.x[best] ?? 0,
      rocks.y[best] ?? 0,
      rocks.r[best] ?? 0,
      this.size(tuning, shades),
    );
  }

  /** How many shades a raid takes from a Gloom planet holding `shades`. */
  private size(tuning: Tuning, shades: number): number {
    const g = tuning.gloom;
    return Math.min(
      shades,
      Math.max(g.swarmMin, Math.min(g.raidMax, Math.round(shades * g.raidShare))),
    );
  }

  /**
   * `debugRaid`: the planet you hold nearest (`x`, `y`) (home first, if it is yours) draws a raid
   * of `gloom.raidMax` shades from the Gloom planet nearest it within `gloom.debugReach` screens,
   * whatever the chance and cap.
   */
  debug(state: SimState, ctx: StepContext, x: number, y: number): void {
    const { tuning } = ctx;
    const f = tuning.field;
    let id = -1;
    let px = 0;
    let py = 0;
    let pr = 0;
    let bestD = Infinity;
    const consider = (pid: number, cx: number, cy: number, r: number): void => {
      const d = len(cx - x, cy - y);
      if (d < bestD && this.raids(state, pid) === 0) {
        bestD = d;
        id = pid;
        px = cx;
        py = cy;
        pr = r;
      }
    };
    if (yourPlanet(state, START_PLANET_ID) && f.startPlanetRadius > 0)
      consider(START_PLANET_ID, f.startPlanetX, f.startPlanetY, f.startPlanetRadius);
    for (const hold of state.holds.values()) consider(hold.id, hold.x, hold.y, hold.r);
    if (id < 0) return;
    const reach = Math.max(1, tuning.gloom.debugReach) * Math.max(1, f.screen);
    this.finder.nearest(state.seed, tuning, state.gloom, state.tick, px, py, reach, this.found);
    if (this.found.count === 0) return;
    const n = Math.min(this.found.shades[0] ?? 0, Math.max(1, Math.round(tuning.gloom.raidMax)));
    if (n > 0) this.launch(state, ctx, id, px, py, pr, n);
  }

  /** The Gloom planet in `found[0]` sends `n` of its shades to raid planet `id`. */
  private launch(
    state: SimState,
    ctx: StepContext,
    id: number,
    x: number,
    y: number,
    r: number,
    n: number,
  ): void {
    const { swarms, planets } = state.gloom;
    const found = this.found;
    let s = 0;
    while (s < SWARM_ROOM && swarms.kind[s] !== SwarmKind.free) s++;
    if (s === SWARM_ROOM || n < 1) return;
    const from = found.id[0] ?? 0;
    const fx = found.x[0] ?? 0;
    const fy = found.y[0] ?? 0;
    swarms.kind[s] = SwarmKind.raid;
    swarms.from[s] = from;
    swarms.fromX[s] = fx;
    swarms.fromY[s] = fy;
    swarms.fromR[s] = found.r[0] ?? 0;
    swarms.limit[s] = found.limit[0] ?? 0;
    swarms.group[s] = -1;
    swarms.calm[s] = 0;
    swarms.to[s] = id;
    swarms.toX[s] = x;
    swarms.toY[s] = y;
    swarms.toR[s] = r;
    swarms.warnedAt[s] = -1;
    swarms.near[s] = 0;
    swarms.took[s] = 0;
    const d = len(x - fx, y - fy) || 1;
    swarms.dx[s] = (fx - x) / d;
    swarms.dy[s] = (fy - y) / d;
    const placed = this.swarms.place(
      state,
      s,
      n,
      found.light[0] ?? 1,
      (x - fx) / d,
      (y - fy) / d,
      ctx.tuning.gloom.raidSpeed,
    );
    if (placed < 1) {
      this.free(state, s);
      return;
    }
    const held = found.shades[0] ?? 0;
    planets.set(from, {
      ...planets.get(from),
      shades: Math.max(0, held - placed),
      since: state.tick,
    });
    ctx.emit(EventType.RaidSent, s, id, placed);
  }

  /** Frees raid slot `s`. */
  private free(state: SimState, s: number): void {
    const { swarms } = state.gloom;
    swarms.kind[s] = SwarmKind.free;
    swarms.group[s] = -1;
    swarms.warnedAt[s] = -1;
    swarms.near[s] = 0;
    swarms.took[s] = 0;
  }

  /** Counts each raid's shades into `members`, with where they are. */
  private tally(state: Readonly<SimState>): void {
    const { shades, swarms } = state.gloom;
    this.members.fill(0);
    this.sumX.fill(0);
    this.sumY.fill(0);
    for (let i = 0; i < SHADE_ROOM; i++) {
      const s = shades.swarm[i] ?? -1;
      if (s < 0 || swarms.kind[s] !== SwarmKind.raid) continue;
      this.members[s] = (this.members[s] ?? 0) + 1;
      this.sumX[s] = (this.sumX[s] ?? 0) + (shades.x[i] ?? 0);
      this.sumY[s] = (this.sumY[s] ?? 0) + (shades.y[i] ?? 0);
    }
  }

  /**
   * Before the shades move: each raid still has a planet it can take (else it goes home); whether
   * it is in the planet's light (the warning) and near it, and the way from the planet to it.
   */
  target(state: SimState, ctx: StepContext): void {
    const { tuning } = ctx;
    const g = tuning.gloom;
    const { swarms, shades } = state.gloom;
    const light = Math.max(0, tuning.sight.homeLight);
    this.tally(state);
    for (let s = 0; s < SWARM_ROOM; s++) {
      if (swarms.kind[s] !== SwarmKind.raid) continue;
      const id = swarms.to[s] ?? 0;
      const x = swarms.toX[s] ?? 0;
      const y = swarms.toY[s] ?? 0;
      const r = swarms.toR[s] ?? 0;
      if (!this.stillTakeable(state, tuning, id, x, y, r)) {
        swarms.kind[s] = SwarmKind.home;
        swarms.near[s] = 0;
        for (let i = 0; i < SHADE_ROOM; i++) {
          if (shades.swarm[i] !== s) continue;
          shades.foe[i] = -1;
          shades.aim[i] = -1;
        }
        continue;
      }
      const m = this.members[s] ?? 0;
      if (m === 0) continue;
      let inLight = false;
      let near = false;
      for (let i = 0; i < SHADE_ROOM; i++) {
        if (shades.swarm[i] !== s) continue;
        const d = len((shades.x[i] ?? 0) - x, (shades.y[i] ?? 0) - y) - r;
        if (d <= light) inLight = true;
        if (d <= g.alert) near = true;
      }
      swarms.near[s] = near ? 1 : 0;
      const cx = (this.sumX[s] ?? 0) / m - x;
      const cy = (this.sumY[s] ?? 0) / m - y;
      const d = len(cx, cy);
      if (d > 1) {
        swarms.dx[s] = cx / d;
        swarms.dy[s] = cy / d;
      }
      if (inLight && (swarms.warnedAt[s] ?? -1) < 0) {
        swarms.warnedAt[s] = state.tick;
        if (yourPlanet(state, id)) ctx.emit(EventType.RaidWarned, NO_ID, id, m);
      }
    }
  }

  /** Whether raid target `id` is still a planet it can take (its look found from the seed). */
  private stillTakeable(
    state: Readonly<SimState>,
    tuning: Tuning,
    id: number,
    x: number,
    y: number,
    r: number,
  ): boolean {
    if (yourPlanet(state, id)) return true;
    if (id === START_PLANET_ID) return false;
    const look = this.lookOf(state, tuning, id, x, y);
    return look >= 0 && this.takeable(state, tuning, id, x, y, r, look);
  }

  /** Planet `id`'s look, from the seeded field at (`x`, `y`), or -1 if it isn't there. */
  private lookOf(state: Readonly<SimState>, tuning: Tuning, id: number, x: number, y: number) {
    const rocks = this.field.gather(state.seed, tuning.field, x, y, x, y, 1, 0, this.rocks);
    for (let k = 0; k < rocks.count; k++) if (rocks.id[k] === id) return rocks.look[k] ?? 0;
    return -1;
  }

  /**
   * After the fight: a raid with no shades left is over; one at a planet with nothing left to
   * defend it for `gloom.takeTime` takes it.
   */
  end(state: SimState, ctx: StepContext): void {
    const { tuning } = ctx;
    const { swarms } = state.gloom;
    this.tally(state);
    for (let s = 0; s < SWARM_ROOM; s++) {
      if (swarms.kind[s] !== SwarmKind.raid) continue;
      const id = swarms.to[s] ?? 0;
      if ((this.members[s] ?? 0) === 0) {
        if ((swarms.warnedAt[s] ?? -1) >= 0 && yourPlanet(state, id))
          ctx.emit(EventType.RaidOver, NO_ID, id, 0);
        this.free(state, s);
        continue;
      }
      if (swarms.near[s] !== 1 || this.defended(state, tuning, s)) {
        swarms.took[s] = 0;
        continue;
      }
      swarms.took[s] = (swarms.took[s] ?? 0) + ctx.dt;
      if ((swarms.took[s] ?? 0) >= Math.max(0, tuning.gloom.takeTime)) this.take(state, ctx, s);
    }
  }

  /**
   * Whether raid `s`'s planet still has a defender: a spark on it, landing or budding, or a spark
   * of yours in play with light within `gloom.alert` of its surface.
   */
  private defended(state: Readonly<SimState>, tuning: Tuning, s: number): boolean {
    const { swarms } = state.gloom;
    const id = swarms.to[s] ?? 0;
    const rec = yourPlanet(state, id);
    if (rec && rec.ring.length + rec.landing.length + rec.buds.length > 0) return true;
    const x = swarms.toX[s] ?? 0;
    const y = swarms.toY[s] ?? 0;
    const reach = (swarms.toR[s] ?? 0) + tuning.gloom.alert;
    const grid = state.grid;
    const cell = Math.max(1, grid.cellSize);
    const x0 = Math.floor((x - reach) / cell);
    const x1 = Math.floor((x + reach) / cell);
    const y0 = Math.floor((y - reach) / cell);
    const y1 = Math.floor((y + reach) / cell);
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const slot = grid.slot(cx, cy);
        const end = grid.start[slot + 1] ?? 0;
        for (let k = grid.start[slot] ?? 0; k < end; k++) {
          const j = grid.order[k] ?? 0;
          if (grid.cellX[j] !== cx || grid.cellY[j] !== cy) continue;
          if (j >= state.sparkCount || outOfPlay(state.group[j] ?? 0)) continue;
          if (!((state.light[j] ?? 0) > 0)) continue;
          if (len((state.posX[j] ?? 0) - x, (state.posY[j] ?? 0) - y) <= reach) return true;
        }
      }
    }
    return false;
  }

  /** Raid `s` takes its planet: a Gloom planet from now on, holding its shades (GLM-31, GLM-37). */
  private take(state: SimState, ctx: StepContext, s: number): void {
    const { tuning } = ctx;
    const { swarms, shades, planets } = state.gloom;
    const id = swarms.to[s] ?? 0;
    const x = swarms.toX[s] ?? 0;
    const y = swarms.toY[s] ?? 0;
    const r = swarms.toR[s] ?? 0;
    const look = this.lookOf(state, tuning, id, x, y);
    takenSite(state.seed, tuning, id, x, y, r, Math.max(0, look), this.site);
    const prev = planets.get(id);
    const m = this.members[s] ?? 0;
    planets.set(id, {
      shades: Math.min(Math.max(1, this.site.limit), m),
      since: state.tick,
      taken: true,
      // The Held you destroyed stay gone (GLM-41).
      ...(prev?.choice === HeldChoice.taken ? { choice: HeldChoice.taken } : {}),
    });
    // Its shades are its ring now.
    for (let i = 0; i < SHADE_ROOM; i++) {
      if (shades.swarm[i] !== s) continue;
      shades.swarm[i] = -1;
      shades.foe[i] = -1;
      shades.aim[i] = -1;
    }
    const yours = yourPlanet(state, id) !== undefined;
    ctx.emit(EventType.PlanetTaken, NO_ID, id, yours ? 1 : 0);
    if (yours && (swarms.warnedAt[s] ?? -1) >= 0) ctx.emit(EventType.RaidOver, NO_ID, id, 1);
    this.free(state, s);
  }

  /** How fast raid `s`'s shades may go now (GLM-37): slowly, and faster once in the light. */
  static speed(state: Readonly<SimState>, tuning: Tuning, s: number): number {
    const g = tuning.gloom;
    const at = state.gloom.swarms.warnedAt[s] ?? -1;
    if (at < 0) return g.raidSpeed;
    const seconds = Math.max(0, state.tick - at) / Math.max(1, tuning.sim.hz);
    return Math.min(Math.max(g.raidSlow, g.shadeSpeed), g.raidSlow + g.raidAccel * seconds);
  }
}
