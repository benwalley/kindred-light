import { describe, expect, it } from 'vitest';
import { createTuning, type Tuning } from '../../src/config/tuning';
import { setTuningValue } from '../../src/config/tuning-paths';
import { createMoteList, createRockList, createSim, EventType, type Command } from '../../src/sim';
import { MoteField } from '../../src/sim/motes/field';
import { IdSet } from '../../src/sim/motes/taken';
import { SPEND_EVERY } from '../../src/sim/light/system';
import type { createState } from '../../src/sim/state';
import { GONE, LIGHT_MAX } from '../../src/sim/state';
import { emptySpace } from '../support/space';

/**
 * PH2.5 (DEC-0097, DEC-0098): loose light motes lie in the dark, placed from the seed; a spark
 * passing within `motes.reach` gathers one, and its light goes into one shared pool (LGT-13),
 * which flows into hurt sparks on its own (Auto, LGT-15).
 */

type State = ReturnType<typeof createState>;
type Untimed<C = Command> = C extends unknown ? Omit<C, 'tick'> : never;
const SPARKS = 40;

/** One still mote in every tile, at a place from the seed: easy to find and to fly onto. */
function oneMoteATile(t: Tuning): void {
  emptySpace(t);
  setTuningValue(t, 'motes.driftChance', 1);
  setTuningValue(t, 'motes.driftSize', 1);
  setTuningValue(t, 'motes.loneChance', 0);
  setTuningValue(t, 'motes.wander', 0);
  setTuningValue(t, 'motes.clearStart', 0);
  // No lit zone either: its healing (PH2.4) would mix with the pool's.
  setTuningValue(t, 'heal.zoneRadius', 0);
}

function world(setup: (t: Tuning) => void = oneMoteATile, isEnabled?: (name: string) => boolean) {
  const tuning = createTuning();
  setup(tuning);
  const sim = createSim({
    tuning,
    sparks: SPARKS,
    seed: 7,
    checks: true,
    ...(isEnabled ? { isEnabled } : {}),
  });
  const state = sim.queries.getSparkArrays() as unknown as State;
  const step = (commands: Untimed[] = []) =>
    sim.step(commands.map((c) => ({ ...c, tick: sim.queries.getTick() }) as Command));
  const run = (seconds: number) => {
    for (let k = 0; k < Math.round(seconds * tuning.sim.hz); k++) step();
  };
  /** Puts every spark, at rest, on world point (`x`, `y`): only tests write the state. */
  const moveTo = (x: number, y: number) => {
    for (let i = 0; i < SPARKS; i++) {
      state.posX[i] = x + (i % 5) - 2;
      state.posY[i] = y + Math.floor(i / 5) - 4;
      state.velX[i] = state.velY[i] = 0;
    }
  };
  /** The motes not yet gathered round (`x`, `y`). */
  const motesNear = (x: number, y: number, r: number) =>
    sim.queries.getMotes(x - r, y - r, x + r, y + r, sim.queries.getSimSeconds(), createMoteList());
  const lights = () => Array.from(state.light.subarray(0, SPARKS));
  return { tuning, sim, state, step, run, moveTo, motesNear, lights };
}

