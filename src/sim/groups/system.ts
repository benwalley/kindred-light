import type { Tuning } from '../../config/tuning';
import { flockRadius } from '../plume';
import { clearOfRocks, createRockList, RockField, START_PLANET_ID } from '../rocks';
import { EventType } from '../events';
import {
  GONE,
  GroupKind,
  HELD,
  inGroup,
  LONE,
  MAX_GROUPS,
  outOfPlay,
  type SimState,
} from '../state';
import type { SimSystem, StepContext } from '../system';
import { len } from '../vec';
import { groupsContract } from './contract';
import {
  cleanGroupName,
  GROUP_COLOUR_COUNT,
  mergedName,
  nextGroupColour,
  nextGroupName,
} from './names';
import { pickSpread } from './pick';

/**
 * How wide a group of `followers` sparks round its leader is, px: the look's swarm radius
 * (`orbit` for the `orbits` look, `follow` for the others). Used for gathering and, outside
 * the sim, for tapping a group and placing its marker (UI-007).
 */
export function groupRadius(tuning: Tuning, followers: number): number {
  if (Math.round(tuning.flock.model) === 2) return flockRadius(tuning.orbit, followers);
  const f = tuning.follow;
  return f.radius + f.radiusPerSpark * Math.sqrt(followers + 1);
}

/**
 * Groups (PH1.12, DEC-0068, DEC-0072). Each step, in order:
 *
 * 1. **Counts** each group's sparks; a group with none left frees its slot.
 * 2. **Commands**, in the order given (a command naming a free slot does nothing). No group is
 *    yours (DEC-0131): every command treats every group alike.
 *    - `send`: the group goes to the point at the safe speed (out of Lead, if you were flying
 *      it). A point on or near a planet moves `send.planetClearance` clear of it (DEC-0044).
 *    - `join`: the group is called to group `into`.
 *    - `split`: `count` sparks of the group (never its leader) split off
 *      as a new group, chosen by `pickSpread`, led by the one nearest where it goes. It takes
 *      the next star name and the first colour not in use. With no free slot, nothing happens.
 *    - `merge`: the others fly to the biggest and join it there; it is named after them all.
 *    - `stop`: the group stops where it is, its send or call back cancelled.
 *    - `name`, `colour`: rename or recolour a group.
 *    - `mode` (DEC-0131): `lead` flies group `group` (the one you flew last when it names none
 *      in use): it becomes `led`, of kind `lead`, and the group you flew before, if still in
 *      Lead, holds where it is. `send` stops the group you were flying where it is (`hold`).
 *    - `thrust`: the group you fly is put back in Lead, if a send had taken it out.
 *    - `debugLeave` (debug only, DEC-0093): the `count` sparks of the group you fly nearest a
 *      point are left
 *      behind where they are (rule 4), drifting `group.scatterWait` before any group can take
 *      them back.
 *    - `attack` (PH5.4, GLM-10): the `count` brightest sparks of the group attack planet
 *      `rockId`: with fewer than all, they split off as a new group (never its leader), as a
 *      split does. They go to stand off the planet on the side they come from, `gloom.post` and
 *      `gloom.duel` past its surface and half their width more, facing its defenders' line; the
 *      rest, if not there yet, go to wait behind them, `gloom.alert` / 2 off its surface.
 *      `Attacking` tells the Gloom which group attacks which planet.
 * 3. **Joining** (FLK-86): a group joining another follows that group's leader and becomes
 *    part of it once its own leader is within `group.gatherReach` of the other's edge. If the
 *    other is gone, it stops where it is. Groups never merge on their own (DEC-0072).
 * 4. **Left behind** (FLK-11, FLK-14, DEC-0078): a spark more than `group.leaveDistance` from its
 *    group's leader (never a leader) leaves it and is in no group (`LONE`): Steering slows it to
 *    a stop and it waits there. A waiting spark rejoins the nearest group whose edge comes within
 *    `group.gatherReach` of it, and says so with `Gathered` (the glint when found, UI-012).
 *
 * Home's sparks (PH4.4, DEC-0122), from Home's turn just before:
 * - `PutOn`, `Budded`: the spark is on a planet, flying down to it or budding (`HELD`): out of
 *   play, kept by the planet, until it is taken off.
 * - `TakeOff`, with the `takeOff` command that took them: the sparks join group `into` if it is in
 *   use, or else make a new group going to the command's point (clear of planets, as a send is),
 *   led by the first of them, with the next star name and the first colour not in use. With no
 *   free slot they join the group you fly, if there is one. Integrate sets them off from the ring.
 * - `Guarding` (PH5.5, GLM-44): the sparks Home just took off to meet a raid make a new group
 *   going to stand `gloom.post` and `gloom.duel` off the planet on the raid's side (as attackers
 *   stand off a Gloom planet), with the next star name and colour; with no free slot they wait
 *   on their own (`LONE`). They are a group like any other: you can send them elsewhere.
 *
 * Before all that, this step's news from last step's hits (PH2.2, DEC-0089):
 * - `SparkOut`: the spark is `GONE`, out of play for good (LGT-04), whichever it is (DEC-0131).
 *   If it led a group, the member nearest it leads instead (FLK-85); a group with nobody left
 *   frees its slot, and if it was the group you fly, `led` becomes -1.
 * - `Scattered`: the spark is knocked loose (FLK-12, DEC-0090): it stays in its group but drifts
 *   on its own momentum for `group.scatterWait` seconds (`loose`), with no steering and no
 *   flocking, then flies back to its group like any follower. Knocked too far, past
 *   `group.leaveDistance`, it is left behind as any spark is (rule 4). A group's leader is never
 *   knocked loose.
 */
