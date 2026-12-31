import type { Tuning } from '../../config/tuning';
import type { StepContext } from '../system';
import { EventType, NO_ID } from '../events';
import { hashName, RngStream } from '../rng';
import {
  GroupKind,
  HeldChoice,
  MAX_GROUPS,
  outOfPlay,
  SHADE_ROOM,
  SWARM_ROOM,
  SwarmKind,
  type SimState,
} from '../state';
import { len } from '../vec';
import { createGloomList, GloomFinder, type GloomList } from './find';
import { shadesAt } from './sites';

/**
 * Swarms (PH5.3, GLM-35, GLM-38): small swarms that leave a Gloom planet near one of your groups
 * and hunt it, and go back when they give up.
 *
 * - **Who draws them:** every `gloom.swarmEvery` seconds, each group in play may draw one. The
 *   chance is `gloom.swarmChance`, plus `gloom.stayGrow` a minute for as long as the group has
 *   stayed within `gloom.stayNear` of where it stopped, up to `gloom.swarmChanceMax`: the longer
 *   your groups stay in one place, the more come (GLM-35). The roll is the seed's, by tick and
 *   group, so a replay or a loaded save draws the same swarms (SIM-02).
 * - **From where:** the nearest Gloom planet within `gloom.swarmReach` screens of the group's
 *   leader with at least `gloom.swarmMin` shades sends `gloom.swarmShare` of them, at most
 *   `gloom.swarmMax`. They leave its ring on the side facing the group; the planet holds that
 *   many fewer and fills again from play time (GLM-30). Only planets that near your groups ever
 *   send, so the Gloom acts only round you (GLM-38).
 * - **How many:** at most `gloom.swarmCap` swarms out at once, `gloom.swarmEach` after one group.
 * - **Giving up:** a swarm whose group is gone hunts the nearest other group in reach of its
 *   planet, else goes home; so does one none of whose shades has fought for `gloom.giveUp`
 *   seconds, or whose group is past `gloom.leash` screens from its planet. Going home, its shades
 *   fight no more, and each that reaches the planet rejoins its ring.
 *
 * How it scales (DEC-0079): a check every `swarmEvery` seconds looks at each group (at most
 * `MAX_GROUPS`) and the planets near it; a step looks at the swarm slots (`SWARM_ROOM`). Neither
 * grows with the world, the distances or play time.
 */

const NAME = hashName('swarm');
/** Shades leave and rejoin their planet this far above its surface: its ring (GLM-43). */
export const RING_GAP = 6;
/** They leave in a fan this wide either side of the way to the group, rad. */
const FAN = 0.6;
/** A shade going home rejoins the ring within this of it, px. */
const HOME_ARRIVE = 8;

/** The leader of group `g` if it is in use and in play, else -1. */
export function leaderOf(state: Readonly<SimState>, g: number): number {
  if (!(g >= 0 && g < MAX_GROUPS) || state.groups.kind[g] === GroupKind.free) return -1;
  const i = state.groups.leader[g] ?? -1;
  if (!(i >= 0 && i < state.sparkCount) || outOfPlay(state.group[i] ?? 0)) return -1;
  return i;
}

export class SwarmRules {
  private readonly finder = new GloomFinder();
  private readonly found: GloomList = createGloomList(16);
  private readonly rng = new RngStream();
  /** Per swarm slot, this step: its shades, counted by `count`. */
  readonly members = new Int16Array(SWARM_ROOM);

  /** Swarms out hunting or going home (not defending or raiding), and those hunting group `g`. */
  private out(state: Readonly<SimState>, g = -2): number {
    const { kind, group } = state.gloom.swarms;
    let n = 0;
    for (let s = 0; s < SWARM_ROOM; s++) {
      if (kind[s] === SwarmKind.free || kind[s] === SwarmKind.defend) continue;
      // Raids have a cap of their own (PH5.5).
      if (kind[s] === SwarmKind.raid) continue;
      if (g === -2 || (kind[s] === SwarmKind.hunt && group[s] === g)) n++;
    }
    return n;
  }

