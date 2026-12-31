import { EventType, NO_ID } from '../events';
import { START_PLANET_ID } from '../rocks';
import {
  CRYSTAL_KINDS,
  GroupKind,
  HomePhase,
  inGroup,
  MAX_GROUPS,
  type MiningJob,
  type Miner,
  type SimState,
} from '../state';
import type { SimSystem, StepContext } from '../system';
import { len } from '../vec';
import { sumBoosts } from './boosts';
import { crystalsContract } from './contract';
import { createRockSite, MAX_ROCKS, rockId, RockSites, type RockSite } from './sites';

/** Groups of rocks mined at once, at most: a handful is plenty, and it keeps every list small. */
export const MAX_JOBS = 8;
/** The shortest flight to a rock, s: never an instant jump. */
const LAND_MIN = 0.2;
/** The highest ring a crystal can come from (debug crystals). */
const RING_LIMIT = 9;

/**
 * Crystals (PH4.7, PRG-09, OUT-16, DEC-0127). Each step, in order:
 *
 * 1. **Boosts:** after a crystal is set or lost, or on load, what the set crystals give is added
 *    up again. A planet the Gloom took (`PlanetTaken`, PH5.5) loses every crystal set in it
 *    (OUT-16).
 * 2. **Commands:**
 *    - `mine`: a group of rocks with any left unmined gets a job (one per group of rocks, at most
 *      `MAX_JOBS`), and each named group waits to arrive (a group waits for one job only).
 *    - `setCrystal`: the crystal moves from your stores into the planet, if it is home and settled.
 *    - `debugCrystal`: a crystal goes into your stores.
 * 3. **Arrivals:** a waiting group whose leader is within `crystals.reach` of the rocks' middle
 *    starts mining: all its sparks, its leader too (DEC-0133), leave it (`MineOn`) and are
 *    shared out (rule below). A group that is gone, sent elsewhere, or not there after
 *    `crystals.waitTime`, waits no more.
 * 4. **Mining:** each rock gains `landed / (perRock × mineTime)` a second, `landed` its miners that
 *    have got there. At 1 it is mined out for good (`RockMined`): its crystal, if any, goes into
 *    your stores, and its miners are shared out over the rocks left. With none left, every miner
 *    goes back to its group (`MineOff`) and the job ends; a job with no miners and none on the way
 *    ends too.
 *
 * Sharing out (DEC-0127, UI-021): a rock nobody mines opens while there are `perRock` sparks to
 * spare (or nobody is mining any yet), the rock nearest them first; the rest go one by one to the
 * rock with the fewest miners. So rocks are mined `perRock` at a time, and spares spread over them.
 *
 * How it scales (DEC-0079): a step looks at its few jobs and their miners, which are bounded by
 * the sparks you have; picking a group's sparks looks at every spark once, only when it arrives.
 * Rocks are found by place from the seed; only those mined are kept.
 */