export function createGroupsSystem(): SimSystem {
  const field = new RockField();
  const near = createRockList(4);
  const point = { x: 0, y: 0 };
  let picked = new Int32Array(0);
  const merging: number[] = [];
  /** Sparks Home took off a planet this step, in the order of its `takeOff` commands. */
  const offs: number[] = [];
  /**
   * Guards Home took off this step (PH5.5): their sparks, and for each planet guarded, its ID,
   * the way to the raid and how many of `guardSparks` are its, in order.
   */
  const guardSparks: number[] = [];
  const guardJobs: number[] = [];
  // Each group's edge plus `group.gatherReach`, px, or -1 for a free slot (DEC-0078).
  const edge = new Float64Array(MAX_GROUPS);
  const names: string[] = [];
  /** The sparks of a group attacking, brightest first (PH5.4). */
  const bright: number[] = [];

  return {
    contract: groupsContract,
    step(state: SimState, ctx) {
      const { group, groups, posX, posY } = state;
      const n = state.sparkCount;
      const { tuning } = ctx;
      if (picked.length < n) picked = new Int32Array(state.posX.length);
      offs.length = 0;
      guardSparks.length = 0;
      guardJobs.length = 0;
      hits(state, ctx, offs, guardSparks, guardJobs);
      count(state);

      /** The point a send aims at: clear of any planet (DEC-0044). */
      const aim = (x: number, y: number): void => {
        const clearance = tuning.send.planetClearance;
        field.gather(state.seed, tuning.field, x, y, x, y, clearance, 0, near);
        clearOfRocks(x, y, near, clearance, point);
      };
      const freeSlot = (): number => {
        for (let g = 0; g < MAX_GROUPS; g++) if (groups.kind[g] === GroupKind.free) return g;
        return -1;
      };
      const inUse = (g: number): boolean =>
        Number.isInteger(g) && g >= 0 && g < MAX_GROUPS && groups.kind[g] !== GroupKind.free;
      /** Group `g` goes to `point`. */
      const goTo = (g: number): void => {
        groups.kind[g] = GroupKind.goto;
        groups.x[g] = point.x;
        groups.y[g] = point.y;
        groups.arrived[g] = 0;
        groups.into[g] = -1;
      };
      /** Splits `c` sparks off group `from` as a new group going to `point`. */
      const split = (from: number, c: number): void => {
        const slot = freeSlot();
        if (slot < 0) return;
        const m = pickSpread(group, state.lateral, n, from, groups.leader[from] ?? -1, c, picked);
        if (m === 0) return;
        let lead = picked[0] ?? 0;
        let best = Infinity;
        for (let k = 0; k < m; k++) {
          const i = picked[k] ?? 0;
          group[i] = slot;
          const d = len((posX[i] ?? 0) - point.x, (posY[i] ?? 0) - point.y);
          if (d < best) {
            best = d;
            lead = i;
          }
        }
        groups.name[slot] = nextGroupName(groups);
        groups.colour[slot] = nextGroupColour(groups, slot);
        groups.leader[slot] = lead;
        groups.size[slot] = m;
        groups.size[from] = (groups.size[from] ?? 0) - m;
        goTo(slot);
      };

      /**
       * Splits the `c` brightest sparks of group `from` (never its leader) off as a new group
       * going to `point`, led by the one nearest it (PH5.4, GLM-10); its slot, or -1.
       */
      const splitBrightest = (from: number, c: number): number => {
        const slot = freeSlot();
        if (slot < 0) return -1;
        const leader = groups.leader[from] ?? -1;
        bright.length = 0;
        for (let i = 0; i < n; i++) if (group[i] === from && i !== leader) bright.push(i);
        const light = state.light;
        bright.sort((a, b) => (light[b] ?? 0) - (light[a] ?? 0) || a - b);
        const m = Math.min(c, bright.length);
        if (m === 0) return -1;
        let lead = bright[0] ?? 0;
        let best = Infinity;
        for (let k = 0; k < m; k++) {
          const i = bright[k] ?? 0;
          group[i] = slot;
          const dd = len((posX[i] ?? 0) - point.x, (posY[i] ?? 0) - point.y);
          if (dd < best) {
            best = dd;
            lead = i;
          }
        }
        groups.name[slot] = nextGroupName(groups);
        groups.colour[slot] = nextGroupColour(groups, slot);
        groups.leader[slot] = lead;
        groups.size[slot] = m;
        groups.size[from] = (groups.size[from] ?? 0) - m;
        goTo(slot);
        return slot;
      };

      // Guards (PH5.5, GLM-44): each planet's sparks Home took off to meet a raid become a new
      // group going to stand off it on the raid's side; with no free slot they wait (`LONE`).
      for (let j = 0, at = 0; j < guardJobs.length; j += 3) {
        const id = guardJobs[j] ?? 0;
        const way = guardJobs[j + 1] ?? 0;
        const m = guardJobs[j + 2] ?? 0;
        const first = at;
        at += m;
        const hold = id === START_PLANET_ID ? undefined : state.holds.get(id);
        const f = tuning.field;
        const px = hold ? hold.x : f.startPlanetX;
        const py = hold ? hold.y : f.startPlanetY;
        const pr = hold ? hold.r : f.startPlanetRadius;
        const { post, duel } = tuning.gloom;
        const stand = pr + post + duel + groupRadius(tuning, Math.max(0, m - 1)) * 0.6;
        point.x = px + Math.cos(way) * stand;
        point.y = py + Math.sin(way) * stand;
        const slot = freeSlot();
        if (slot >= 0) {
          groups.name[slot] = nextGroupName(groups);
          groups.colour[slot] = nextGroupColour(groups, slot);
          groups.leader[slot] = -1;
          groups.size[slot] = 0;
          goTo(slot);
        }
        for (let k = first; k < first + m; k++) {
          const i = guardSparks[k] ?? -1;
          if (i < 0 || i >= n || group[i] !== HELD) continue;
          group[i] = slot >= 0 ? slot : LONE;
          state.loose[i] = 0;
          if (slot < 0) continue;
          if ((groups.leader[slot] ?? -1) < 0) groups.leader[slot] = i;
          groups.size[slot] = (groups.size[slot] ?? 0) + 1;
        }
      }

      const { commands } = ctx;
      let offsUsed = 0;
      for (let c = 0; c < commands.length; c++) {
        const command = commands[c];
        if (!command) continue;
        switch (command.t) {
          case 'send': {
            const g = command.group ?? 0;
            if (!inUse(g)) break;
            if (!Number.isFinite(command.x) || !Number.isFinite(command.y)) break;
            aim(command.x, command.y);
            goTo(g);
            break;
          }
          case 'join': {
            const { group: g, into } = command;
            if (!inUse(g) || !inUse(into) || into === g) break;
            groups.kind[g] = GroupKind.join;
            groups.into[g] = into;
            groups.arrived[g] = 0;
            break;
          }
          case 'split': {
            const g = command.group;
            if (!inUse(g) || !(command.count >= 1)) break;
            if (!Number.isFinite(command.x) || !Number.isFinite(command.y)) break;
            aim(command.x, command.y);
            split(g, command.count);
            break;
          }
          case 'merge': {
            merging.length = 0;
            for (const g of command.groups) if (inUse(g) && !merging.includes(g)) merging.push(g);
            if (merging.length < 2) break;
            let into = merging[0] ?? 0;
            for (const g of merging) if ((groups.size[g] ?? 0) > (groups.size[into] ?? 0)) into = g;
            names.length = 0;
            for (const g of merging) names.push(groups.name[g] ?? '');
            groups.name[into] = mergedName(names);
            for (const g of merging) {
              if (g === into) continue;
              groups.kind[g] = GroupKind.join;
              groups.into[g] = into;
              groups.arrived[g] = 0;
            }
            break;
          }
          case 'stop': {
            if (inUse(command.group)) hold(state, command.group);
            break;
          }
          case 'mode': {
            const was = state.led;
            if (command.mode === 'send') {
              if (inUse(was) && groups.kind[was] === GroupKind.lead) hold(state, was);
              break;
            }
            if (command.mode !== 'lead') break;
            const g = command.group !== undefined && inUse(command.group) ? command.group : was;
            if (!inUse(g)) break;
            if (g !== was && inUse(was) && groups.kind[was] === GroupKind.lead) hold(state, was);
            groups.kind[g] = GroupKind.lead;
            groups.arrived[g] = 0;
            groups.into[g] = -1;
            state.led = g;
            break;
          }
          case 'thrust': {
            const g = state.led;
            if (inUse(g) && groups.kind[g] !== GroupKind.lead) {
              groups.kind[g] = GroupKind.lead;
              groups.arrived[g] = 0;
              groups.into[g] = -1;
            }
            break;
          }
          case 'name': {
            const name = typeof command.name === 'string' ? cleanGroupName(command.name) : '';
            if (inUse(command.group) && name) groups.name[command.group] = name;
            break;
          }
          case 'debugLeave':
            leaveNear(state, command.x, command.y, command.count, tuning.group.scatterWait);
            break;
          case 'takeOff': {
            // Home took these off in this command's order (PH4.4): as many as it said.
            const m = Math.min(Math.max(0, Math.floor(command.count)), offs.length - offsUsed);
            if (m <= 0) break;
            const into = command.into;
            let slot = inUse(into) ? into : -1;
            if (slot < 0 && Number.isFinite(command.x) && Number.isFinite(command.y)) {
              slot = freeSlot();
              if (slot >= 0) {
                aim(command.x, command.y);
                groups.name[slot] = nextGroupName(groups);
                groups.colour[slot] = nextGroupColour(groups, slot);
                groups.leader[slot] = offs[offsUsed] ?? -1;
                groups.size[slot] = 0;
                goTo(slot);
              }
            }
            if (slot < 0) slot = inUse(state.led) ? state.led : -1;
            if (slot < 0) break;
            for (let k = 0; k < m; k++) {
              const i = offs[offsUsed++] ?? -1;
              if (i < 0 || i >= n || group[i] !== HELD) continue;
              group[i] = slot;
              state.loose[i] = 0;
              // A group whose sparks were all away gets a leader back (DEC-0133).
              if ((groups.leader[slot] ?? -1) < 0) groups.leader[slot] = i;
              groups.size[slot] = (groups.size[slot] ?? 0) + 1;
            }
            break;
          }
          case 'attack': {
            const g = command.group;
            if (!inUse(g) || !(command.count >= 1)) break;
            const { x: px, y: py, rockId } = command;
            if (!Number.isFinite(px) || !Number.isFinite(py)) break;
            // The planet's size, from the seed.
            field.gather(state.seed, tuning.field, px, py, px, py, 1, 0, near);
            let pr = -1;
            for (let k = 0; k < near.count; k++) if (near.id[k] === rockId) pr = near.r[k] ?? 0;
            if (pr < 0) break;
            const lead = groups.leader[g] ?? -1;
            const size = groups.size[g] ?? 0;
            const want = Math.min(Math.floor(command.count), size);
            // From the side they come from.
            const lx = lead >= 0 ? (posX[lead] ?? px) : px + 1;
            const ly = lead >= 0 ? (posY[lead] ?? py) : py;
            const d = len(lx - px, ly - py) || 1;
            const ux = (lx - px) / d;
            const uy = (ly - py) / d;
            const { post, duel, alert } = tuning.gloom;
            const stand = pr + post + duel + groupRadius(tuning, Math.max(0, want - 1)) * 0.6;
            point.x = px + ux * stand;
            point.y = py + uy * stand;
            let slot = g;
            if (want < size) {
              slot = splitBrightest(g, want);
              if (slot < 0) break;
              // The rest go to it too, if not there yet: behind the attackers, out of the fight.
              const rest = pr + alert * 0.5;
              if (d - pr > rest + groupRadius(tuning, Math.max(0, size - want - 1))) {
                point.x = px + ux * rest;
                point.y = py + uy * rest;
                goTo(g);
              }
            } else goTo(g);
            ctx.emit(EventType.Attacking, slot, rockId, want);
            break;
          }
          case 'colour': {
            const { group: g, colour } = command;
            if (!inUse(g)) break;
            if (Number.isInteger(colour) && colour >= 0 && colour < GROUP_COLOUR_COUNT) {
              groups.colour[g] = colour;
            }
            break;
          }
          default:
            break;
        }
      }

      // Joining (FLK-86), and arriving where a group was sent.
      const reach = tuning.group.gatherReach;
      const arrive = tuning.send.arriveRadius;
      for (let g = 0; g < MAX_GROUPS; g++) {
        const kind = groups.kind[g];
        if (kind === GroupKind.free) continue;
        const lead = groups.leader[g] ?? -1;
        // A group whose sparks are all away mining waits for them (DEC-0133).
        if (lead < 0 || lead >= n) continue;
        const lx = posX[lead] ?? 0;
        const ly = posY[lead] ?? 0;
        if (kind === GroupKind.join) {
          const into = groups.into[g] ?? -1;
          if (into === g || !inUse(into)) {
            // The group it was joining is gone: it stops where it is.
            groups.kind[g] = GroupKind.hold;
            groups.x[g] = lx;
            groups.y[g] = ly;
            groups.into[g] = -1;
            continue;
          }
          const other = groups.leader[into] ?? -1;
          // The group it joins is away mining: it waits where it is told until they are back.
          if (other < 0 || other >= n) continue;
          const tx = posX[other] ?? 0;
          const ty = posY[other] ?? 0;
          groups.x[g] = tx;
          groups.y[g] = ty;
          const edge = groupRadius(tuning, Math.max(0, (groups.size[into] ?? 1) - 1)) + reach;
          if (len(lx - tx, ly - ty) <= edge) merge(state, g, into);
          continue;
        }
        if (kind !== GroupKind.goto || groups.arrived[g] === 1) continue;
        if (len(lx - (groups.x[g] ?? 0), ly - (groups.y[g] ?? 0)) <= arrive) groups.arrived[g] = 1;
      }

      // Left behind, and found again (FLK-11, FLK-14, DEC-0078).
      const leave = tuning.group.leaveDistance;
      const leave2 = leave * leave;
      for (let g = 0; g < MAX_GROUPS; g++) {
        const lead = groups.leader[g] ?? -1;
        edge[g] =
          groups.kind[g] === GroupKind.free || lead < 0 || lead >= n
            ? -1
            : groupRadius(tuning, Math.max(0, (groups.size[g] ?? 1) - 1)) + reach;
      }
      const dt = ctx.dt;
      const { loose } = state;
      for (let i = 0; i < n; i++) {
        const g = group[i] ?? 0;
        if (outOfPlay(g)) continue;
        // Knocked loose: it drifts until its time is up (FLK-12, DEC-0090).
        const wait = loose[i] ?? 0;
        if (wait > 0) loose[i] = Math.max(0, wait - dt);
        const x = posX[i] ?? 0;
        const y = posY[i] ?? 0;
        if (g !== LONE) {
          const lead = groups.leader[g] ?? -1;
          if (lead === i || lead < 0 || lead >= n) continue;
          const dx = x - (posX[lead] ?? 0);
          const dy = y - (posY[lead] ?? 0);
          if (dx * dx + dy * dy <= leave2) continue;
          group[i] = LONE;
          groups.size[g] = (groups.size[g] ?? 1) - 1;
          continue;
        }
        // Still drifting after a hit: no group takes it in yet (FLK-12, DEC-0090).
        if (wait > 0) continue;
        let best = -1;
        let bestD = Infinity;
        for (let k = 0; k < MAX_GROUPS; k++) {
          const e = edge[k] ?? -1;
          if (e < 0) continue;
          const lead = groups.leader[k] ?? -1;
          const d = len(x - (posX[lead] ?? 0), y - (posY[lead] ?? 0));
          if (d <= e && d < bestD) {
            best = k;
            bestD = d;
          }
        }
        if (best < 0) continue;
        group[i] = best;
        groups.size[best] = (groups.size[best] ?? 0) + 1;
        ctx.emit(EventType.Gathered, i, undefined, best);
      }
    },
  };
}

