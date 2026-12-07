import { describe, expect, it } from 'vitest';
import { createTuning, type Tuning } from '../../src/config/tuning';
import { createSim } from '../../src/sim';
import { EventType } from '../../src/sim/events';
import { InvariantError } from '../../src/sim/invariants';
import { SYSTEMS, validatePipeline } from '../../src/sim/pipeline';
import { createState, PIPELINE_WRITES, STATE_FIELDS } from '../../src/sim/state';
import type { SimSystem } from '../../src/sim/system';

/** A system that touches no state and emits one event a step. */
const pinger = (name: string, optional = true): SimSystem => ({
  contract: {
    name,
    summary: 'test pinger',
    reads: [],
    writes: [],
    commands: [],
    consumes: [],
    emits: [EventType.Healed],
    tuning: [],
    content: [],
    optional,
  },
  step: (_, ctx) => ctx.emit(EventType.Healed, 1, 2, ctx.tick),
});

describe('PH0.4 the game pipeline', () => {
  it('MOD-08: the game pipeline is valid', () => {
    const tuning = createTuning();
    expect(
      validatePipeline({
        systems: SYSTEMS,
        fields: STATE_FIELDS,
        pipelineWrites: PIPELINE_WRITES,
        tuningNamespaces: Object.keys(tuning),
      }),
    ).toEqual([]);
  });
});

describe('PH0.4 createSim', () => {
  it('steps the world and reports it through queries (MOD-06)', () => {
    const tuning = createTuning();
    const sim = createSim({ tuning, checks: true });
    for (let i = 0; i < 240; i++) sim.step();
    expect(sim.queries.getTick()).toBe(240);
    expect(sim.queries.getSimSeconds()).toBe(2);
    expect(sim.queries.getActiveSystems()).toEqual(SYSTEMS.map((s) => s.contract.name));
    expect(sim.halted).toBeUndefined();
  });

  it('TEC-04: event readers see what systems emitted in the last step', () => {
    const sim = createSim({ tuning: createTuning(), checks: true, systems: [pinger('ping')] });
    const reader = sim.createEventReader([EventType.Healed]);
    sim.step();
    sim.step();
    const seen: number[][] = [];
    reader.open();
    while (reader.next()) seen.push([reader.tick, reader.sparkId, reader.rockId, reader.value]);
    expect(seen).toEqual([
      [0, 1, 2, 0],
      [1, 1, 2, 1],
    ]);
  });

  it('MOD-07: switches optional systems with tuning.systems.<name>.enabled', () => {
    const tuning = createTuning() as Tuning & { systems: Record<string, { enabled: number }> };
    tuning.systems = { off: { enabled: 0 }, on: { enabled: 1 } };
    const sim = createSim({
      tuning,
      systems: [pinger('off'), pinger('on'), pinger('unlisted')],
    });
    sim.step();
    expect(sim.queries.getActiveSystems()).toEqual(['on', 'unlisted']);
    tuning.systems['off'] = { enabled: 1 };
    sim.step();
    expect(sim.queries.getActiveSystems()).toEqual(['off', 'on', 'unlisted']);
  });

  it('MOD-09: checks the state as loaded', () => {
    expect(() =>
      createSim({ tuning: createTuning(), checks: true, state: { ...createState(), tick: -1 } }),
    ).toThrow(/MOD-09 tick broken after load/);
  });

  it('MOD-09: a broken invariant halts the sim, naming the system; later steps do nothing', () => {
    const breaker: SimSystem = {
      ...pinger('breaker', false),
      step: (state) => {
        if (state.tick === 3) state.tick = Number.NaN;
      },
    };
    const sim = createSim({ tuning: createTuning(), checks: true, systems: [breaker] });
    for (let i = 0; i < 3; i++) sim.step();
    expect(() => sim.step()).toThrow(InvariantError);
    expect(sim.halted).toMatchObject({ system: 'breaker', invariant: 'MOD-09 tick' });
    expect(() => sim.step()).not.toThrow();
    expect(sim.queries.getTick()).toBeNaN();
  });
});
