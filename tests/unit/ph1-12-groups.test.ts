import { describe, expect, it } from 'vitest';
import { emptySpace } from '../support/space';
import { createTuning } from '../../src/config/tuning';
import type { PendingCommand } from '../../src/app/command-queue';
import {
  createGroupList,
  createLeaderSummary,
  createSim,
  EventType,
  GroupKind,
  MAX_GROUPS,
  type Command,
  type GroupList,
} from '../../src/sim';

const HZ = 120;
const SPARKS = 400;

/** A sim with `SPARKS` sparks in empty space unless `planets` (PH1.12, DEC-0068, DEC-0072). */
function newSim(planets = false, seed = 1) {
  const tuning = createTuning();
  if (!planets) emptySpace(tuning);
  const sim = createSim({ tuning, checks: true, sparks: SPARKS, seed });
  const tick = () => sim.queries.getTick();
  const run = (n: number, first: PendingCommand[] = []) => {
    for (let i = 0; i < n; i++) {
      sim.step(i === 0 ? first.map((c) => ({ ...c, tick: tick() }) as Command) : []);
    }
  };
  const list = createGroupList();
  const groups = (): GroupList => sim.queries.getGroups(list);
  const sizes = () => {
    const g = groups();
    return Array.from({ length: g.count }, (_, k) => [g.id[k], g.size[k]]);
  };
  const find = (id: number) => {
    const g = groups();
    for (let k = 0; k < g.count; k++) {
      if (g.id[k] === id) {
        return {
          id,
          x: g.x[k] ?? 0,
          y: g.y[k] ?? 0,
          size: g.size[k] ?? 0,
          kind: g.kind[k],
          moving: g.moving[k] === 1,
          radius: g.radius[k] ?? 0,
          leader: g.leader[k] ?? -1,
        };
      }
    }
    return undefined;
  };
  const leader = () => sim.queries.getLeader(createLeaderSummary());
  return { tuning, sim, run, groups, sizes, find, leader };
}

/** How far group `id`'s sparks are from its leader (farthest, root mean square) and the fastest. */
function spread(sim: ReturnType<typeof createSim>, id: number, lead: number) {
  const { posX, posY, velX, velY, group } = sim.queries.getSparkArrays();
  let farthest = 0;
  let fastest = 0;
  let squares = 0;
  let members = 0;
  for (let i = 0; i < sim.queries.getSparkCount(); i++) {
    if (group[i] !== id) continue;
    const d = Math.hypot((posX[i] ?? 0) - (posX[lead] ?? 0), (posY[i] ?? 0) - (posY[lead] ?? 0));
    farthest = Math.max(farthest, d);
    squares += d * d;
    members++;
    fastest = Math.max(fastest, Math.hypot(velX[i] ?? 0, velY[i] ?? 0));
  }
  return { farthest, fastest, rms: Math.sqrt(squares / Math.max(1, members)) };
}

/** Splits `count` sparks off `group` (the first by default) as a new group that goes to `x`, `y`. */
const split = (count: number, x: number, y: number, group = 0) =>
  ({ t: 'split', group, count, x, y }) as const;