/** Frees slot `g`; if it was the group you fly, you fly none (DEC-0131). */
function free(state: SimState, g: number): void {
  const { groups } = state;
  if (state.led === g) state.led = -1;
  groups.kind[g] = GroupKind.free;
  groups.leader[g] = -1;
  groups.arrived[g] = 0;
  groups.into[g] = -1;
  groups.name[g] = '';
  groups.colour[g] = 0;
}

/** Group `g` stops where its leader is and holds there (`stop`, or switching to Send). */
function hold(state: SimState, g: number): void {
  const { groups, posX, posY } = state;
  const lead = groups.leader[g] ?? -1;
  groups.kind[g] = GroupKind.hold;
  // With its sparks all away (DEC-0133) it keeps the point it had.
  if (lead >= 0) {
    groups.x[g] = posX[lead] ?? 0;
    groups.y[g] = posY[lead] ?? 0;
  }
  groups.arrived[g] = 0;
  groups.into[g] = -1;
}

/**
 * Last step's hits (PH2.2, DEC-0089, DEC-0090): sparks that went out are gone, sparks knocked
 * loose drift for a while. Looks only at this step's events, never every spark, except to find a new leader
 * for a sent group whose leader went out (rare: Send never goes past the safe speed).
 */
function hits(
  state: SimState,
  ctx: StepContext,
  offs: number[],
  guardSparks: number[],
  guardJobs: number[],
): void {
  const { group, groups, loose } = state;
  const n = state.sparkCount;
  const { events } = ctx;
  while (events.next()) {
    if (events.type === EventType.Guarding) {
      // The last `sparkId` taken off are guards (PH5.5), not the `takeOff` commands'.
      const m = Math.min(Math.max(0, events.sparkId), offs.length);
      for (const i of offs.splice(offs.length - m, m)) guardSparks.push(i);
      guardJobs.push(events.rockId, events.value, m);
      continue;
    }
    const i = events.sparkId;
    if (i < 0 || i >= n) continue;
    const g = group[i] ?? 0;
    // Home's sparks (PH4.4): on a planet or budding, out of play; taken off, they join a group
    // with the `takeOff` command. Miners (PH4.7): mining a glowing rock, out of play; back, they
    // rejoin their group (kept while they are away, DEC-0133), or the group you fly if theirs is
    // gone, or else wait where they are (`LONE`). A leader goes with the rest (DEC-0133).
    if (events.type === EventType.MineOff) {
      if (g !== HELD) continue;
      const into = Math.round(events.value);
      const used = (k: number): boolean =>
        inGroup(k) && k >= 0 && groups.kind[k] !== GroupKind.free;
      const slot = used(into) ? into : used(state.led) ? state.led : LONE;
      group[i] = slot;
      loose[i] = 0;
      if (slot !== LONE) {
        groups.size[slot] = (groups.size[slot] ?? 0) + 1;
        // The first back leads a group whose sparks were all away (DEC-0133).
        if ((groups.leader[slot] ?? -1) < 0) groups.leader[slot] = i;
      }
      continue;
    }
    if (
      events.type === EventType.PutOn ||
      events.type === EventType.Budded ||
      events.type === EventType.MineOn
    ) {
      // A leader goes too, with the rest (DEC-0133): the member nearest it leads. When the last
      // goes, its group holds where it was; a group with miners away keeps its slot (`count`).
      group[i] = HELD;
      loose[i] = 0;
      if (inGroup(g) && groups.leader[g] === i) {
        const next = nearestMember(state, g, i);
        if (next < 0 && groups.kind[g] !== GroupKind.free) hold(state, g);
        groups.leader[g] = next;
      }
      continue;
    }
    if (events.type === EventType.TakeOff) {
      if (g === HELD) offs.push(i);
      continue;
    }
    if (outOfPlay(g)) continue;
    if (events.type === EventType.SparkOut) {
      // Any spark can go out, a leader too (DEC-0131): the member nearest it leads (FLK-85).
      group[i] = GONE;
      loose[i] = 0;
      if (inGroup(g) && groups.leader[g] === i) groups.leader[g] = nearestMember(state, g, i);
    } else if (events.type === EventType.Scattered) {
      if (inGroup(g) && groups.leader[g] === i) continue;
      loose[i] = Math.max(loose[i] ?? 0, ctx.tuning.group.scatterWait);
    }
  }
}