  /**
   * The check every `gloom.swarmEvery` seconds: how long each group has stayed, and whether a
   * swarm comes for it.
   */
  consider(state: SimState, ctx: StepContext, every: number): void {
    const { tuning } = ctx;
    const g = tuning.gloom;
    const { stay } = state.gloom;
    const screen = Math.max(1, tuning.field.screen);
    for (let group = 0; group < MAX_GROUPS; group++) {
      const leader = leaderOf(state, group);
      if (leader < 0) {
        stay.seconds[group] = 0;
        continue;
      }
      const lx = state.posX[leader] ?? 0;
      const ly = state.posY[leader] ?? 0;
      if (len(lx - (stay.x[group] ?? 0), ly - (stay.y[group] ?? 0)) <= g.stayNear) {
        stay.seconds[group] = (stay.seconds[group] ?? 0) + every;
      } else {
        stay.x[group] = lx;
        stay.y[group] = ly;
        stay.seconds[group] = 0;
      }
      if (this.out(state) >= Math.min(SWARM_ROOM, g.swarmCap)) continue;
      if (this.out(state, group) >= g.swarmEach) continue;
      const chance = Math.min(
        g.swarmChanceMax,
        g.swarmChance + (g.stayGrow * (stay.seconds[group] ?? 0)) / 60,
      );
      this.rng.reset(state.seed, NAME, state.tick, group);
      if (!(this.rng.next() < chance)) continue;
      const found = this.finder.nearest(
        state.seed,
        tuning,
        state.gloom,
        state.tick,
        lx,
        ly,
        g.swarmReach * screen,
        this.found,
      );
      if (found.count === 0) continue;
      const shades = found.shades[0] ?? 0;
      if (shades < g.swarmMin) continue;
      const n = Math.min(
        shades,
        Math.max(g.swarmMin, Math.min(g.swarmMax, Math.round(shades * g.swarmShare))),
      );
      this.launch(state, ctx, group, n);
    }
  }

  /**
   * `debugSwarm`: the Gloom planet nearest (`x`, `y`) within `gloom.debugReach` screens sends
   * `gloom.swarmMax` shades (as many as it holds) after the group you fly, whatever the chance.
   */
  debug(state: SimState, ctx: StepContext, x: number, y: number): void {
    const { tuning } = ctx;
    let group = leaderOf(state, state.led) >= 0 ? state.led : -1;
    for (let g = 0; g < MAX_GROUPS && group < 0; g++) if (leaderOf(state, g) >= 0) group = g;
    if (group < 0) return;
    const reach = Math.max(1, tuning.gloom.debugReach) * Math.max(1, tuning.field.screen);
    const found = this.finder.nearest(
      state.seed,
      tuning,
      state.gloom,
      state.tick,
      x,
      y,
      reach,
      this.found,
    );
    if (found.count === 0) return;
    const n = Math.min(found.shades[0] ?? 0, Math.max(1, Math.round(tuning.gloom.swarmMax)));
    if (n > 0) this.launch(state, ctx, group, n);
  }

  /** The planet in `found[0]` sends `n` of its shades after group `group`. */
  private launch(state: SimState, ctx: StepContext, group: number, n: number): void {
    const { swarms, shades, planets } = state.gloom;
    const found = this.found;
    let s = 0;
    while (s < SWARM_ROOM && swarms.kind[s] !== SwarmKind.free) s++;
    if (s === SWARM_ROOM) return;
    let free = 0;
    for (let i = 0; i < SHADE_ROOM; i++) if ((shades.swarm[i] ?? 0) < 0) free++;
    n = Math.min(n, free);
    if (n < 1) return;
    const id = found.id[0] ?? 0;
    const px = found.x[0] ?? 0;
    const py = found.y[0] ?? 0;
    const pr = found.r[0] ?? 0;
    const limit = found.limit[0] ?? 0;
    const held = found.shades[0] ?? 0;
    swarms.kind[s] = SwarmKind.hunt;
    swarms.from[s] = id;
    swarms.fromX[s] = px;
    swarms.fromY[s] = py;
    swarms.fromR[s] = pr;
    swarms.limit[s] = limit;
    swarms.group[s] = group;
    swarms.calm[s] = 0;
    const leader = leaderOf(state, group);
    const dx = (state.posX[leader] ?? px) - px;
    const dy = (state.posY[leader] ?? py) - py;
    const d = len(dx, dy) || 1;
    const ux = dx / d;
    const uy = dy / d;
    const speed = ctx.tuning.gloom.shadeSpeed;
    const out = pr + RING_GAP;
    let placed = 0;
    for (let i = 0; i < SHADE_ROOM && placed < n; i++) {
      if ((shades.swarm[i] ?? 0) >= 0) continue;
      // Spread over the fan facing the group, evenly, so they leave as a band.
      const a = n > 1 ? FAN * ((2 * placed) / (n - 1) - 1) : 0;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const ox = ux * ca - uy * sa;
      const oy = ux * sa + uy * ca;
      shades.swarm[i] = s;
      shades.x[i] = px + ox * out;
      shades.y[i] = py + oy * out;
      shades.vx[i] = ox * speed * 0.5;
      shades.vy[i] = oy * speed * 0.5;
      shades.light[i] = found.light[0] ?? 1;
      shades.full[i] = found.light[0] ?? 1;
      shades.foe[i] = -1;
      shades.aim[i] = -1;
      placed++;
    }
    planets.set(id, { ...planets.get(id), shades: Math.max(0, held - placed), since: state.tick });
    ctx.emit(EventType.SwarmSent, group, id, placed);
  }