describe('PH1.12 DEC-0072: Split', () => {
  it('splits that many off your group as a new group; you and the rest stay', () => {
    const { run, sizes, find, leader } = newSim();
    run(2 * HZ);
    const before = leader();
    run(1, [split(150, 600, 0)]);
    expect(sizes()).toEqual([
      [0, SPARKS - 150],
      [1, 150],
    ]);
    const sent = find(1);
    expect(sent?.kind).toBe(GroupKind.goto);
    expect(sent?.moving).toBe(true);
    run(HZ);
    // You stayed where you were, with the rest round you.
    const after = leader();
    expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeLessThan(2);
  });

  it('the sent group goes at the safe speed, together, and mills on the point (CTL-15, FLK-81)', () => {
    const { tuning, sim, run, find } = newSim();
    run(2 * HZ);
    run(1, [split(150, 600, -200)]);
    const lead = find(1)?.leader ?? -1;
    let fastest = 0;
    let widest = 0;
    for (let t = 0; t < 16 * HZ; t++) {
      run(1);
      const s = spread(sim, 1, lead);
      fastest = Math.max(fastest, s.fastest);
      // Its leader waits for the sparks to gather from all over your flock, then they go together.
      if (t > 3 * HZ) widest = Math.max(widest, s.rms);
    }
    // As your own group's sparks do when sent at this size: the drift's turbulence carries some a
    // little past the follow limit (about 92 px/s at 400 sparks either way); the group itself
    // goes at the safe speed.
    expect(fastest).toBeLessThan(tuning.send.safeSpeed * 1.3);
    const sent = find(1);
    expect(sent).toBeDefined();
    expect(Math.hypot((sent?.x ?? 0) - 600, (sent?.y ?? 0) + 200)).toBeLessThan(
      tuning.send.arriveRadius,
    );
    expect(sent?.moving).toBe(false);
    const radius = sent?.radius ?? 0;
    expect(widest).toBeLessThan(radius * 1.2);
    // Milling there, every spark is round its leader.
    expect(spread(sim, 1, lead).farthest).toBeLessThan(radius * 1.5);
  });

  it('a count larger than your followers sends them all and leaves you alone', () => {
    const { run, sizes } = newSim();
    run(1, [split(10_000, 500, 0)]);
    expect(sizes()).toEqual([
      [0, 1],
      [1, SPARKS - 1],
    ]);
  });

  it('a count of none, or a broken command, does nothing', () => {
    const { run, sizes } = newSim();
    run(1, [
      split(0, 500, 0),
      split(-5, 500, 0),
      split(10, Number.NaN, 0),
      split(10, 100, 0, 7),
      { t: 'send', x: 100, y: 0, group: 7 },
      { t: 'join', group: 0, into: 0 },
      { t: 'join', group: 9, into: 0 },
      { t: 'join', group: 0, into: 9 },
      { t: 'stop', group: 9 },
      { t: 'merge', groups: [0] },
      { t: 'merge', groups: [0, 0, 12] },
    ]);
    expect(sizes()).toEqual([[0, SPARKS]]);
  });

  it('the split card shows exactly who would go, in the colour they will have (UI-007)', () => {
    const { sim, run, find } = newSim();
    run(HZ);
    const colour = sim.queries.getNextGroupColour();
    const chosen = new Uint8Array(SPARKS);
    const m = sim.queries.chooseSplit(0, 120, chosen);
    expect(m).toBe(120);
    // Never you.
    expect(chosen[sim.queries.getLeader(createLeaderSummary()).index]).toBe(0);
    run(1, [split(120, 500, 0)]);
    const { group } = sim.queries.getSparkArrays();
    for (let i = 0; i < SPARKS; i++) expect(group[i] === 1).toBe(chosen[i] === 1);
    const groups = sim.queries.getGroups(createGroupList());
    expect(groups.colour[1]).toBe(colour);
    expect(find(1)?.size).toBe(120);
  });
});

describe('PH1.12 CTL-16: sent groups', () => {
  it('a sent group sent again goes as it is', () => {
    const { run, sizes, find } = newSim();
    run(1, [split(100, 400, 0)]);
    run(8 * HZ, [{ t: 'send', x: 400, y: 300, group: 1 }]);
    expect(find(1)?.moving).toBe(false);
    run(1, [{ t: 'send', x: 400, y: 600, group: 1 }]);
    expect(sizes()).toEqual([
      [0, SPARKS - 100],
      [1, 100],
    ]);
    expect(find(1)?.moving).toBe(true);
  });

  it('part of a sent group splits off; its leader stays with the rest', () => {
    const { run, sizes, find } = newSim();
    run(1, [split(100, 400, 0)]);
    run(6 * HZ);
    const lead = find(1)?.leader;
    run(1, [split(30, 400, 400, 1)]);
    expect(sizes()).toEqual([
      [0, SPARKS - 100],
      [1, 70],
      [2, 30],
    ]);
    expect(find(1)?.leader).toBe(lead);
  });

  it('called to another group, a group goes to it and joins it (DEC-0131)', () => {
    const { run, sizes, find } = newSim();
    run(1, [split(100, 700, 0)]);
    run(12 * HZ);
    expect(find(1)?.moving).toBe(false);
    run(1, [{ t: 'join', group: 1, into: 0 }]);
    expect(find(1)?.kind).toBe(GroupKind.join);
    run(14 * HZ);
    expect(sizes()).toEqual([[0, SPARKS]]);
  });
});