/**
 * `debugLeave` (DEC-0093): the `count` sparks of the group you fly nearest (`x`, `y`), never its
 * leader, are
 * left behind where they are and drift `drift` seconds before a group can take them back. A
 * debug press, so it may look at every spark once per chosen spark (DEC-0079's per-step rule is
 * for play).
 */
function leaveNear(state: SimState, x: number, y: number, count: number, drift: number): void {
  const { group, groups, loose, posX, posY } = state;
  if (!Number.isFinite(x) || !Number.isFinite(y) || !(count >= 1)) return;
  const g = state.led;
  if (!(g >= 0 && g < MAX_GROUPS) || groups.kind[g] === GroupKind.free) return;
  const lead = groups.leader[g] ?? -1;
  const most = Math.min(Math.floor(count), state.sparkCount);
  for (let k = 0; k < most; k++) {
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < state.sparkCount; i++) {
      if (i === lead || group[i] !== g) continue;
      const d = ((posX[i] ?? 0) - x) ** 2 + ((posY[i] ?? 0) - y) ** 2;
      if (d < bestD) {
        best = i;
        bestD = d;
      }
    }
    if (best < 0) return;
    group[best] = LONE;
    loose[best] = Math.max(loose[best] ?? 0, drift);
    groups.size[g] = (groups.size[g] ?? 1) - 1;
  }
}

