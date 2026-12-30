import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { PendingCommand } from '../../src/app/command-queue';
import { createTuning } from '../../src/config/tuning';
import { migrate, saveFromJson } from '../../src/save';
import {
  createGroupList,
  createLeaderSummary,
  createSim,
  GroupKind,
  type Command,
} from '../../src/sim';
import { GONE, HomePhase, ledLeader, type SimState } from '../../src/sim/state';
import { emptySpace } from '../support/space';

const HZ = 120;
const SPARKS = 120;

/** A sim in empty space with its state at hand (DEC-0131). */
function newSim() {
  const tuning = createTuning();
  emptySpace(tuning);
  const sim = createSim({ tuning, checks: true, sparks: SPARKS, seed: 4 });
  const state = sim.queries.getSparkArrays() as unknown as SimState;
  const run = (n: number, first: PendingCommand[] = []) => {
    for (let i = 0; i < n; i++) {
      const tick = sim.queries.getTick();
      sim.step(i === 0 ? first.map((c) => ({ ...c, tick }) as Command) : []);
    }
  };
  const leader = () => sim.queries.getLeader(createLeaderSummary());
  const kindOf = (g: number) => {
    const list = sim.queries.getGroups(createGroupList());
    for (let k = 0; k < list.count; k++) if (list.id[k] === g) return list.kind[k];
    return GroupKind.free;
  };
  /** Puts out every spark of group `g` with a debug hit (Light, then Groups next step). */
  const putOut = (g: number) => {
    for (let i = 0; i < state.sparkCount; i++) {
      if (state.group[i] === g) state.light[i] = 1;
    }
    run(1, [{ t: 'debugLight', x: 0, y: 0, radius: 1e7, amount: -2, falloff: 0 }]);
    run(2);
  };
  return { tuning, sim, state, run, leader, kindOf, putOut };
}

const split = (count: number, x: number, y: number, group = 0) =>
  ({ t: 'split', group, count, x, y }) as const;

describe('DEC-0131: no spark is you; you fly any group', () => {
  it('a new world flies its one group, Vega, led by an ordinary spark', () => {
    const { sim, state, leader } = newSim();
    expect(state.led).toBe(0);
    expect(sim.queries.getGroupName(0)).toBe('Vega');
    expect(leader().flying).toBe(true);
    expect(leader().group).toBe(0);
  });

  it('switching to Lead with a group named flies that group; the one flown before holds', () => {
    const { state, run, leader, kindOf } = newSim();
    run(1, [split(40, 900, 0)]);
    run(6 * HZ);
    run(1, [{ t: 'mode', mode: 'lead', group: 1 }]);
    expect(state.led).toBe(1);
    expect(kindOf(1)).toBe(GroupKind.lead);
    expect(kindOf(0)).toBe(GroupKind.hold);
    expect(leader().group).toBe(1);
    // Swipes kick group 1's leader now, not group 0's.
    const g0 = state.groups.leader[0] ?? -1;
    const before0 = Math.hypot(state.velX[g0] ?? 0, state.velY[g0] ?? 0);
    const before1 = leader().velX;
    run(1, [{ t: 'thrust', angle: 0, strength: 1 }]);
    expect(leader().velX).toBeGreaterThan(before1);
    expect(Math.hypot(state.velX[g0] ?? 0, state.velY[g0] ?? 0)).toBeLessThanOrEqual(before0 + 1);
  });

  it('the plume, trail and path start again on the group you fly now', () => {
    const { state, run } = newSim();
    run(1, [split(40, 900, 0)]);
    run(8 * HZ);
    expect(state.plume.of).toBe(0);
    run(1, [{ t: 'mode', mode: 'lead', group: 1 }]);
    expect(state.plume.of).toBe(1);
    const lead = ledLeader(state);
    const head = state.path.head;
    const dx = (state.path.x[head] ?? 0) - (state.posX[lead] ?? 0);
    const dy = (state.path.y[head] ?? 0) - (state.posY[lead] ?? 0);
    expect(Math.hypot(dx, dy)).toBeLessThan(40);
  });

  it('switching to Send stops the group you were flying; a mode lead with no group flies it again', () => {
    const { state, run, kindOf } = newSim();
    run(1, [{ t: 'mode', mode: 'send' }]);
    expect(kindOf(0)).toBe(GroupKind.hold);
    expect(state.led).toBe(0);
    run(1, [{ t: 'mode', mode: 'lead' }]);
    expect(kindOf(0)).toBe(GroupKind.lead);
  });

  it('a hold on a group calls the others to it: they join it there', () => {
    const { sim, run } = newSim();
    run(1, [split(40, 700, 0)]);
    run(10 * HZ);
    run(1, [
      { t: 'mode', mode: 'send' },
      { t: 'join', group: 0, into: 1 },
    ]);
    run(16 * HZ);
    const list = sim.queries.getGroups(createGroupList());
    expect(list.count).toBe(1);
    expect(list.id[0]).toBe(1);
    expect(list.size[0]).toBe(SPARKS);
  });

  it('a group you flew that merges into another passes Lead to it', () => {
    const { state, run } = newSim();
    run(1, [split(80, 600, 0)]);
    run(10 * HZ);
    run(1, [
      { t: 'mode', mode: 'send' },
      { t: 'merge', groups: [0, 1] },
    ]);
    run(16 * HZ);
    expect(state.led).toBe(1);
  });
});

describe('DEC-0131: any spark can go out', () => {
  it('losing the group you fly leaves none to fly (play switches to Send)', () => {
    const { state, run, leader, putOut } = newSim();
    run(1, [split(40, 900, 0)]);
    run(4 * HZ);
    putOut(0);
    expect(state.led).toBe(-1);
    expect(leader().index).toBe(-1);
    // The other group flies on, and can be flown.
    run(1, [{ t: 'mode', mode: 'lead', group: 1 }]);
    expect(state.led).toBe(1);
  });

  it('every spark gone before home is settled: everything is lost', () => {
    const { sim, state, putOut } = newSim();
    expect(sim.queries.isLost()).toBe(false);
    putOut(0);
    for (let i = 0; i < state.sparkCount; i++) expect(state.group[i]).toBe(GONE);
    expect(sim.queries.isLost()).toBe(true);
  });

  it('with home settled, nothing is lost: home buds more', () => {
    const { sim, state, putOut } = newSim();
    state.home.phase = HomePhase.home;
    putOut(0);
    expect(sim.queries.isLost()).toBe(false);
  });
});

describe('DEC-0131: older saves migrate (flock 1 to 2, schema 3)', () => {
  it('your old spark leads slot 0 as an ordinary group, renamed from "Your flock"', () => {
    const golden = saveFromJson(readFileSync(resolve(__dirname, '../saves/v2.json'), 'utf8'));
    const flock = golden.sections['flock'] as Record<string, unknown>;
    const wasLeader = flock['leader'];
    migrate(golden);
    const after = golden.sections['flock'] as Record<string, unknown>;
    expect(after['led']).toBe(0);
    expect('leader' in after).toBe(false);
    expect('order' in after).toBe(false);
    const groups = after['groups'] as { kind: Uint8Array; leader: Int32Array; name: string[] };
    expect(groups.kind[0]).toBe(GroupKind.lead);
    expect(groups.leader[0]).toBe(wasLeader);
    expect(groups.name[0]).toBe('Vega');
    expect((after['plume'] as { of: number }).of).toBe(0);
    // On to this build's version (DEC-0132 took it to 3).
    expect(golden.meta.sections['flock']).toBeGreaterThanOrEqual(2);
  });
});