describe('PH1.12 DEC-0072: groups merge only when called back or by Merge', () => {
  it('a group arriving beside a resting group stays its own', () => {
    const { run, sizes } = newSim();
    run(1, [split(100, 700, 0)]);
    run(12 * HZ);
    run(1, [split(80, 700, 40)]);
    run(14 * HZ);
    expect(sizes()).toEqual([
      [0, SPARKS - 180],
      [1, 100],
      [2, 80],
    ]);
  });

  it('your group, sent onto a resting group, takes no one in', () => {
    const { run, sizes } = newSim();
    run(1, [split(100, 500, 0)]);
    run(10 * HZ);
    run(1, [{ t: 'mode', mode: 'send' }]);
    run(14 * HZ, [{ t: 'send', x: 500, y: 60 }]);
    expect(sizes()).toEqual([
      [0, SPARKS - 100],
      [1, 100],
    ]);
  });

  it('FLK-86 Merge: the others fly to the biggest and become one, named after them all', () => {
    const { sim, run, sizes, find } = newSim();
    run(1, [split(120, 600, 0)]);
    run(1, [split(60, -500, 300)]);
    run(1, [split(30, 0, -600)]);
    run(12 * HZ);
    const name = (g: number) => sim.queries.getGroupName(g);
    // The first group is Vega (DEC-0131), so new ones start at Lyra.
    expect([name(0), name(1), name(2), name(3)]).toEqual(['Vega', 'Lyra', 'Altair', 'Deneb']);
    run(1, [{ t: 'merge', groups: [2, 1, 3] }]);
    expect(name(1)).toBe('Merged Altair, Lyra and Deneb');
    expect(find(2)?.kind).toBe(GroupKind.join);
    expect(find(2)?.moving).toBe(true);
    // The biggest stays where it is.
    const before = find(1);
    run(20 * HZ);
    expect(sizes()).toEqual([
      [0, SPARKS - 210],
      [1, 210],
    ]);
    const after = find(1);
    expect(
      Math.hypot((after?.x ?? 0) - (before?.x ?? 0), (after?.y ?? 0) - (before?.y ?? 0)),
    ).toBeLessThan(40);
  });

  it('Merge with the group you fly: no group is yours, so it is named after them all (DEC-0131)', () => {
    const { sim, run, sizes } = newSim();
    run(1, [split(150, 600, 0)]);
    run(10 * HZ);
    run(1, [{ t: 'merge', groups: [1, 0] }]);
    expect(sim.queries.getGroupName(0)).toBe('Merged Lyra and Vega');
    run(16 * HZ);
    expect(sizes()).toEqual([[0, SPARKS]]);
  });

  it('a group joining one that is called back follows it to you', () => {
    const { run, sizes } = newSim();
    run(1, [split(100, 900, 0)]);
    run(1, [split(50, -900, 0)]);
    run(1, [{ t: 'merge', groups: [1, 2] }]);
    run(HZ, [{ t: 'join', group: 1, into: 0 }]);
    run(30 * HZ);
    expect(sizes()).toEqual([[0, SPARKS]]);
  });
});

describe('PH1.12 DEC-0072: Stop', () => {
  it('a sent group, stopped, stays where it is', () => {
    const { run, find } = newSim();
    run(1, [split(100, 1200, 0)]);
    run(5 * HZ);
    const at = find(1);
    run(1, [{ t: 'stop', group: 1 }]);
    expect(find(1)?.kind).toBe(GroupKind.hold);
    expect(find(1)?.moving).toBe(false);
    run(6 * HZ);
    const now = find(1);
    expect(Math.hypot((now?.x ?? 0) - (at?.x ?? 0), (now?.y ?? 0) - (at?.y ?? 0))).toBeLessThan(80);
    expect(now?.x ?? 0).toBeLessThan(1000);
  });

  it('a group called back, stopped, stays its own', () => {
    const { run, sizes } = newSim();
    run(1, [split(100, 900, 0)]);
    run(14 * HZ);
    run(2 * HZ, [{ t: 'join', group: 1, into: 0 }]);
    run(1, [{ t: 'stop', group: 1 }]);
    run(14 * HZ);
    expect(sizes()).toEqual([
      [0, SPARKS - 100],
      [1, 100],
    ]);
  });

  it('the group you flew, stopped on its way, holds where it is (Groups, DEC-0131)', () => {
    const { sim, run, leader } = newSim();
    run(1, [{ t: 'mode', mode: 'send' }]);
    run(3 * HZ, [{ t: 'send', x: 2000, y: 0 }]);
    run(1, [{ t: 'stop', group: 0 }]);
    expect(sim.queries.getOrder({ kind: 'lead', x: 0, y: 0, arrived: false }).kind).toBe('hold');
    run(4 * HZ);
    expect(leader().speed).toBeLessThan(2);
    expect(leader().x).toBeLessThan(1000);
  });
});