  /**
   * Each swarm's target this step: it keeps hunting its group, takes another in reach of its
   * planet when its group is gone, or goes home (it gave up, or its group went too far).
   */
  target(state: SimState, tuning: Tuning): void {
    const { swarms, shades } = state.gloom;
    const g = tuning.gloom;
    const screen = Math.max(1, tuning.field.screen);
    for (let s = 0; s < SWARM_ROOM; s++) {
      if (swarms.kind[s] !== SwarmKind.hunt) continue;
      const fx = swarms.fromX[s] ?? 0;
      const fy = swarms.fromY[s] ?? 0;
      const fr = swarms.fromR[s] ?? 0;
      let group = swarms.group[s] ?? -1;
      if (leaderOf(state, group) < 0) {
        group = -1;
        let best = g.swarmReach * screen;
        for (let other = 0; other < MAX_GROUPS; other++) {
          const i = leaderOf(state, other);
          if (i < 0) continue;
          const d = len((state.posX[i] ?? 0) - fx, (state.posY[i] ?? 0) - fy) - fr;
          if (d < best) {
            best = d;
            group = other;
          }
        }
        swarms.group[s] = group;
      }
      const leader = leaderOf(state, group);
      const far =
        leader >= 0 &&
        len((state.posX[leader] ?? 0) - fx, (state.posY[leader] ?? 0) - fy) - fr > g.leash * screen;
      if (leader < 0 || far || (swarms.calm[s] ?? 0) > g.giveUp) {
        swarms.kind[s] = SwarmKind.home;
        swarms.group[s] = -1;
        for (let i = 0; i < SHADE_ROOM; i++) {
          if (shades.swarm[i] !== s) continue;
          shades.foe[i] = -1;
          shades.aim[i] = -1;
        }
      }
    }
  }

  /**
   * Defenders (PH5.4, GLM-44, GLM-33): each `Attacking` group gets its planet's defenders (one
   * swarm a planet: a later attacker becomes the one it faces). While the attackers are within
   * `gloom.alert` of its surface, every shade on its ring comes out to meet them, those it makes
   * too, and the line faces them; while they are on their way, it waits. With the attackers gone
   * or turned away the defenders go home. With none left on its ring or out, and the attackers
   * there, the planet is freed (`GloomFreed`).
   */
  defend(state: SimState, ctx: StepContext): void {
    const { tuning, events } = ctx;
    const g = tuning.gloom;
    const { swarms, shades, planets } = state.gloom;
    while (events.next()) {
      if (events.type === EventType.Attacking)
        this.answer(state, ctx, events.sparkId, events.rockId);
    }
    this.tally(state);
    for (let s = 0; s < SWARM_ROOM; s++) {
      if (swarms.kind[s] !== SwarmKind.defend) continue;
      const id = swarms.from[s] ?? 0;
      const px = swarms.fromX[s] ?? 0;
      const py = swarms.fromY[s] ?? 0;
      const pr = swarms.fromR[s] ?? 0;
      const group = swarms.group[s] ?? -1;
      const leader = leaderOf(state, group);
      const lx = state.posX[leader] ?? 0;
      const ly = state.posY[leader] ?? 0;
      const near = leader >= 0 && len(lx - px, ly - py) - pr <= g.alert;
      const kind = group >= 0 && group < MAX_GROUPS ? state.groups.kind[group] : GroupKind.free;
      const heading =
        leader >= 0 &&
        kind === GroupKind.goto &&
        len((state.groups.x[group] ?? 0) - px, (state.groups.y[group] ?? 0) - py) - pr <= g.alert;
      if (!near && !heading) {
        // The attack is over: home, or the slot is free if none came out.
        swarms.group[s] = -1;
        if ((this.members[s] ?? 0) > 0) {
          swarms.kind[s] = SwarmKind.home;
          for (let i = 0; i < SHADE_ROOM; i++) {
            if (shades.swarm[i] !== s) continue;
            shades.foe[i] = -1;
            shades.aim[i] = -1;
          }
        } else swarms.kind[s] = SwarmKind.free;
        continue;
      }
      if (!near) continue;
      // The line turns to face them, easing round.
      const d = len(lx - px, ly - py) || 1;
      const ease = Math.min(1, ctx.dt * 1.5);
      let fx = (swarms.dx[s] ?? 0) + (lx / d - px / d - (swarms.dx[s] ?? 0)) * ease;
      let fy = (swarms.dy[s] ?? 0) + (ly / d - py / d - (swarms.dy[s] ?? 0)) * ease;
      const f = len(fx, fy) || 1;
      fx /= f;
      fy /= f;
      swarms.dx[s] = fx;
      swarms.dy[s] = fy;
      // Every shade on its ring comes out.
      const planet = planets.get(id);
      const limit = swarms.limit[s] ?? 0;
      const ring = shadesAt(planet, limit, state.tick, tuning.sim.hz, g.refill);
      let placed = 0;
      if (ring > 0) {
        const light = this.lightOf(state, tuning, id, px, py);
        placed = this.place(state, s, ring, light, fx, fy, g.shadeSpeed);
        if (placed > 0) {
          planets.set(id, { ...planet, shades: ring - placed, since: state.tick });
          this.members[s] = (this.members[s] ?? 0) + placed;
        }
      }
      if (ring - placed > 0 || (this.members[s] ?? 0) > 0) continue;
      // The last shade is gone: freed (GLM-33).
      const held = this.heldOf(state, tuning, id, px, py);
      planets.set(id, {
        shades: 0,
        since: state.tick,
        freed: true,
        choice: HeldChoice.choose,
        lit: Math.min(1, Math.max(0, g.heldDim)),
        litAt: state.tick,
      });
      swarms.kind[s] = SwarmKind.free;
      swarms.group[s] = -1;
      ctx.emit(EventType.GloomFreed, NO_ID, id, held);
    }
  }

