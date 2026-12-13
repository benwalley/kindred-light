import type { Tuning } from '../../config/tuning';
import { flockRadius } from '../plume';
import { clearOfRocks, createRockList, RockField } from '../rocks';
import { GroupKind, MAX_GROUPS, type SimState } from '../state';
import type { SimSystem } from '../system';
import { len } from '../vec';
import { groupsContract } from './contract';
import { pickSpread } from './pick';

/**
 * How wide a group of `followers` sparks round its leader is, px: the look's swarm radius
 * (`orbit` for the `orbits` look, `follow` for the others). Used for gathering and, outside
 * the sim, for tapping a group (UI-006).
 */
export function groupRadius(tuning: Tuning, followers: number): number {
  if (Math.round(tuning.flock.model) === 2) return flockRadius(tuning.orbit, followers);
  const f = tuning.follow;
  return f.radius + f.radiusPerSpark * Math.sqrt(followers + 1);
}

/**
 * Groups (PH1.12, DEC-0066 to DEC-0068). Each step, in order:
 *
 * 1. **Counts** each group's sparks; a sent group with none left frees its slot.
 * 2. **Commands**, in the order given:
 *    - `send` with a `count`: that many sparks of the group (the ones that follow you, for
 *      yours) split off as a new group, chosen by `pickSpread`, and go to the point at the
 *      safe speed, led by the one nearest it (DEC-0036, DEC-0068). A point on or near a planet
 *      moves `send.planetClearance` clear of it, as Input apply does (DEC-0044).
 *    - `send` naming a sent group, with no count or a count of all of it: the group goes.
 *    - `join`: the group (or `count` of it, split off first) is called back to you.
 *    A command for a free slot, or a split with no free slot, does nothing.
 * 3. **Gathering** (FLK-86): a group called back joins yours once its leader is within
 *    `group.gatherReach` of your group's edge. A sent group joins a resting group (or yours)
 *    when it arrives within `group.gatherReach` of that group's edge; your group, arriving
 *    where it was sent, takes in resting groups there the same way. Passing by takes no one in.
 */
