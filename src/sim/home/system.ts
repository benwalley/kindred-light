import type { Tuning } from '../../config/tuning';
import { EventType, NO_ID } from '../events';
import { createGloomSite } from '../gloom/sites';
import { GloomStatus, gloomStatus } from '../gloom/status';
import { createRockList, RockField, START_PLANET_ID, START_PLANET_LOOK } from '../rocks';
import { ROCK_LOOK } from '../rings-field';
import {
  createHold,
  GONE,
  GroupKind,
  HeldChoice,
  HomePhase,
  inGroup,
  lightLimit,
  MAX_GROUPS,
  outOfPlay,
  SWARM_ROOM,
  SwarmKind,
  type Home,
  type SimState,
} from '../state';
import type { SimSystem, StepContext } from '../system';
import { len } from '../vec';
import { homeContract } from './contract';
import { holdsOf, ringAngle, roomOn } from './ring';

/**
 * Sparks put on together set off this many seconds apart, one after another, as a string of
 * lights (UI-019): the look of a group flying down, not a feel number.
 */
const LAND_STAGGER = 0.12;

/** A planet you hold or are settling, as this step works on it. */
interface Planet {
  id: number;
  x: number;
  y: number;
  r: number;
  rec: Home;
  limit: number;
}

/**
 * Home (PH4.4, WLD-20, OUT-02, DEC-0119, DEC-0122) and every other planet you hold (PH5.4,
 * DEC-0152), all by the same rules. Each step, in order:
 *
 * 1. **Commands:**
 *    - `putOn`: up to `count` sparks of the group, its leader too (DEC-0133), the
 *      nearest first, as many as it has room for (`homeRoom`, `holdsOf`), fly down to the planet:
 *      each one `PutOn`, landing after its distance at `home.landSpeed`, within `home.landMin` to
 *      `home.landMax`. Home, the start planet, or another planet nobody holds (`gloomStatus`): one
 *      not yet yours is kept in `holds` from the first spark put on it.
 *    - `takeOff`: up to `count` of its ring's sparks, the newest first, come off from where they
 *      are on the ring (`TakeOff`), and Light is asked to fill each (`LightDelta`).
 *    - `held` `take` (GLM-41, DEC-0152): a freed planet whose Held still live there becomes yours
 *      at once, settled, with a third of its Held (at least one) budding on it as new sparks.
 * 2. **Landing:** a spark whose flight is over joins the ring (`Landed`).
 * 3. **Settling:** an empty planet with `home.need` on its ring starts settling; the gold ring
 *    closes over `home.settleTime`, and then it is yours (`HomeSettled`, with the planet's ID).
 * 4. **Budding** (OUT-02): while a planet you hold has room it buds a spark every `home.every`
 *    seconds, the first `home.firstBud` after it was settled (`Budded`), in the place of a spark
 *    that went out or else in the spare room; after `home.budTime` the bud joins the ring.
 * 5. **Letting go:** a planet other than home left empty and unsettled is no longer kept.
 *
 * PH5.5 (GLM-31, GLM-37, GLM-44): first, a planet the Gloom took (`PlanetTaken`) is let go (home
 * is empty again); and before landing, each planet's guards come out to meet a raid at it, or go
 * back down once it is over (`guard`), and a planet under a raid buds nothing.
 *
 * How it scales (DEC-0079): each planet's lists never hold more than its limit; a step looks at
 * the planets you hold (a few numbers each, so it grows with what you hold, never with the world
 * or play time); a `putOn` looks at every spark once, and a bud looks for a spark that went out,
 * each only when it happens.
 */
