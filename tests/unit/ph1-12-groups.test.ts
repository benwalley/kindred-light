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

/** A sim with `SPARKS` sparks in empty space unless `planets` (PH1.12, DEC-0066 to DEC-0068). */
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

const sendSome = (count: number, x: number, y: number, group = 0) =>
  ({ t: 'send', x, y, group, count }) as const;

describe('PH1.12 DEC-0066, DEC-0067: choosing how many to send', () => {
  it('splits that many off your group as a new group; you and the rest stay', () => {
    const { run, sizes, find, leader } = newSim();
    run(2 * HZ);
    const before = leader();
    run(1, [sendSome(150, 600, 0)]);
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
    run(1, [sendSome(150, 600, -200)]);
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
    run(1, [sendSome(10_000, 500, 0)]);
    expect(sizes()).toEqual([
      [0, 1],
      [1, SPARKS - 1],
    ]);
  });

  it('a count of none, or a broken command, does nothing', () => {
    const { run, sizes } = newSim();
    run(1, [
      sendSome(0, 500, 0),
      sendSome(-5, 500, 0),
      { t: 'send', x: Number.NaN, y: 0, group: 0, count: 10 },
      { t: 'send', x: 100, y: 0, group: 7, count: 10 },
      { t: 'join', group: 0 },
      { t: 'join', group: 9 },
    ]);
    expect(sizes()).toEqual([[0, SPARKS]]);
  });

  it('the card shows exactly who would go (UI-006)', () => {
    const { sim, run } = newSim();
    run(HZ);
    const chosen = new Uint8Array(SPARKS);
    const m = sim.queries.chooseSent(0, 120, chosen);
    expect(m).toBe(120);
    // Never you.
    expect(chosen[sim.queries.getLeader(createLeaderSummary()).index]).toBe(0);
    run(1, [sendSome(120, 500, 0)]);
    const { group } = sim.queries.getSparkArrays();
    for (let i = 0; i < SPARKS; i++) expect(group[i] === 1).toBe(chosen[i] === 1);
  });
});

describe('PH1.12 CTL-16: sent groups', () => {
  it('a sent group sent again goes as it is', () => {
    const { run, sizes, find } = newSim();
    run(1, [sendSome(100, 400, 0)]);
    run(8 * HZ, [{ t: 'send', x: 400, y: 300, group: 1 }]);
    expect(sizes()).toEqual([
      [0, SPARKS - 100],
      [1, 100],
    ]);
    run(1, [{ t: 'send', x: 400, y: 600, group: 1, count: 100 }]);
    expect(sizes()).toEqual([
      [0, SPARKS - 100],
      [1, 100],
    ]);
    expect(find(1)?.moving).toBe(true);
  });

  it('part of a sent group splits off; its leader stays with the rest', () => {
    const { run, sizes, find } = newSim();
    run(1, [sendSome(100, 400, 0)]);
    run(6 * HZ);
    const lead = find(1)?.leader;
    run(1, [sendSome(30, 400, 400, 1)]);
    expect(sizes()).toEqual([
      [0, SPARKS - 100],
      [1, 70],
      [2, 30],
    ]);
    expect(find(1)?.leader).toBe(lead);
  });

  it('called back, a group comes to you and joins your group', () => {
    const { run, sizes, find } = newSim();
    run(1, [sendSome(100, 700, 0)]);
    run(12 * HZ);
    expect(find(1)?.moving).toBe(false);
    run(1, [{ t: 'join', group: 1 }]);
    expect(find(1)?.kind).toBe(GroupKind.join);
    run(14 * HZ);
    expect(sizes()).toEqual([[0, SPARKS]]);
  });

  it('called back with a count, only that many come', () => {
    const { run, sizes } = newSim();
    run(1, [sendSome(100, 700, 0)]);
    run(12 * HZ);
    run(1, [{ t: 'join', group: 1, count: 40 }]);
    expect(sizes()).toEqual([
      [0, SPARKS - 100],
      [1, 60],
      [2, 40],
    ]);
    run(14 * HZ);
    expect(sizes()).toEqual([
      [0, SPARKS - 60],
      [1, 60],
    ]);
  });
});

describe('PH1.12 FLK-86: gathering', () => {
  it('a group arriving beside a resting group joins it', () => {
    const { run, sizes } = newSim();
    run(1, [sendSome(100, 700, 0)]);
    run(12 * HZ);
    run(1, [sendSome(80, 700, 40)]);
    run(14 * HZ);
    expect(sizes()).toEqual([
      [0, SPARKS - 180],
      [1, 180],
    ]);
  });

  it('a group arriving far from others stays its own', () => {
    const { run, sizes } = newSim();
    run(1, [sendSome(100, 700, 0)]);
    run(1, [sendSome(80, -700, 0)]);
    run(14 * HZ);
    expect(sizes()).toEqual([
      [0, SPARKS - 180],
      [1, 100],
      [2, 80],
    ]);
  });

  it('your group, sent beside a resting group, takes it in', () => {
    const { run, sizes } = newSim();
    run(1, [sendSome(100, 500, 0)]);
    run(10 * HZ);
    run(1, [{ t: 'mode', mode: 'send' }]);
    run(14 * HZ, [{ t: 'send', x: 500, y: 60 }]);
    expect(sizes()).toEqual([[0, SPARKS]]);
  });

  it('passing by takes no one in', () => {
    const { tuning, sim, run, sizes } = newSim();
    run(1, [sendSome(100, 300, 0)]);
    run(8 * HZ);
    // Fly straight through the resting group in Lead.
    const { velX } = sim.queries.getSparkArrays();
    velX[0] = tuning.lead.topSpeed * 0.5;
    run(4 * HZ);
    expect(sizes()).toEqual([
      [0, SPARKS - 100],
      [1, 100],
    ]);
  });
});

describe('PH1.12 DEC-0068: limits and replay', () => {
  it('with every slot in use, another split does nothing', () => {
    const { run, sizes } = newSim();
    for (let g = 1; g < MAX_GROUPS; g++) run(1, [sendSome(5, 2000 + g * 300, 0)]);
    expect(sizes().length).toBe(MAX_GROUPS);
    run(1, [sendSome(5, -900, 0)]);
    expect(sizes().length).toBe(MAX_GROUPS);
    expect(sizes()[0]).toEqual([0, SPARKS - 5 * (MAX_GROUPS - 1)]);
  });

  it('the same commands give the same world (SIM-02)', () => {
    const play = () => {
      const { sim, run } = newSim(true, 3);
      run(1, [sendSome(120, 500, -300)]);
      run(3 * HZ, [sendSome(40, -400, 200)]);
      run(HZ, [{ t: 'join', group: 1, count: 30 }]);
      run(5 * HZ);
      const { posX, posY, group } = sim.queries.getSparkArrays();
      return [
        Array.from(posX.slice(0, SPARKS)),
        Array.from(posY.slice(0, SPARKS)),
        Array.from(group),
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
      run(1, [sendSome(150, 900, 300)]);
      run(1, [sendSome(100, -900, -300)]);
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