export function createGroupsSystem(): SimSystem {
  const field = new RockField();
  const near = createRockList(4);
  const point = { x: 0, y: 0 };
  let picked = new Int32Array(0);

  return {
    contract: groupsContract,
    step(state: SimState, ctx) {
      const { group, groups, posX, posY } = state;
      const n = state.sparkCount;
      const { tuning } = ctx;
      if (picked.length < n) picked = new Int32Array(state.posX.length);
      const you = state.leader;
      if (you >= 0 && you < n) group[you] = 0;
      groups.kind[0] = GroupKind.yours;
      groups.leader[0] = you;
      count(state);

      const at = (i: number): void => {
        point.x = posX[i] ?? 0;
        point.y = posY[i] ?? 0;
      };
      /** The point a send aims at: clear of any planet (DEC-0044). */
      const aim = (x: number, y: number): void => {
        const clearance = tuning.send.planetClearance;
        field.gather(state.seed, tuning.field, x, y, x, y, clearance, 0, near);
        clearOfRocks(x, y, near, clearance, point);
      };
      const freeSlot = (): number => {
        for (let g = 1; g < MAX_GROUPS; g++) if (groups.kind[g] === GroupKind.free) return g;
        return -1;
      };
      /** Splits `c` sparks off group `from` as a new group with order `kind` to (`x`, `y`). */
      const split = (from: number, c: number, kind: number, x: number, y: number): void => {
        const slot = freeSlot();
        if (slot < 0) return;
        const m = pickSpread(group, state.lateral, n, from, groups.leader[from] ?? -1, c, picked);
        if (m === 0) return;
        let lead = picked[0] ?? 0;
        let best = Infinity;
        for (let k = 0; k < m; k++) {
          const i = picked[k] ?? 0;
          group[i] = slot;
          const d = len((posX[i] ?? 0) - x, (posY[i] ?? 0) - y);
          if (d < best) {
            best = d;
            lead = i;
          }
        }
        groups.kind[slot] = kind;
        groups.leader[slot] = lead;
        groups.x[slot] = x;
        groups.y[slot] = y;
        groups.arrived[slot] = 0;
        groups.size[slot] = m;
        groups.size[from] = (groups.size[from] ?? 0) - m;
      };
      const inUse = (g: number): boolean =>
        Number.isInteger(g) && g >= 0 && g < MAX_GROUPS && groups.kind[g] !== GroupKind.free;

      const { commands } = ctx;
      for (let c = 0; c < commands.length; c++) {
        const command = commands[c];
        if (!command) continue;
        if (command.t === 'send') {
          const g = command.group ?? 0;
          if ((g === 0 && command.count === undefined) || !inUse(g)) continue;
          if (!Number.isFinite(command.x) || !Number.isFinite(command.y)) continue;
          aim(command.x, command.y);
          const size = groups.size[g] ?? 0;
          if (g !== 0 && (command.count === undefined || command.count >= size)) {
            groups.kind[g] = GroupKind.goto;
            groups.x[g] = point.x;
            groups.y[g] = point.y;
            groups.arrived[g] = 0;
          } else if (command.count !== undefined && command.count > 0) {
            split(g, command.count, GroupKind.goto, point.x, point.y);
          }
        } else if (command.t === 'join') {
          const g = command.group;
          if (g === 0 || !inUse(g)) continue;
          at(you);
          const size = groups.size[g] ?? 0;
          if (command.count === undefined || command.count >= size) {
            groups.kind[g] = GroupKind.join;
            groups.arrived[g] = 0;
          } else if (command.count > 0) {
            split(g, command.count, GroupKind.join, point.x, point.y);
          }
        }
      }

      // Gathering (FLK-86).
      const reach = tuning.group.gatherReach;
      const arrive = tuning.send.arriveRadius;
      const yx = posX[you] ?? 0;
      const yy = posY[you] ?? 0;
      const yourEdge = groupRadius(tuning, Math.max(0, (groups.size[0] ?? 1) - 1)) + reach;
      const resting = (h: number): boolean =>
        groups.kind[h] === GroupKind.hold ||
        (groups.kind[h] === GroupKind.goto && groups.arrived[h] === 1);
      for (let g = 1; g < MAX_GROUPS; g++) {
        const kind = groups.kind[g];
        if (kind === GroupKind.free) continue;
        const lead = groups.leader[g] ?? -1;
        const lx = posX[lead] ?? 0;
        const ly = posY[lead] ?? 0;
        if (kind === GroupKind.join) {
          groups.x[g] = yx;
          groups.y[g] = yy;
          if (len(lx - yx, ly - yy) <= yourEdge) merge(state, g, 0);
          continue;
        }
        if (kind !== GroupKind.goto || groups.arrived[g] === 1) continue;
        if (len(lx - (groups.x[g] ?? 0), ly - (groups.y[g] ?? 0)) > arrive) continue;
        groups.arrived[g] = 1;
        if (len(lx - yx, ly - yy) <= yourEdge) {
          merge(state, g, 0);
          continue;
        }
        for (let h = 1; h < MAX_GROUPS; h++) {
          if (h === g || !resting(h)) continue;
          const other = groups.leader[h] ?? -1;
          const edge = groupRadius(tuning, Math.max(0, (groups.size[h] ?? 1) - 1)) + reach;
          if (len(lx - (posX[other] ?? 0), ly - (posY[other] ?? 0)) <= edge) {
            merge(state, g, h);
            break;
          }
        }
      }
      // Your group arriving where it was sent takes in the resting groups there.
      const order = state.order;
      const there =
        order.kind === 'goto' && len(yx - order.x, yy - order.y) <= tuning.send.arriveRadius;
      if (there && groups.arrived[0] !== 1) {
        for (let h = 1; h < MAX_GROUPS; h++) {
          if (!resting(h)) continue;
          const other = groups.leader[h] ?? -1;
          const edge = Math.max(
            yourEdge,
            groupRadius(tuning, Math.max(0, (groups.size[h] ?? 1) - 1)) + reach,
          );
          if (len(yx - (posX[other] ?? 0), yy - (posY[other] ?? 0)) <= edge) merge(state, h, 0);
        }
      }
      groups.arrived[0] = there ? 1 : 0;
    },
  };
}

/** Counts each group's sparks; frees a sent group's slot once it has none. */
function count(state: SimState): void {
  const { group, groups } = state;
  const n = state.sparkCount;
  groups.size.fill(0);
  for (let i = 0; i < n; i++) {
    const g = group[i] ?? 0;
    groups.size[g] = (groups.size[g] ?? 0) + 1;
  }
  for (let g = 1; g < MAX_GROUPS; g++) {
    if (groups.kind[g] === GroupKind.free || (groups.size[g] ?? 0) > 0) continue;
    groups.kind[g] = GroupKind.free;
    groups.leader[g] = -1;
    groups.arrived[g] = 0;
  }
}

/** Every spark of group `from` joins group `into`; `from`'s slot is freed. */
function merge(state: SimState, from: number, into: number): void {
  const { group, groups } = state;
  const n = state.sparkCount;
  for (let i = 0; i < n; i++) if (group[i] === from) group[i] = into;
  groups.size[into] = (groups.size[into] ?? 0) + (groups.size[from] ?? 0);
  groups.size[from] = 0;
  groups.kind[from] = GroupKind.free;
  groups.leader[from] = -1;
  groups.arrived[from] = 0;
}

export const groupsSystem: SimSystem = createGroupsSystem();