describe('PH2.5 LGT-13: loose light motes and the pool', () => {
  it('SIM-03, SIM-06: the same seed and tuning place the same motes; another seed moves them', () => {
    const t = createTuning();
    const a = new MoteField().gather(
      1,
      t.motes,
      t.field,
      0,
      new IdSet(),
      -5000,
      -5000,
      5000,
      5000,
      createMoteList(),
    );
    const b = new MoteField().gather(
      1,
      t.motes,
      t.field,
      0,
      new IdSet(),
      -5000,
      -5000,
      5000,
      5000,
      createMoteList(),
    );
    const c = new MoteField().gather(
      2,
      t.motes,
      t.field,
      0,
      new IdSet(),
      -5000,
      -5000,
      5000,
      5000,
      createMoteList(),
    );
    expect(a.count).toBeGreaterThan(50);
    expect(Array.from(b.id.subarray(0, b.count))).toEqual(Array.from(a.id.subarray(0, a.count)));
    expect(Array.from(b.x.subarray(0, b.count))).toEqual(Array.from(a.x.subarray(0, a.count)));
    expect(Array.from(c.x.subarray(0, c.count))).not.toEqual(Array.from(a.x.subarray(0, a.count)));
    // IDs are unique.
    expect(new Set(a.id.subarray(0, a.count)).size).toBe(a.count);
  });

  it('UI-014: motes lie out in the dark, clear of the start planet and off every planet', () => {
    const t = createTuning();
    const motes = new MoteField().gather(
      7,
      t.motes,
      t.field,
      37.5,
      new IdSet(),
      -6000,
      -6000,
      6000,
      6000,
      createMoteList(),
    );
    const rocks = createRockList();
    const { sim } = world(() => undefined);
    sim.queries.getRocks(-6200, -6200, 6200, 6200, 0, rocks);
    expect(rocks.count).toBeGreaterThan(20);
    for (let k = 0; k < motes.count; k++) {
      const x = motes.x[k] ?? 0;
      const y = motes.y[k] ?? 0;
      const fromStart = Math.hypot(x - t.field.startPlanetX, y - t.field.startPlanetY);
      expect(fromStart).toBeGreaterThanOrEqual(t.motes.clearStart - 1e-6);
      for (let j = 0; j < rocks.count; j++) {
        const d = Math.hypot(x - (rocks.x[j] ?? 0), y - (rocks.y[j] ?? 0));
        expect(d).toBeGreaterThanOrEqual((rocks.r[j] ?? 0) + t.motes.rockGap - 1e-6);
      }
    }
  });

  it('LGT-13: a spark passing close gathers a mote; its light goes into the pool, once', () => {
    const { tuning, sim, state, step, moveTo, motesNear } = world();
    const near = motesNear(2500, 2500, 2000);
    expect(near.count).toBeGreaterThan(0);
    const x = near.x[0] ?? 0;
    const y = near.y[0] ?? 0;
    const id = near.id[0] ?? 0;
    const events = sim.createEventReader([EventType.MoteTaken]);
    const before = state.light.slice(0, SPARKS);
    moveTo(x, y);
    step();
    events.open();
    const taken: number[] = [];
    while (events.next()) {
      taken.push(events.rockId);
      expect(events.value).toBe(tuning.motes.worth);
      expect(state.group[events.sparkId]).not.toBe(GONE);
    }
    expect(taken).toEqual([id]);
    expect(state.pool).toBe(tuning.motes.worth);
    // The light goes into the pool, not into any spark (they were full anyway).
    expect(Array.from(state.light.subarray(0, SPARKS))).toEqual(Array.from(before));
    // Gone for good (OQ-36): not listed, not gathered again.
    expect(Array.from(motesNear(x, y, 50).id.subarray(0, motesNear(x, y, 50).count))).not.toContain(
      id,
    );
    step();
    step();
    expect(state.pool).toBe(tuning.motes.worth);
    expect(state.motesTaken.has(id)).toBe(true);
  });

  it('LGT-13: a mote just out of reach is left; it is gathered only within motes.reach', () => {
    const { tuning, state, step, moveTo, motesNear } = world();
    const near = motesNear(2500, 2500, 2000);
    const x = near.x[0] ?? 0;
    const y = near.y[0] ?? 0;
    // The flock's nearest spark sits reach + 3 px away.
    moveTo(x + tuning.motes.reach + 3 + 2, y + 4 + 0);
    step();
    expect(state.pool).toBe(0);
  });

  it('works as well far out in the world as near the start (DEC-0079)', () => {
    const { tuning, state, step, moveTo, motesNear } = world();
    const near = motesNear(3e6, -2e6, 1500);
    expect(near.count).toBeGreaterThan(0);
    moveTo(near.x[0] ?? 0, near.y[0] ?? 0);
    step();
    expect(state.pool).toBe(tuning.motes.worth);
  });

  it('LGT-15: Auto pours the pool into hurt sparks, never past full; nothing is lost or made', () => {
    const { tuning, state, run, step, lights } = world();
    step([{ t: 'debugLight', x: 0, y: 0, radius: 1e5, amount: -50, falloff: 0 }]);
    const hurtBefore = lights().reduce((s, l) => s + (LIGHT_MAX - l), 0);
    state.pool = 300;
    const sumBefore = lights().reduce((s, l) => s + l, 0) + state.pool;
    run(SPEND_EVERY * 2);
    const sumAfter = lights().reduce((s, l) => s + l, 0) + state.pool;
    expect(sumAfter).toBeCloseTo(sumBefore, 3);
    expect(state.pool).toBeCloseTo(0, 6);
    expect(hurtBefore).toBeGreaterThan(300);
    for (const l of lights()) expect(l).toBeLessThanOrEqual(LIGHT_MAX);
    // At most motes.autoRate a second each.
    for (const l of lights())
      expect(l - 50).toBeLessThanOrEqual(tuning.motes.autoRate * SPEND_EVERY * 2 + 1e-3);
  });

  it('LGT-15: Auto heals every hurt spark to full when the pool holds enough, and leaves the rest', () => {
    const { state, run, step, lights } = world();
    step([{ t: 'debugLight', x: 0, y: 0, radius: 1e5, amount: -10, falloff: 0 }]);
    const missing = lights().reduce((s, l) => s + (LIGHT_MAX - l), 0);
    state.pool = missing + 123;
    run(2);
    for (const l of lights()) expect(l).toBeCloseTo(LIGHT_MAX, 4);
    expect(state.pool).toBeCloseTo(123, 3);
  });

  it('LGT-15: with motes.spend none the pool only gathers', () => {
    const { state, run, step, lights } = world((t) => {
      oneMoteATile(t);
      setTuningValue(t, 'motes.spend', 1);
    });
    step([{ t: 'debugLight', x: 0, y: 0, radius: 1e5, amount: -30, falloff: 0 }]);
    const before = lights();
    state.pool = 500;
    run(2);
    expect(lights()).toEqual(before);
    expect(state.pool).toBe(500);
  });

  it('with Motes switched off nothing is gathered (MOD-07)', () => {
    const { state, step, moveTo, motesNear } = world(oneMoteATile, (name) => name !== 'motes');
    const near = motesNear(2500, 2500, 2000);
    moveTo(near.x[0] ?? 0, near.y[0] ?? 0);
    step();
    step();
    expect(state.pool).toBe(0);
    expect(state.motesTaken.size).toBe(0);
  });
});