export function createHome(): SimSystem {
  let near = new Int32Array(0);
  let dist = new Float64Array(0);
  const field = new RockField();
  const found = createRockList(8);
  const site = createGloomSite();
  const work: Planet = { id: 0, x: 0, y: 0, r: 0, rec: null as unknown as Home, limit: 0 };

  /** Up to `count` sparks of group `g` that may go, nearest the planet first, into `near`. */
  const choose = (state: SimState, g: number, x: number, y: number, count: number): number => {
    const { group, posX, posY } = state;
    const n = state.sparkCount;
    if (near.length < n) {
      near = new Int32Array(state.posX.length);
      dist = new Float64Array(state.posX.length);
    }
    let m = 0;
    for (let i = 0; i < n; i++) {
      if (group[i] !== g) continue;
      near[m] = i;
      dist[m] = len((posX[i] ?? 0) - x, (posY[i] ?? 0) - y);
      m++;
    }
    // The nearest `count`, by selection: `count` is never more than a planet holds.
    const want = Math.min(count, m);
    for (let a = 0; a < want; a++) {
      let best = a;
      for (let b = a + 1; b < m; b++) if ((dist[b] ?? 0) < (dist[best] ?? 0)) best = b;
      const di = dist[a] ?? 0;
      const ni = near[a] ?? 0;
      dist[a] = dist[best] ?? 0;
      near[a] = near[best] ?? 0;
      dist[best] = di;
      near[best] = ni;
    }
    return want;
  };

  /**
   * Planet `id` as this step works on it, written into `work`: home, one you hold, or (when
   * `claim`) one nobody holds at about (`x`, `y`), kept from now on. False if there is none.
   */
  const planet = (
    state: SimState,
    tuning: Tuning,
    id: number,
    x: number | undefined,
    y: number | undefined,
    claim: 'none' | 'free' | 'held',
  ): boolean => {
    const { field: f, home: ht } = tuning;
    if (id === START_PLANET_ID) {
      if (!(f.startPlanetRadius > 0)) return false;
      // Taken by the Gloom (PH5.5), home is its until freed: nothing goes on it.
      if (claim !== 'none') {
        const status = gloomStatus(
          state.seed,
          tuning,
          state.gloom,
          state.tick,
          id,
          f.startPlanetX,
          f.startPlanetY,
          f.startPlanetRadius,
          START_PLANET_LOOK,
          site,
        );
        if (status !== GloomStatus.free) return false;
      }
      work.id = id;
      work.x = f.startPlanetX;
      work.y = f.startPlanetY;
      work.r = f.startPlanetRadius;
      work.rec = state.home;
      work.limit = Math.round(ht.holds);
      return true;
    }
    const kept = state.holds.get(id);
    if (kept) {
      work.id = id;
      work.x = kept.x;
      work.y = kept.y;
      work.r = kept.r;
      work.rec = kept;
      work.limit = holdsOf(ht, f, kept.r);
      return claim !== 'held';
    }
    if (claim === 'none' || x === undefined || y === undefined) return false;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
    field.gather(state.seed, f, x, y, x, y, 1, 0, found);
    for (let k = 0; k < found.count; k++) {
      if (found.id[k] !== id) continue;
      const look = found.look[k] ?? 0;
      if (look === ROCK_LOOK) return false;
      const px = found.x[k] ?? 0;
      const py = found.y[k] ?? 0;
      const r = found.r[k] ?? 0;
      const status = gloomStatus(
        state.seed,
        tuning,
        state.gloom,
        state.tick,
        id,
        px,
        py,
        r,
        look,
        site,
      );
      const want = claim === 'held' ? GloomStatus.held : GloomStatus.free;
      if (status !== want) return false;
      if (claim === 'held' && state.gloom.planets.get(id)?.choice === HeldChoice.taken)
        return false;
      const hold = createHold(id, px, py, r);
      state.holds.set(id, hold);
      work.id = id;
      work.x = px;
      work.y = py;
      work.r = r;
      work.rec = hold;
      work.limit = holdsOf(ht, f, r);
      return true;
    }
    return false;
  };

  return {
    contract: homeContract,
    step(state: SimState, ctx) {
      const { home: tuning } = ctx.tuning;
      const { dt } = ctx;
      const tick = state.tick;
      const seconds = tick * dt;

      // Taken by the Gloom (PH5.5, GLM-31, GLM-37): the planet is yours no more.
      const { events } = ctx;
      while (events.next()) {
        if (events.type !== EventType.PlanetTaken) continue;
        if (events.rockId === START_PLANET_ID) lose(state.home);
        else state.holds.delete(events.rockId);
      }

      for (const command of ctx.commands) {
        if (command.t === 'putOn') {
          const g = command.group;
          if (!Number.isInteger(g) || !inGroup(g) || g >= MAX_GROUPS) continue;
          if (state.groups.kind[g] === GroupKind.free) continue;
          if (!planet(state, ctx.tuning, command.rockId, command.x, command.y, 'free')) continue;
          const { rec, x: cx, y: cy, r, id, limit } = work;
          const want = Math.min(Math.floor(command.count), roomOn(rec, limit));
          if (!(want >= 1)) continue;
          const m = choose(state, g, cx, cy, want);
          for (let k = 0; k < m; k++) {
            const i = near[k] ?? 0;
            const x = state.posX[i] ?? 0;
            const y = state.posY[i] ?? 0;
            const surface = Math.max(0, len(x - cx, y - cy) - r - tuning.ringGap);
            const flight = Math.min(
              Math.max(tuning.landMin, surface / Math.max(1, tuning.landSpeed)),
              Math.max(tuning.landMin, tuning.landMax),
            );
            const from = tick + Math.round((k * LAND_STAGGER) / dt);
            const to = from + Math.max(1, Math.round(flight / dt));
            rec.landing.push({ spark: i, x, y, from, to });
            ctx.emit(EventType.PutOn, i, id, (to - tick) * dt);
          }
        } else if (command.t === 'takeOff') {
          if (!planet(state, ctx.tuning, command.rockId, undefined, undefined, 'none')) continue;
          const { rec, id } = work;
          const want = Math.min(Math.floor(command.count), rec.ring.length);
          for (let k = 0; k < want; k++) {
            const n = rec.ring.length;
            const i = rec.ring.pop();
            if (i === undefined) break;
            ctx.emit(EventType.TakeOff, i, id, ringAngle(tuning, n - 1, n, seconds));
            // Off a planet you hold full, up to the limit (DEC-0132).
            const missing = lightLimit(ctx.tuning) - (state.light[i] ?? 0);
            if (missing > 0) ctx.emit(EventType.LightDelta, i, NO_ID, missing);
          }
        } else if (command.t === 'held' && command.choice === 'take') {
          if (!planet(state, ctx.tuning, command.rockId, command.x, command.y, 'held')) continue;
          const { rec, id, limit } = work;
          const joiners = Math.min(limit, Math.max(1, Math.round(site.held / 3)));
          rec.phase = HomePhase.home;
          rec.progress = 1;
          rec.settledAt = tick;
          rec.next = Math.min(Math.max(0, tuning.firstBud), Math.max(0, tuning.every));
          // They swell on its surface and join its ring, as buds do (Groups keeps them `HELD`).
          for (let k = 0; k < joiners; k++)
            bud(state, rec, id, tuning.budTime * (1 + k * 0.15), ctx);
          ctx.emit(EventType.HomeSettled, NO_ID, id, 0);
        }
      }

      if (planet(state, ctx.tuning, START_PLANET_ID, undefined, undefined, 'none')) {
        guard(state, ctx, work);
        tend(state, ctx, work);
      }
      for (const hold of state.holds.values()) {
        work.id = hold.id;
        work.x = hold.x;
        work.y = hold.y;
        work.r = hold.r;
        work.rec = hold;
        work.limit = holdsOf(tuning, ctx.tuning.field, hold.r);
        guard(state, ctx, work);
        tend(state, ctx, work);
      }
      for (const [id, hold] of state.holds) {
        const idle =
          hold.phase === HomePhase.empty &&
          hold.ring.length === 0 &&
          hold.landing.length === 0 &&
          hold.buds.length === 0 &&
          hold.guards.length === 0;
        if (idle) state.holds.delete(id);
      }
    },
  };
}

