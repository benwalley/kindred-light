import { expect, it } from 'vitest';
import { createTuning } from '../../src/config/tuning';
import { createSim } from '../../src/sim';
import { EventType } from '../../src/sim/events';
import { SYSTEMS } from '../../src/sim/pipeline';
import type { SimSystem } from '../../src/sim/system';
import { contractSuite } from './harness';

/**
 * Every system in the game's pipeline keeps the system contract (MOD-01, MOD-04). Adding a
 * system to `SYSTEMS` runs it through these checks.
 *
 * To come with the spark arrays (PH1.2): a system writes only the fields it owns (MOD-02),
 * checked by comparing every other field before and after its turn.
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

  it(`MOD-09, SIM-02: runs ${SECONDS} sim seconds with debug checks, deterministically`, () => {
    const ticks = SECONDS * createTuning().sim.hz;
    expect(runGame(ticks)).toEqual(runGame(ticks));
  });
});
