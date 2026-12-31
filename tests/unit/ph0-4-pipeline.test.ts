import { describe, expect, it } from 'vitest';
import type { Command } from '../../src/sim/commands';
import { EventType, NO_ID } from '../../src/sim/events';
import { InvariantError, type Invariant } from '../../src/sim/invariants';
import { ContractError, PipelineError, validatePipeline } from '../../src/sim/pipeline';
import {
  fakePipeline,
  fakePipelineOptions,
  fakeState,
  fakeSystem,
  type FakeState,
  type FakeSystem,
} from '../support/fake-sim';

const problemsOf = (systems: FakeSystem[], enabled?: boolean[]) =>
  validatePipeline(fakePipelineOptions(systems), enabled);

describe('PH0.4 pipeline validation (MOD-08)', () => {
  it('accepts an empty pipeline', () => {
    expect(problemsOf([])).toEqual([]);
  });

  it('accepts reads of earlier writes, own fields and saved fields written later', () => {
    const problems = problemsOf([
      fakeSystem({ name: 'first', writes: ['a'], reads: ['saved'] }),
      fakeSystem({ name: 'second', reads: ['a', 'b', 'tick'], writes: ['b'] }),
      fakeSystem({ name: 'third', writes: ['saved'] }),
    ]);
    expect(problems).toEqual([]);
  });

  it('MOD-02: rejects two writers of one field, including the pipeline', () => {
    expect(
      problemsOf([
        fakeSystem({ name: 'one', writes: ['a'] }),
        fakeSystem({ name: 'two', writes: ['a', 'tick'] }),
      ]),
    ).toEqual([
      'MOD-02: "a" has two writers: one and two',
      'MOD-02: "tick" has two writers: the pipeline and two',
    ]);
  });

  it('MOD-08: rejects reading a step field before its writer runs', () => {
    expect(
      problemsOf([
        fakeSystem({ name: 'reader', reads: ['a'] }),
        fakeSystem({ name: 'writer', writes: ['a'] }),
      ]),
    ).toEqual(['MOD-08: reader reads "a" before writer writes it this step']);
  });

  it('MOD-08: rejects reading a field that nobody writes', () => {
    expect(problemsOf([fakeSystem({ name: 'reader', reads: ['c'] })])).toEqual([
      'MOD-08: reader reads "c", but no system writes it',
    ]);
  });

  it('MOD-01: rejects unknown fields, bad or repeated names and repeated entries', () => {
    const unknown = 'nope' as 'a';
    expect(
      problemsOf([
        fakeSystem({ name: 'Bad-name', writes: [unknown] }),
        fakeSystem({ name: 'twin', reads: [unknown] }),
        fakeSystem({ name: 'twin', emits: [EventType.Impact, EventType.Impact] }),
      ]),
    ).toEqual([
      'MOD-01: system name "Bad-name" must be camelCase',
      'MOD-01: Bad-name writes "nope", which is not a state field',
      'MOD-01: two systems are named "twin"',
      `MOD-01: twin lists ${EventType.Impact} twice in emits`,
      'MOD-01: twin reads "nope", which is not a state field',
    ]);
  });

  it('MOD-05: rejects consuming an event type that nothing emits', () => {
    expect(problemsOf([fakeSystem({ name: 'light', consumes: [EventType.LightDelta] })])).toEqual([
      'MOD-05: light consumes LightDelta, but no system emits it',
    ]);
  });

  it('MOD-05: accepts consuming an event type emitted by a later system (arrives next step)', () => {
    const problems = problemsOf([
      fakeSystem({ name: 'light', consumes: [EventType.LightDelta] }),
      fakeSystem({ name: 'gloom', emits: [EventType.LightDelta] }),
    ]);
    expect(problems).toEqual([]);
  });

  it('MOD-11: rejects tuning namespaces that tuning.ts does not have', () => {
    expect(problemsOf([fakeSystem({ name: 'flock', tuning: ['sim', 'nosuchspace'] })])).toEqual([
      "MOD-11: flock reads tuning.nosuchspace, which tuning.ts doesn't have",
    ]);
  });

  it('MOD-07: rejects switching off a required system', () => {
    expect(problemsOf([fakeSystem({ name: 'core' })], [false])).toEqual([
      "MOD-07: core is required and can't be switched off",
    ]);
  });

  it('MOD-07: rejects a switched-off writer of a step field that a running system reads', () => {
    const systems = [
      fakeSystem({ name: 'extra', optional: true, writes: ['a', 'saved'] }),
      fakeSystem({ name: 'user', reads: ['a', 'saved'] }),
    ];
    expect(problemsOf(systems, [true, true])).toEqual([]);
    expect(problemsOf(systems, [false, true])).toEqual([
      'MOD-07: user reads "a", which extra rebuilds every step, but extra is switched off',
    ]);
  });

  it('MOD-07: a consumer of a switched-off emitter is fine; it just gets no events', () => {
    const systems = [
      fakeSystem({ name: 'gloom', optional: true, emits: [EventType.Freed] }),
      fakeSystem({ name: 'social', consumes: [EventType.Freed] }),
    ];
    expect(problemsOf(systems, [false, true])).toEqual([]);
  });

  it('createPipeline throws a PipelineError listing every problem', () => {
    const build = () =>
      fakePipeline([
        fakeSystem({ name: 'one', writes: ['a'] }),
        fakeSystem({ name: 'two', writes: ['a'], reads: ['c'] }),
      ]);
    expect(build).toThrow(PipelineError);
    expect(build).toThrow(/two writers[\s\S]*no system writes it/);
  });
});