  /** Counts each swarm's shades into `members`. */
  private tally(state: Readonly<SimState>): void {
    const members = this.members;
    members.fill(0);
    const { shades } = state.gloom;
    for (let i = 0; i < SHADE_ROOM; i++) {
      const s = shades.swarm[i] ?? -1;
      if (s >= 0) members[s] = (members[s] ?? 0) + 1;
    }
  }

  /** Group `group` attacks Gloom planet `id`: its defenders' swarm, made or turned to face it. */
  private answer(state: SimState, ctx: StepContext, group: number, id: number): void {
    const { swarms } = state.gloom;
    const g = ctx.tuning.gloom;
    if (leaderOf(state, group) < 0) return;
    for (let s = 0; s < SWARM_ROOM; s++) {
      if (swarms.kind[s] === SwarmKind.defend && swarms.from[s] === id) {
        swarms.group[s] = group;
        return;
      }
    }
    // Where it is: near the point the attackers were sent to.
    const gx = state.groups.x[group] ?? 0;
    const gy = state.groups.y[group] ?? 0;
    const found = this.finder.inBox(
      state.seed,
      ctx.tuning,
      state.gloom,
      state.tick,
      gx - g.alert,
      gy - g.alert,
      gx + g.alert,
      gy + g.alert,
      0,
      this.found,
    );
    let k = 0;
    while (k < found.count && found.id[k] !== id) k++;
    if (k === found.count || found.freed[k] === 1) return;
    let s = 0;
    while (s < SWARM_ROOM && swarms.kind[s] !== SwarmKind.free) s++;
    if (s === SWARM_ROOM) return;
    const px = found.x[k] ?? 0;
    const py = found.y[k] ?? 0;
    swarms.kind[s] = SwarmKind.defend;
    swarms.from[s] = id;
    swarms.fromX[s] = px;
    swarms.fromY[s] = py;
    swarms.fromR[s] = found.r[k] ?? 0;
    swarms.limit[s] = found.limit[k] ?? 0;
    swarms.group[s] = group;
    swarms.calm[s] = 0;
    const d = len(gx - px, gy - py) || 1;
    swarms.dx[s] = (gx - px) / d;
    swarms.dy[s] = (gy - py) / d;
  }

  /** Gloom planet `id`'s shades' light (from the seed), or 1 if it isn't found at (`x`, `y`). */
  private lightOf(state: SimState, tuning: Tuning, id: number, x: number, y: number): number {
    const k = this.lookUp(state, tuning, id, x, y);
    return k < 0 ? 1 : (this.found.light[k] ?? 1);
  }

