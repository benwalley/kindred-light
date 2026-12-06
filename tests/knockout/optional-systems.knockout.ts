import { describe, expect, it } from 'vitest';
import { createTuning } from '../../src/config/tuning';
import { CORE_INVARIANTS } from '../../src/sim/invariants';
import { SYSTEMS, type PipelineOptions } from '../../src/sim/pipeline';
import {
  createState,
  PIPELINE_WRITES,
  STATE_FIELDS,
  type SimState,
  type StateField,
} from '../../src/sim/state';
import { optionalSystems, runKnockout } from './harness';

/**
 * MOD-07: the game builds and runs with each optional system switched off, and with all of
 * them off at once. A new optional system in `SYSTEMS` is picked up automatically.
 */
const SECONDS = 180;

const tuning = createTuning();
const options: PipelineOptions<SimState, StateField> = {
  systems: SYSTEMS,
  fields: STATE_FIELDS,
  pipelineWrites: PIPELINE_WRITES,
  tuningNamespaces: Object.keys(tuning),
  tuning,
  checks: true,
  invariants: CORE_INVARIANTS,
};
const optional = optionalSystems(options);

describe('MOD-07: knockout runs', () => {
  if (optional.length === 0) {
    it.todo('no optional systems in the pipeline yet');
    return;
  }

  it.each(optional)(`runs ${SECONDS} sim seconds with %s switched off`, (name) => {
    const state = runKnockout({ options, makeState: createState, off: [name], seconds: SECONDS });
    expect(state.tick).toBe(SECONDS * tuning.sim.hz);
  });

  it(`runs ${SECONDS} sim seconds with every optional system switched off`, () => {
    const state = runKnockout({ options, makeState: createState, off: optional, seconds: SECONDS });
    expect(state.tick).toBe(SECONDS * tuning.sim.hz);
  });
});
