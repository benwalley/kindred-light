import { expect, it } from 'vitest';
import { createTuning } from '../../src/config/tuning';
import { createSim } from '../../src/sim';
import { EventType } from '../../src/sim/events';
import { SYSTEMS } from '../../src/sim/pipeline';
import { STATE_FIELDS, type SimState, type StateField } from '../../src/sim/state';
import type { SimSystem } from '../../src/sim/system';
import { contractSuite } from './harness';

/**
 * Every system in the game's pipeline keeps the system contract (MOD-01, MOD-04). Adding a
 * system to `SYSTEMS` runs it through these checks.
 *
 * A system writes only the fields it owns (MOD-02): checked by comparing every other field
 * before and after each of its turns, through a flight with pushes (PH1.8).
 */
const SECONDS = 2;

const implementations = Object.fromEntries(
  SYSTEMS.map((system): [string, () => SimSystem] => [system.contract.name, () => system]),
);

/** Runs the game's pipeline with debug checks and returns every event emitted. */
function runGame(ticks: number): number[][] {
  const tuning = createTuning();
  const sim = createSim({ tuning, checks: true });
  const reader = sim.createEventReader(Object.values(EventType));
  const events: number[][] = [];
  for (let i = 0; i < ticks; i++) {
    sim.step();
    reader.open();
    while (reader.next()) {
      events.push([reader.tick, reader.type, reader.sparkId, reader.rockId, reader.value]);
    }
  }
  return events;
}

/** A deep copy of every field but `skip`, to compare. */
function snapshot(state: SimState, skip: readonly string[]): Record<string, unknown> {
  const copy = (value: unknown): unknown => {
    if (ArrayBuffer.isView(value)) return Array.from(value as unknown as ArrayLike<number>);
    if (typeof value === 'object' && value !== null) {
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, copy(v)]));
    }
    return value;
  };
  const out: Record<string, unknown> = {};
  for (const field of Object.keys(STATE_FIELDS) as StateField[]) {
    if (!skip.includes(field)) out[field] = copy(state[field]);
  }
  return out;
}

contractSuite('SimSystem', implementations, (make) => {
  it('MOD-01: declares a summary and a camelCase name', () => {
    const { contract } = make();
    expect(contract.name).toMatch(/^[a-z][A-Za-z0-9]*$/);
    expect(contract.summary.trim()).not.toBe('');
  });

  it('MOD-01: reads only tuning namespaces that exist (MOD-11)', () => {
    const namespaces = Object.keys(createTuning());
    for (const namespace of make().contract.tuning) expect(namespaces).toContain(namespace);
  });

  it('MOD-02: writes only the fields it owns', () => {
    const system = make();
    const { writes } = system.contract;
    let turns = 0;
    const watched: SimSystem = {
      contract: system.contract,
      step(state, ctx) {
        // The pipeline advances the tick after every system has run.
        const before = snapshot(state, writes);
        system.step(state, ctx);
        expect(snapshot(state, writes)).toEqual(before);
        turns++;
      },
    };
    const sim = createSim({
      tuning: createTuning(),
      checks: true,
      systems: SYSTEMS.map((s) => (s === system ? watched : s)),
    });
    for (let i = 0; i < 40; i++) {
      const tick = sim.queries.getTick();
      sim.step(i % 10 === 0 ? [{ t: 'thrust', tick, angle: i / 7, strength: 0.8 }] : []);
    }
    expect(turns).toBe(40);
  });

  it(`MOD-09, SIM-02: runs ${SECONDS} sim seconds with debug checks, deterministically`, () => {
    const ticks = SECONDS * createTuning().sim.hz;
    expect(runGame(ticks)).toEqual(runGame(ticks));
  });
});