  /** How many Held Gloom planet `id` keeps (from the seed). */
  private heldOf(state: SimState, tuning: Tuning, id: number, x: number, y: number): number {
    const k = this.lookUp(state, tuning, id, x, y);
    return k < 0 ? 0 : (this.found.held[k] ?? 0);
  }

  private lookUp(state: SimState, tuning: Tuning, id: number, x: number, y: number): number {
    const found = this.finder.inBox(
      state.seed,
      tuning,
      state.gloom,
      state.tick,
      x,
      y,
      x,
      y,
      1,
      this.found,
    );
    for (let k = 0; k < found.count; k++) if (found.id[k] === id) return k;
    return -1;
  }

  /**
   * Up to `n` shades of light `light` leave swarm `s`'s planet's ring, in a fan facing
   * (`ux`, `uy`); returns how many (the shades' room may be full).
   */
  place(
    state: SimState,
    s: number,
    n: number,
    light: number,
    ux: number,
    uy: number,
    speed: number,
  ): number {
    const { swarms, shades } = state.gloom;
    const px = swarms.fromX[s] ?? 0;
    const py = swarms.fromY[s] ?? 0;
    const out = (swarms.fromR[s] ?? 0) + RING_GAP;
    let placed = 0;
    for (let i = 0; i < SHADE_ROOM && placed < n; i++) {
      if ((shades.swarm[i] ?? 0) >= 0) continue;
      const a = n > 1 ? FAN * ((2 * placed) / (n - 1) - 1) : 0;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const ox = ux * ca - uy * sa;
      const oy = ux * sa + uy * ca;
      shades.swarm[i] = s;
      shades.x[i] = px + ox * out;
      shades.y[i] = py + oy * out;
      shades.vx[i] = ox * speed * 0.5;
      shades.vy[i] = oy * speed * 0.5;
      shades.light[i] = light;
      shades.full[i] = light;
      shades.foe[i] = -1;
      shades.aim[i] = -1;
      placed++;
    }
    return placed;
  }

  /**
   * Shade `i`, going home, reached its planet's ring: it rejoins it, the planet holding one more
   * (up to its limit), and its slot is free.
   */
  rejoin(state: SimState, tuning: Tuning, i: number): void {
    const { swarms, shades, planets } = state.gloom;
    const s = shades.swarm[i] ?? -1;
    if (s < 0) return;
    const id = swarms.from[s] ?? 0;
    const limit = swarms.limit[s] ?? 0;
    const planet = planets.get(id);
    const now = shadesAt(planet, limit, state.tick, tuning.sim.hz, tuning.gloom.refill);
    // Its planet freed (PH5.4), it has nowhere to go: it fades there. Back to full, the planet
    // needs no record: it is as the seed made it (DEC-0150).
    // One the Gloom took (PH5.5) keeps its record: without it, it would be nobody's again.
    if (planet?.freed) {
      // Nothing to rejoin.
    } else if (now + 1 >= limit && !planet?.taken) planets.delete(id);
    else planets.set(id, { ...planet, shades: now + 1, since: state.tick });
    shades.swarm[i] = -1;
    shades.foe[i] = -1;
    shades.aim[i] = -1;
  }

  /** Whether shade `i`, going home, is at its planet's ring. */
  home(state: Readonly<SimState>, i: number): boolean {
    const { swarms, shades } = state.gloom;
    const s = shades.swarm[i] ?? -1;
    if (s < 0) return false;
    const d = len(
      (shades.x[i] ?? 0) - (swarms.fromX[s] ?? 0),
      (shades.y[i] ?? 0) - (swarms.fromY[s] ?? 0),
    );
    return d <= (swarms.fromR[s] ?? 0) + RING_GAP + HOME_ARRIVE;
  }

  /** Counts each swarm's shades into `members`, and frees the swarms with none left. */
  count(state: SimState): void {
    const { swarms, shades } = state.gloom;
    const members = this.members;
    members.fill(0);
    for (let i = 0; i < SHADE_ROOM; i++) {
      const s = shades.swarm[i] ?? -1;
      if (s >= 0) members[s] = (members[s] ?? 0) + 1;
    }
    for (let s = 0; s < SWARM_ROOM; s++) {
      // Defenders keep their slot while the attack lasts (`defend` frees it), raids until theirs
      // is over (`RaidRules.end`).
      const kind = swarms.kind[s];
      if (kind === SwarmKind.free || kind === SwarmKind.defend || kind === SwarmKind.raid) continue;
      if ((members[s] ?? 0) > 0) continue;
      swarms.kind[s] = SwarmKind.free;
      swarms.group[s] = -1;
      swarms.calm[s] = 0;
    }
  }
}