/** The spark of group `g` nearest spark `from`, `from` itself left out, or -1 if none. */
function nearestMember(state: SimState, g: number, from: number): number {
  const { group, posX, posY } = state;
  const x = posX[from] ?? 0;
  const y = posY[from] ?? 0;
  let best = -1;
  let bestD = Infinity;
  for (let i = 0; i < state.sparkCount; i++) {
    if (i === from || group[i] !== g) continue;
    const d = len((posX[i] ?? 0) - x, (posY[i] ?? 0) - y);
    if (d < bestD) {
      best = i;
      bestD = d;
    }
  }
  return best;
}

/**
 * Counts each group's sparks; frees a group's slot once it has none (DEC-0131: any group), unless
 * its sparks are away mining (DEC-0133).
 */
function count(state: SimState): void {
  const { group, groups } = state;
  const n = state.sparkCount;
  groups.size.fill(0);
  for (let i = 0; i < n; i++) {
    const g = group[i] ?? 0;
    // A spark left behind is in no group (DEC-0078), nor is one that went out (DEC-0089).
    if (!inGroup(g)) continue;
    groups.size[g] = (groups.size[g] ?? 0) + 1;
  }
  // A group whose sparks are all away mining keeps its slot, its name and its colour, and they
  // come back to it (DEC-0133). A handful of jobs, a few dozen miners at most.
  away.fill(0);
  for (const job of state.crystals.jobs) {
    for (const m of job.miners) if (m.group >= 0 && m.group < MAX_GROUPS) away[m.group] = 1;
  }
  for (let g = 0; g < MAX_GROUPS; g++) {
    if (groups.kind[g] === GroupKind.free || (groups.size[g] ?? 0) > 0) continue;
    if (away[g] === 1) {
      groups.leader[g] = -1;
      continue;
    }
    free(state, g);
  }
}

/** Which groups have sparks away mining, by slot (`count`). */
const away = new Uint8Array(MAX_GROUPS);

/**
 * Every spark of group `from` joins group `into`; `from`'s slot is freed, and groups that were
 * joining `from` join `into` instead. If you flew `from`, you fly `into` (DEC-0131).
 */
function merge(state: SimState, from: number, into: number): void {
  const { group, groups } = state;
  const n = state.sparkCount;
  for (let i = 0; i < n; i++) if (group[i] === from) group[i] = into;
  groups.size[into] = (groups.size[into] ?? 0) + (groups.size[from] ?? 0);
  groups.size[from] = 0;
  const wasLed = state.led === from;
  const wasLead = groups.kind[from] === GroupKind.lead;
  free(state, from);
  if (wasLed) {
    state.led = into;
    if (wasLead) groups.kind[into] = GroupKind.lead;
  }
  for (let g = 0; g < MAX_GROUPS; g++) if (groups.into[g] === from) groups.into[g] = into;
}

export const groupsSystem: SimSystem = createGroupsSystem();