describe('PH1.12 DEC-0072: names and colours', () => {
  it('new groups take star names and colours not in use; the first is Vega in gold (DEC-0131)', () => {
    const { sim, run } = newSim();
    run(1, [split(20, 500, 0), split(20, -500, 0), split(20, 0, 500)]);
    const list = sim.queries.getGroups(createGroupList());
    expect(Array.from(list.colour.slice(0, list.count))).toEqual([0, 1, 2, 3]);
    expect(sim.queries.getGroupName(0)).toBe('Vega');
    expect(sim.queries.getGroupName(2)).toBe('Altair');
    // A freed name is used again.
    run(1, [{ t: 'join', group: 1, into: 0 }]);
    run(16 * HZ);
    run(1, [split(20, 0, -500)]);
    expect(sim.queries.getGroupName(1)).toBe('Lyra');
  });

  it('any group can be renamed and recoloured, the first one too (DEC-0131)', () => {
    const { sim, run } = newSim();
    run(1, [split(20, 500, 0)]);
    run(1, [
      { t: 'name', group: 1, name: '  Scouts  ' },
      { t: 'colour', group: 1, colour: 5 },
      { t: 'name', group: 0, name: 'Home' },
      { t: 'colour', group: 0, colour: 3 },
      { t: 'name', group: 1, name: '   ' },
      { t: 'colour', group: 1, colour: 99 },
    ]);
    const list = sim.queries.getGroups(createGroupList());
    expect(sim.queries.getGroupName(1)).toBe('Scouts');
    expect(sim.queries.getGroupName(0)).toBe('Home');
    expect(list.colour[0]).toBe(3);
    expect(list.colour[1]).toBe(5);
  });

  it('once the star names run out, groups are numbered', () => {
    const { sim, run } = newSim();
    for (let g = 0; g < 14; g++) run(1, [split(5, 2000 + g * 300, 0)]);
    expect(sim.queries.getGroupName(11)).toBe('Alcor');
    expect(sim.queries.getGroupName(12)).toBe('Group 2');
    expect(sim.queries.getGroupName(13)).toBe('Group 3');
  });
});

describe('PH1.12 DEC-0068, DEC-0072: limits and replay', () => {
  it('with every slot in use, another split does nothing', () => {
    const { run, sizes } = newSim();
    for (let g = 1; g < MAX_GROUPS; g++) run(1, [split(5, 2000 + g * 300, 0)]);
    expect(sizes().length).toBe(MAX_GROUPS);
    run(1, [split(5, -900, 0)]);
    expect(sizes().length).toBe(MAX_GROUPS);
    expect(sizes()[0]).toEqual([0, SPARKS - 5 * (MAX_GROUPS - 1)]);
  });

  it('the same commands give the same world (SIM-02)', () => {
    const play = () => {
      const { sim, run } = newSim(true, 3);
      run(1, [split(120, 500, -300)]);
      run(3 * HZ, [split(40, -400, 200)]);
      run(HZ, [{ t: 'merge', groups: [1, 2] }]);
      run(HZ, [
        { t: 'stop', group: 1 },
        { t: 'name', group: 1, name: 'Kin' },
      ]);
      run(5 * HZ);
      const { posX, posY, group } = sim.queries.getSparkArrays();
      return [
        Array.from(posX.slice(0, SPARKS)),
        Array.from(posY.slice(0, SPARKS)),
        Array.from(group),
        [0, 1, 2].map((g) => sim.queries.getGroupName(g)),
      ];
    };
    expect(play()).toEqual(play());
  });

  it('sent groups never hit a planet below the safe speed (FLK-83)', () => {
    for (const seed of [1, 2, 5]) {
      const { tuning, sim, run } = newSim(true, seed);
      const hits = sim.createEventReader([EventType.Contact]);
      let hard = 0;
      const legs: [number, number][] = [
        [900, 300],
        [-600, 800],
        [200, -900],
      ];
      run(1, [split(150, 900, 300)]);
      run(1, [split(100, -900, -300)]);
      for (const [x, y] of legs) {
        run(1, [{ t: 'send', x, y, group: 1 }]);
        for (let t = 0; t < 20 * HZ; t++) {
          run(1);
          hits.open();
          while (hits.next()) if (hits.value > tuning.impact.soft) hard++;
        }
      }
      expect(hard).toBe(0);
    }
  });
});

describe('PH1.12 DEC-0072: the palette', () => {
  it('render has a colour for every group colour the sim gives', async () => {
    const { GROUP_COLOURS, GROUP_COLOUR_NAMES } = await import('../../src/render/group-colours');
    const { GROUP_COLOUR_COUNT } = await import('../../src/sim');
    expect(GROUP_COLOURS.length).toBe(GROUP_COLOUR_COUNT);
    expect(GROUP_COLOUR_NAMES.length).toBe(GROUP_COLOUR_COUNT);
  });
});
