import { createTuning, type Tuning } from '../../src/config/tuning';
import type { Invariant } from '../../src/sim/invariants';
import { createPipeline, type PipelineOptions } from '../../src/sim/pipeline';
import type { FieldInfo } from '../../src/sim/state';
import type { SimSystem, StepContext, SystemContract } from '../../src/sim/system';

/**
 * A small made-up state for testing the pipeline machinery before real systems exist:
 * `a`, `b` and `c` are rebuilt every step, `saved` persists between steps.
 */
export type FakeField = 'tick' | 'a' | 'b' | 'c' | 'saved';

export interface FakeState {
  tick: number;
  a: number;
  b: number;
  c: number;
  saved: number;
}

export const FAKE_FIELDS: Record<FakeField, FieldInfo> = {
  tick: { saved: true, note: 'tick' },
  a: { saved: false, note: 'step field a' },
  b: { saved: false, note: 'step field b' },
  c: { saved: false, note: 'step field c' },
  saved: { saved: true, note: 'saved field' },
};

export const fakeState = (): FakeState => ({ tick: 0, a: 0, b: 0, c: 0, saved: 0 });

export type FakeSystem = SimSystem<FakeState, FakeField>;

/** A system with an empty contract except for what is given. */
export function fakeSystem(
  contract: Partial<SystemContract<FakeField>> & { readonly name: string },
  step: (state: FakeState, ctx: StepContext) => void = () => undefined,
): FakeSystem {
  return {
    contract: {
      summary: `fake ${contract.name}`,
      reads: [],
      writes: [],
      commands: [],
      consumes: [],
      emits: [],
      tuning: [],
      content: [],
      optional: false,
      ...contract,
    },
    step,
  };
}

export function fakePipelineOptions(
  systems: readonly FakeSystem[],
  overrides: Partial<PipelineOptions<FakeState, FakeField>> = {},
): PipelineOptions<FakeState, FakeField> {
  const tuning: Tuning = overrides.tuning ?? createTuning();
  return {
    systems,
    fields: FAKE_FIELDS,
    pipelineWrites: ['tick'],
    tuningNamespaces: Object.keys(tuning),
    tuning,
    checks: true,
    invariants: [] as readonly Invariant<FakeState>[],
    ...overrides,
  };
}

export function fakePipeline(
  systems: readonly FakeSystem[],
  overrides: Partial<PipelineOptions<FakeState, FakeField>> = {},
) {
  return createPipeline(fakePipelineOptions(systems, overrides));
}