/** Home's record as the Gloom leaves it, once it is taken (PH5.5): empty, nothing on it. */
function lose(rec: Home): void {
  rec.phase = HomePhase.empty;
  rec.progress = 0;
  rec.settledAt = -1;
  rec.next = 0;
  rec.ring.length = 0;
  rec.landing.length = 0;
  rec.buds.length = 0;
  rec.guards.length = 0;
}

/** The raid slot at planet `id` within `gloom.alert` of it, or -1 (PH5.5). */
function raidAt(state: Readonly<SimState>, id: number): number {
  const { swarms } = state.gloom;
  for (let s = 0; s < SWARM_ROOM; s++) {
    if (swarms.kind[s] === SwarmKind.raid && swarms.to[s] === id && swarms.near[s] === 1) return s;
  }
  return -1;
}

/**
 * Guards (PH5.5, GLM-37, GLM-44): with a raid at the planet and none of its guards out, every
 * spark on its ring comes off (`TakeOff`, filled as any taken off, DEC-0132) and out to meet it
 * as a new group on the raid's side (`Guarding`). With the raid gone, those still in play within
 * `gloom.alert` of it fly back down (`PutOn`), as many as it has room for. A planet you are
 * settling keeps its sparks on it: they guard it by being there.
 */
function guard(state: SimState, ctx: StepContext, p: Planet): void {
  const { rec, id } = p;
  const g = ctx.tuning.gloom;
  const ht = ctx.tuning.home;
  const tick = state.tick;
  let out = 0;
  let kept = 0;
  for (const i of rec.guards) {
    const grp = state.group[i] ?? GONE;
    if (outOfPlay(grp)) continue;
    rec.guards[kept++] = i;
    out++;
  }
  rec.guards.length = kept;
  const s = raidAt(state, id);
  if (s >= 0) {
    if (out > 0 || rec.ring.length === 0 || rec.phase !== HomePhase.home) return;
    const seconds = tick * ctx.dt;
    const n = rec.ring.length;
    for (let k = n - 1; k >= 0; k--) {
      const i = rec.ring.pop();
      if (i === undefined) break;
      ctx.emit(EventType.TakeOff, i, id, ringAngle(ht, k, n, seconds));
      const missing = lightLimit(ctx.tuning) - (state.light[i] ?? 0);
      if (missing > 0) ctx.emit(EventType.LightDelta, i, NO_ID, missing);
      rec.guards.push(i);
    }
    const way = Math.atan2(state.gloom.swarms.dy[s] ?? 0, state.gloom.swarms.dx[s] ?? 1);
    ctx.emit(EventType.Guarding, n, id, way);
    return;
  }
  if (rec.guards.length === 0) return;
  // The raid is over: back down, those still near.
  const reach = p.r + g.alert;
  let k = 0;
  for (const i of rec.guards) {
    if (roomOn(rec, p.limit) <= 0) break;
    const x = state.posX[i] ?? 0;
    const y = state.posY[i] ?? 0;
    const d = len(x - p.x, y - p.y);
    if (d > reach) continue;
    const surface = Math.max(0, d - p.r - ht.ringGap);
    const flight = Math.min(
      Math.max(ht.landMin, surface / Math.max(1, ht.landSpeed)),
      Math.max(ht.landMin, ht.landMax),
    );
    const from = tick + Math.round((k * LAND_STAGGER) / ctx.dt);
    const to = from + Math.max(1, Math.round(flight / ctx.dt));
    rec.landing.push({ spark: i, x, y, from, to });
    ctx.emit(EventType.PutOn, i, id, (to - tick) * ctx.dt);
    k++;
  }
  rec.guards.length = 0;
}