describe('PH0.4 pipeline step', () => {
  it('runs every system in order, then advances the tick', () => {
    const calls: string[] = [];
    const record = (name: string) => (s: FakeState, ctx: { tick: number; dt: number }) =>
      calls.push(`${name}@${ctx.tick}/${s.tick} dt=${ctx.dt.toFixed(6)}`);
    const pipeline = fakePipeline([
      fakeSystem({ name: 'first' }, record('first')),
      fakeSystem({ name: 'second' }, record('second')),
    ]);
    const state = fakeState();
    pipeline.step(state, []);
    pipeline.step(state, []);
    expect(state.tick).toBe(2);
    expect(calls).toEqual([
      'first@0/0 dt=0.008333',
      'second@0/0 dt=0.008333',
      'first@1/1 dt=0.008333',
      'second@1/1 dt=0.008333',
    ]);
    expect(pipeline.active).toEqual(['first', 'second']);
  });

  it('gives each system only the command types in its contract', () => {
    const seen: string[] = [];
    const pipeline = fakePipeline([
      fakeSystem({ name: 'input', commands: ['thrust'] }, (_, ctx) => {
        for (const c of ctx.commands) seen.push(c.t);
      }),
    ]);
    const commands: Command[] = [
      { t: 'thrust', tick: 0, angle: 0, strength: 1 },
      { t: 'give', tick: 0, rockId: 1, x: 0, y: 0, amount: 2 },
    ];
    pipeline.step(fakeState(), commands);
    expect(seen).toEqual(['thrust']);
  });

  it('SIM-02: with checks on, refuses a command meant for another tick', () => {
    const pipeline = fakePipeline([]);
    expect(() =>
      pipeline.step(fakeState(), [{ t: 'thrust', tick: 5, angle: 0, strength: 1 }]),
    ).toThrow(ContractError);
  });

  describe('events between systems (MOD-05)', () => {
    /** Emits `type` every step with the tick as value, and records what `listener` reads. */
    function setup() {
      const log: string[] = [];
      const listen = (name: string) => (_: FakeState, ctx: Parameters<FakeSystem['step']>[1]) => {
        while (ctx.events.next()) log.push(`${name} t${ctx.tick} got ${ctx.events.value}`);
      };
      const pipeline = fakePipeline([
        fakeSystem({ name: 'early', consumes: [EventType.LightDelta] }, listen('early')),
        fakeSystem({ name: 'emitter', emits: [EventType.LightDelta, EventType.Impact] }, (_, ctx) =>
          ctx.emit(EventType.LightDelta, 7, NO_ID, ctx.tick),
        ),
        fakeSystem({ name: 'late', consumes: [EventType.LightDelta] }, listen('late')),
        fakeSystem({ name: 'deaf', consumes: [EventType.Impact] }, listen('deaf')),
      ]);
      return { log, pipeline };
    }

    it('a later system sees the event in the same step; an earlier one on the next step', () => {
      const { log, pipeline } = setup();
      const state = fakeState();
      for (let i = 0; i < 3; i++) pipeline.step(state, []);
      expect(log).toEqual([
        'late t0 got 0',
        'early t1 got 0',
        'late t1 got 1',
        'early t2 got 1',
        'late t2 got 2',
      ]);
    });

    it('records the tick, spark and emitting system with each event', () => {
      const { pipeline } = setup();
      const state = fakeState();
      pipeline.step(state, []);
      const { events } = pipeline;
      const i = events.indexOf(events.stepStart);
      expect([events.tick[i], events.sparkId[i], events.source[i]]).toEqual([0, 7, 1]);
    });
  });

  it('MOD-01: with checks on, refuses an event type the contract does not list', () => {
    const loud = fakeSystem({ name: 'loud' }, (_, ctx) => ctx.emit(EventType.Freed));
    expect(() => fakePipeline([loud]).step(fakeState(), [])).toThrow(
      "MOD-01: loud emitted Freed, which its contract doesn't list in emits",
    );
    expect(() => fakePipeline([loud], { checks: false }).step(fakeState(), [])).not.toThrow();
  });

  describe('debug invariants (MOD-09)', () => {
    const positiveA: Invariant<FakeState> = {
      id: 'TEST a positive',
      check: (s) => (s.a >= 0 ? undefined : `a is ${s.a}`),
    };
    const systems = [
      fakeSystem({ name: 'fine', writes: ['b'] }),
      fakeSystem({ name: 'breaker', writes: ['a'] }, (s) => {
        s.a = s.tick === 2 ? -1 : 1;
      }),
    ];

    it('stops at the first broken invariant and names the system that broke it', () => {
      const pipeline = fakePipeline(systems, { invariants: [positiveA] });
      const state = fakeState();
      pipeline.step(state, []);
      pipeline.step(state, []);
      let error: unknown;
      try {
        pipeline.step(state, []);
      } catch (e) {
        error = e;
      }
      expect(error).toBeInstanceOf(InvariantError);
      expect(error).toMatchObject({ system: 'breaker', invariant: 'TEST a positive', tick: 2 });
      expect(String(error)).toContain('TEST a positive broken after breaker at tick 2: a is -1');
    });

    it('does not check invariants with checks off', () => {
      const pipeline = fakePipeline(systems, { invariants: [positiveA], checks: false });
      const state = fakeState();
      for (let i = 0; i < 4; i++) pipeline.step(state, []);
      expect(state.tick).toBe(4);
    });
  });

  describe('switching optional systems (MOD-07)', () => {
    it('picks up a switch before the next step, and a re-enabled system skips old events', () => {
      const switches = { extra: true };
      const log: string[] = [];
      const pipeline = fakePipeline(
        [
          fakeSystem({ name: 'emitter', emits: [EventType.Healed] }, (_, ctx) =>
            ctx.emit(EventType.Healed, NO_ID, NO_ID, ctx.tick),
          ),
          fakeSystem({ name: 'extra', optional: true, consumes: [EventType.Healed] }, (_, ctx) => {
            while (ctx.events.next()) log.push(`t${ctx.tick} got ${ctx.events.value}`);
          }),
        ],
        { isEnabled: (name) => switches[name as 'extra'] ?? true },
      );
      const state = fakeState();
      pipeline.step(state, []);
      switches.extra = false;
      pipeline.step(state, []);
      expect(pipeline.active).toEqual(['emitter']);
      switches.extra = true;
      pipeline.step(state, []);
      expect(pipeline.active).toEqual(['emitter', 'extra']);
      expect(log).toEqual(['t0 got 0', 't2 got 2']);
    });

    it('refuses a switch that leaves a running system without its inputs', () => {
      let on = true;
      const pipeline = fakePipeline(
        [
          fakeSystem({ name: 'extra', optional: true, writes: ['a'] }),
          fakeSystem({ name: 'user', reads: ['a'] }),
        ],
        { isEnabled: () => on },
      );
      pipeline.step(fakeState(), []);
      on = false;
      expect(() => pipeline.step(fakeState(), [])).toThrow(PipelineError);
    });
  });
});
