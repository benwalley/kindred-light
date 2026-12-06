import { createPipeline, type PipelineOptions } from '../../src/sim/pipeline';

/**
 * Knockout runs (MOD-07, testing-strategy.md#knockout-tests): switch optional systems off and
 * check the rest still builds and runs with debug checks on. A failure means some system
 * depends on a switched-off one without saying so in its contract.
 *
 * Save and reload with the system off join the run once saves exist (PH4.5).
 */
export interface KnockoutRun<S, F extends string> {
  /** The pipeline to test; `isEnabled` is replaced by the knockout. */
  readonly options: PipelineOptions<S, F>;
  readonly makeState: () => S;
  /** Systems to switch off. */
  readonly off: readonly string[];
  /** Sim seconds to run. */
  readonly seconds: number;
}

/** Builds and runs the pipeline with `off` switched off. Throws on any problem. */
export function runKnockout<S extends { tick: number }, F extends string>(
  run: KnockoutRun<S, F>,
): S {
  const off = new Set(run.off);
  const known = new Set(run.options.systems.map((s) => s.contract.name));
  for (const name of off) if (!known.has(name)) throw new Error(`No system named ${name}`);

  const pipeline = createPipeline({
    ...run.options,
    checks: true,
    isEnabled: (name) => !off.has(name),
  });
  const state = run.makeState();
  pipeline.checkInvariants(state, 'load');
  const ticks = Math.round(run.seconds * run.options.tuning.sim.hz);
  for (let i = 0; i < ticks; i++) pipeline.step(state, []);
  return state;
}

/** The names of the optional systems in a system list. */
export function optionalSystems<S, F extends string>(options: PipelineOptions<S, F>): string[] {
  return options.systems.filter((s) => s.contract.optional).map((s) => s.contract.name);
}
