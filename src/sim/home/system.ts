import { EventType, NO_ID } from '../events';
import { START_PLANET_ID } from '../rocks';
import {
  GONE,
  GroupKind,
  HomePhase,
  inGroup,
  lightLimit,
  MAX_GROUPS,
  type Home,
  type SimState,
} from '../state';
import type { SimSystem, StepContext } from '../system';
import { len } from '../vec';
import { homeContract } from './contract';
import { homeRoom, ringAngle } from './ring';

/**
 * Sparks put on together set off this many seconds apart, one after another, as a string of
 * lights (UI-019): the look of a group flying down, not a feel number.
 */
const LAND_STAGGER = 0.12;

/**
 * Home (PH4.4, WLD-20, OUT-02, DEC-0119, DEC-0122). Each step, in order:
 *
 * 1. **Commands** on the start planet (any other planet takes no sparks yet):
 *    - `putOn`: up to `count` sparks of the group, never its leader, the
 *      nearest first, as many as it has room for (`homeRoom`), fly down to it: each one `PutOn`,
 *      landing after its distance at `home.landSpeed`, within `home.landMin` to `home.landMax`.
 *    - `takeOff`: up to `count` of its ring's sparks, the newest first, come off from where they
 *      are on the ring (`TakeOff`), and Light is asked to fill each (`LightDelta`).
 * 2. **Landing:** a spark whose flight is over joins the ring (`Landed`).
 * 3. **Settling:** an empty planet with `home.need` on its ring starts settling; the gold ring
 *    closes over `home.settleTime`, and then it is home (`HomeSettled`).
 * 4. **Budding** (OUT-02): while home has room it buds a spark every `home.every` seconds, the
 *    first `home.firstBud` after it was settled (`Budded`), in the place of a spark that went out
 *    or else in the spare room; after `home.budTime` the bud joins the ring (`Landed`).
 *
 * How it scales (DEC-0079): its lists never hold more than `home.holds`; a `putOn` looks at every
 * spark once, and a bud looks for a spark that went out, each only when it happens.
 */
export function createHome(): SimSystem {
  let near = new Int32Array(0);
  let dist = new Float64Array(0);

  /** Up to `count` sparks of group `g` that may go, nearest the planet first, into `near`. */
  const choose = (state: SimState, g: number, x: number, y: number, count: number): number => {
    const { group, groups, posX, posY } = state;
    const n = state.sparkCount;
    if (near.length < n) {
      near = new Int32Array(state.posX.length);
      dist = new Float64Array(state.posX.length);
    }
    const lead = groups.leader[g] ?? -1;
    let m = 0;
    for (let i = 0; i < n; i++) {
      if (group[i] !== g || i === lead) continue;
      near[m] = i;
      dist[m] = len((posX[i] ?? 0) - x, (posY[i] ?? 0) - y);
      m++;
    }
    // The nearest `count`, by selection: `count` is never more than `home.holds`.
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

  return {
    contract: homeContract,
    step(state: SimState, ctx) {
      const { home: tuning, field } = ctx.tuning;
      const r = field.startPlanetRadius;
      if (!(r > 0)) return;
      const home = state.home;
      const cx = field.startPlanetX;
      const cy = field.startPlanetY;
      const { dt } = ctx;
      const tick = state.tick;
      const seconds = tick * dt;

      for (const command of ctx.commands) {
        if (command.t !== 'putOn' && command.t !== 'takeOff') continue;
        if (command.rockId !== START_PLANET_ID) continue;
        if (command.t === 'putOn') {
          const g = command.group;
          if (!Number.isInteger(g) || !inGroup(g) || g >= MAX_GROUPS) continue;
          if (state.groups.kind[g] === GroupKind.free) continue;
          const want = Math.min(Math.floor(command.count), homeRoom(home, tuning));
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
            home.landing.push({ spark: i, x, y, from, to });
            ctx.emit(EventType.PutOn, i, START_PLANET_ID, (to - tick) * dt);
          }
        } else if (command.t === 'takeOff') {
          const want = Math.min(Math.floor(command.count), home.ring.length);
          for (let k = 0; k < want; k++) {
            const n = home.ring.length;
            const i = home.ring.pop();
            if (i === undefined) break;
            ctx.emit(EventType.TakeOff, i, START_PLANET_ID, ringAngle(tuning, n - 1, n, seconds));
            // Off home full, up to the limit (DEC-0132).
            const missing = lightLimit(ctx.tuning) - (state.light[i] ?? 0);
            if (missing > 0) ctx.emit(EventType.LightDelta, i, NO_ID, missing);
          }
        }
      }

      land(home, tick, ctx);

      if (home.phase === HomePhase.empty && home.ring.length >= Math.max(1, tuning.need)) {
        home.phase = HomePhase.settling;
        home.progress = 0;
      }
      if (home.phase === HomePhase.settling) {
        home.progress = Math.min(1, home.progress + dt / Math.max(0.01, tuning.settleTime));
        if (home.progress >= 1) {
          home.phase = HomePhase.home;
          home.settledAt = tick;
          home.next = Math.min(Math.max(0, tuning.firstBud), Math.max(0, tuning.every));
          ctx.emit(EventType.HomeSettled, NO_ID, START_PLANET_ID, 0);
        }
      } else if (home.phase === HomePhase.home) {
        if (homeRoom(home, tuning) > 0) {
          home.next -= dt;
          if (home.next <= 0) {
            home.next = Math.max(dt, tuning.every);
            bud(state, tuning.budTime, ctx);
          }
        } else {
          // Full: the next comes no sooner than a little after room is made.
          home.next = Math.max(home.next, Math.min(tuning.every, tuning.firstBud));
        }
      }
    },
  };
}

/** Sparks whose flight or budding is over join the ring (`Landed`), in the order they came. */
function land(home: Home, tick: number, ctx: StepContext): void {
  let kept = 0;
  for (const l of home.landing) {
    if (l.to <= tick) {
      home.ring.push(l.spark);
      ctx.emit(EventType.Landed, l.spark, START_PLANET_ID, 0);
    } else home.landing[kept++] = l;
  }
  home.landing.length = kept;
  kept = 0;
  for (const b of home.buds) {
    if (b.to <= tick) {
      home.ring.push(b.spark);
      ctx.emit(EventType.Landed, b.spark, START_PLANET_ID, 0);
    } else home.buds[kept++] = b;
  }
  home.buds.length = kept;
}

/**
 * Buds a new spark (Bud, OUT-02): in the place of one that went out, or else the next of the
 * spare room (already `HELD`). None when there is neither.
 */
function bud(state: SimState, budTime: number, ctx: StepContext): void {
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
  state.home.buds.push({
    spark,
    at,
    from: tick,
    to: tick + Math.max(1, Math.round(budTime / ctx.dt)),
  });
  ctx.emit(EventType.Budded, spark, START_PLANET_ID, at);
}

export const homeSystem: SimSystem = createHome();