export function createCrystalsSystem(): SimSystem {
  const sites = new RockSites();
  const site: RockSite = createRockSite();
  const landed = new Int32Array(MAX_ROCKS);
  const counts = new Int32Array(MAX_ROCKS);
  const fresh: Miner[] = [];

  return {
    contract: crystalsContract,
    step(state: SimState, ctx: StepContext) {
      const c = state.crystals;
      const ct = ctx.tuning.crystals;
      // A planet the Gloom took loses every crystal set in it, swarm crystals too (OUT-16, PH5.5).
      const { events } = ctx;
      while (events.next()) {
        if (events.type !== EventType.PlanetTaken) continue;
        const kept = c.set.filter((k) => k.planet !== events.rockId);
        if (kept.length === c.set.length) continue;
        c.set.length = 0;
        c.set.push(...kept);
        c.boostsOf = -1;
      }
      if (c.boostsOf !== c.set.length) {
        sumBoosts(c.set, ct, c.boosts);
        c.boostsOf = c.set.length;
      }

      for (const command of ctx.commands) {
        if (command.t === 'mine') mine(state, ctx, command.site, command.groups);
        else if (command.t === 'setCrystal') {
          const { index, rockId: planet } = command;
          if (planet !== START_PLANET_ID || state.home.phase !== HomePhase.home) continue;
          if (!Number.isInteger(index) || index < 0 || index >= c.stores.length) continue;
          const [crystal] = c.stores.splice(index, 1);
          if (!crystal) continue;
          c.set.push({ planet, kind: crystal.kind, ring: crystal.ring });
          sumBoosts(c.set, ct, c.boosts);
          c.boostsOf = c.set.length;
          ctx.emit(EventType.CrystalSet, NO_ID, planet, crystal.kind);
        } else if (command.t === 'debugCrystal') {
          const kind = Math.floor(command.kind);
          const ring = Math.floor(command.ring);
          if (kind >= 0 && kind < CRYSTAL_KINDS && ring >= 1 && ring <= RING_LIMIT) {
            c.stores.push({ kind, ring });
          }
        }
      }

      for (let j = c.jobs.length - 1; j >= 0; j--) {
        const job = c.jobs[j] as MiningJob;
        sites.siteById(state.seed, ctx.tuning, job.site, site);
        arrivals(state, ctx, job);
        mineRocks(state, ctx, job);
        let left = false;
        for (let k = 0; k < site.count; k++) left ||= !c.mined.has(rockId(job.site, k));
        if (!left) {
          for (const m of job.miners) {
            ctx.emit(EventType.MineOff, m.spark, rockId(job.site, m.rock), m.group);
          }
          c.jobs.splice(j, 1);
        } else if (job.miners.length === 0 && job.wait.length === 0) c.jobs.splice(j, 1);
      }
    },
  };

  function mine(state: SimState, ctx: StepContext, id: number, groups: readonly number[]): void {
    const c = state.crystals;
    if (!Number.isInteger(id) || id < 0) return;
    sites.siteById(state.seed, ctx.tuning, id, site);
    if (!site.real || site.count === 0) return;
    let any = false;
    for (let k = 0; k < site.count; k++) any ||= !c.mined.has(rockId(id, k));
    if (!any) return;
    let job = c.jobs.find((x) => x.site === id);
    if (!job) {
      if (c.jobs.length >= MAX_JOBS) return;
      job = {
        site: id,
        wait: [],
        progress: Array.from({ length: site.count }, () => 0),
        miners: [],
      };
      c.jobs.push(job);
    }
    for (const g of groups) {
      if (!Number.isInteger(g) || !inGroup(g) || g >= MAX_GROUPS) continue;
      if (state.groups.kind[g] === GroupKind.free) continue;
      for (const other of c.jobs) other.wait = other.wait.filter((w) => w.group !== g);
      job.wait.push({ group: g, since: state.tick });
    }
  }

  function arrivals(state: SimState, ctx: StepContext, job: MiningJob): void {
    const ct = ctx.tuning.crystals;
    const { groups } = state;
    let kept = 0;
    for (const w of job.wait) {
      const g = w.group;
      const kind = groups.kind[g] ?? GroupKind.free;
      const leader = groups.leader[g] ?? -1;
      let keep = kind !== GroupKind.free && leader >= 0 && leader < state.sparkCount;
      keep &&= (state.tick - w.since) * ctx.dt <= ct.waitTime;
      // Sent elsewhere since: a group sent past the rocks no longer comes to mine.
      if (keep && kind === GroupKind.goto) {
        const far = len((groups.x[g] ?? 0) - site.x, (groups.y[g] ?? 0) - site.y);
        keep = far <= ct.reach + ct.spread;
      }
      if (keep && kind === GroupKind.join) keep = false;
      if (!keep) continue;
      const d = len((state.posX[leader] ?? 0) - site.x, (state.posY[leader] ?? 0) - site.y);
      // The group you fly starts from as far as a tap in Lead reaches (DEC-0128, DEC-0131).
      if (d <= (kind === GroupKind.lead ? Math.max(ct.reach, ct.leadReach) : ct.reach)) {
        fresh.length = 0;
        for (let i = 0; i < state.sparkCount; i++) {
          if (state.group[i] !== g) continue;
          fresh.push({
            spark: i,
            group: g,
            rock: -1,
            x: state.posX[i] ?? 0,
            y: state.posY[i] ?? 0,
            from: 0,
            to: 0,
          });
        }
        share(state, ctx, job, fresh, true);
        continue;
      }
      job.wait[kept++] = w;
    }
    job.wait.length = kept;
  }

  /** Shares `newcomers` out over the rocks left (rule above); `fly` emits `MineOn` for each. */
  function share(
    state: SimState,
    ctx: StepContext,
    job: MiningJob,
    newcomers: Miner[],
    fly: boolean,
  ): void {
    const c = state.crystals;
    const per = Math.max(1, Math.round(ctx.tuning.crystals.perRock));
    counts.fill(0);
    let active = 0;
    for (const m of job.miners) {
      if (c.mined.has(rockId(job.site, m.rock))) continue;
      if ((counts[m.rock] ?? 0) === 0) active++;
      counts[m.rock] = (counts[m.rock] ?? 0) + 1;
    }
    let free = newcomers.slice();
    for (;;) {
      if (free.length === 0 || !(free.length >= per || active === 0)) break;
      // The unopened rock nearest the newcomers' middle.
      let mx = 0;
      let my = 0;
      for (const m of free) {
        mx += m.x;
        my += m.y;
      }
      mx /= free.length;
      my /= free.length;
      let best = -1;
      let bestD = Infinity;
      for (let k = 0; k < site.count; k++) {
        if ((counts[k] ?? 0) > 0 || c.mined.has(rockId(job.site, k))) continue;
        const d = len((site.rx[k] ?? 0) - mx, (site.ry[k] ?? 0) - my);
        if (d < bestD) {
          bestD = d;
          best = k;
        }
      }
      if (best < 0) break;
      const bx = site.rx[best] ?? 0;
      const by = site.ry[best] ?? 0;
      free.sort((a, b) => len(a.x - bx, a.y - by) - len(b.x - bx, b.y - by) || a.spark - b.spark);
      const take = free.slice(0, Math.min(per, free.length));
      free = free.slice(take.length);
      for (const m of take) place(state, ctx, job, m, best, fly);
      counts[best] = take.length;
      active++;
    }
    for (const m of free) {
      let best = -1;
      for (let k = 0; k < site.count; k++) {
        if ((counts[k] ?? 0) === 0 || c.mined.has(rockId(job.site, k))) continue;
        if (best < 0 || (counts[k] ?? 0) < (counts[best] ?? 0)) best = k;
      }
      if (best < 0) break;
      place(state, ctx, job, m, best, fly);
      counts[best] = (counts[best] ?? 0) + 1;
    }
  }

  function place(
    state: SimState,
    ctx: StepContext,
    job: MiningJob,
    m: Miner,
    k: number,
    fly: boolean,
  ): void {
    const ct = ctx.tuning.crystals;
    const rx = site.rx[k] ?? 0;
    const ry = site.ry[k] ?? 0;
    const surface = Math.max(0, len(m.x - rx, m.y - ry) - (site.rr[k] ?? 0));
    const flight = Math.min(
      Math.max(LAND_MIN, surface / Math.max(1, ct.landSpeed)),
      Math.max(LAND_MIN, ct.landMax),
    );
    const miner: Miner = {
      spark: m.spark,
      group: m.group,
      rock: k,
      x: m.x,
      y: m.y,
      from: state.tick,
      to: state.tick + Math.max(1, Math.round(flight / ctx.dt)),
    };
    job.miners.push(miner);
    if (fly) ctx.emit(EventType.MineOn, m.spark, rockId(job.site, k), flight);
  }

  function mineRocks(state: SimState, ctx: StepContext, job: MiningJob): void {
    const c = state.crystals;
    if (job.miners.length === 0) return;
    const ct = ctx.tuning.crystals;
    landed.fill(0);
    for (const m of job.miners) if (m.to <= state.tick) landed[m.rock] = (landed[m.rock] ?? 0) + 1;
    const rate = ctx.dt / (Math.max(1, Math.round(ct.perRock)) * Math.max(0.01, ct.mineTime));
    for (let k = 0; k < site.count; k++) {
      const id = rockId(job.site, k);
      const n = landed[k] ?? 0;
      if (n === 0 || c.mined.has(id)) continue;
      job.progress[k] = (job.progress[k] ?? 0) + rate * n;
      if ((job.progress[k] ?? 0) < 1) continue;
      job.progress[k] = 1;
      c.mined.add(id);
      const kind = site.kind[k] ?? -1;
      if (kind >= 0) c.stores.push({ kind, ring: site.ring });
      ctx.emit(EventType.RockMined, NO_ID, id, kind);
      // Its miners move on, from this rock, to the rocks left.
      const moving: Miner[] = [];
      let kept = 0;
      for (const m of job.miners) {
        if (m.rock === k) moving.push({ ...m, x: site.rx[k] ?? 0, y: site.ry[k] ?? 0 });
        else job.miners[kept++] = m;
      }
      job.miners.length = kept;
      share(state, ctx, job, moving, false);
      // Any left over, with no rock left to go to, stay where they are until the job ends.
      for (const m of moving) if (!job.miners.some((x) => x.spark === m.spark)) job.miners.push(m);
    }
  }
}

export const crystalsSystem: SimSystem = createCrystalsSystem();