/** Landing, settling and budding on one planet (rules 2 to 4). */
function tend(state: SimState, ctx: StepContext, p: Planet): void {
  const tuning = ctx.tuning.home;
  const { dt } = ctx;
  const { rec } = p;
  land(rec, p.id, state.tick, ctx);
  if (rec.phase === HomePhase.empty && rec.ring.length >= Math.max(1, tuning.need)) {
    rec.phase = HomePhase.settling;
    rec.progress = 0;
  }
  if (rec.phase === HomePhase.settling) {
    rec.progress = Math.min(1, rec.progress + dt / Math.max(0.01, tuning.settleTime));
    if (rec.progress >= 1) {
      rec.phase = HomePhase.home;
      rec.settledAt = state.tick;
      rec.next = Math.min(Math.max(0, tuning.firstBud), Math.max(0, tuning.every));
      ctx.emit(EventType.HomeSettled, NO_ID, p.id, 0);
    }
  } else if (rec.phase === HomePhase.home) {
    // Under a raid it makes nothing: the Gloom smothers it (PH5.5).
    if (raidAt(state, p.id) >= 0) {
      rec.next = Math.max(rec.next, Math.min(tuning.every, tuning.firstBud));
    } else if (roomOn(rec, p.limit) > 0) {
      rec.next -= dt;
      if (rec.next <= 0) {
        rec.next = Math.max(dt, tuning.every);
        bud(state, rec, p.id, tuning.budTime, ctx);
      }
    } else {
      // Full: the next comes no sooner than a little after room is made.
      rec.next = Math.max(rec.next, Math.min(tuning.every, tuning.firstBud));
    }
  }
}

/** Sparks whose flight or budding is over join the ring (`Landed`), in the order they came. */
function land(rec: Home, id: number, tick: number, ctx: StepContext): void {
  let kept = 0;
  for (const l of rec.landing) {
    if (l.to <= tick) {
      rec.ring.push(l.spark);
      ctx.emit(EventType.Landed, l.spark, id, 0);
    } else rec.landing[kept++] = l;
  }
  rec.landing.length = kept;
  kept = 0;
  for (const b of rec.buds) {
    if (b.to <= tick) {
      rec.ring.push(b.spark);
      ctx.emit(EventType.Landed, b.spark, id, 0);
    } else rec.buds[kept++] = b;
  }
  rec.buds.length = kept;
}

/**
 * Buds a new spark (Bud, OUT-02): in the place of one that went out, or else the next of the
 * spare room (already `HELD`). None when there is neither.
 */
function bud(state: SimState, rec: Home, id: number, budTime: number, ctx: StepContext): void {
  let spark = -1;
  for (let i = 0; i < state.sparkCount; i++) {
    if (state.group[i] === GONE) {
      spark = i;
      break;
    }
  }
  if (spark < 0) {
    if (state.sparkCount >= state.posX.length) return;
    spark = state.sparkCount;
    state.sparkCount++;
  }
  const tick = state.tick;
  // Where on the surface it swells: a steady number from the seed, the tick and the spark.
  let h = Math.imul(state.seed ^ 0x2545f491, 0x9e3779b1) ^ Math.imul(tick, 0x85ebca77) ^ spark;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h ^= h >>> 12;
  const at = (h >>> 0) / 4294967296;
  rec.buds.push({
    spark,
    at,
    from: tick,
    to: tick + Math.max(1, Math.round(budTime / ctx.dt)),
  });
  ctx.emit(EventType.Budded, spark, id, at);
}

export const homeSystem: SimSystem = createHome();
