import { describe, expect, it } from 'vitest';
import { PipelineError } from '../../src/sim/pipeline';
import { optionalSystems, runKnockout } from '../knockout/harness';
import { fakePipelineOptions, fakeState, fakeSystem } from '../support/fake-sim';

/**
 * The knockout harness (MOD-07) must catch a hidden dependency on an optional system before
 * real optional systems exist, so it is tested here against made-up systems.
 */
describe('PH0.4 knockout harness', () => {
  const extra = fakeSystem({ name: 'extra', optional: true, writes: ['a'] }, (s) => {
    s.a = 1;
  });

  it('finds the optional systems', () => {
    const options = fakePipelineOptions([extra, fakeSystem({ name: 'core' })]);
    expect(optionalSystems(options)).toEqual(['extra']);
  });

  it('runs the pipeline for the given sim time with the system off', () => {
    const options = fakePipelineOptions([extra, fakeSystem({ name: 'core' })]);
    const state = runKnockout({ options, makeState: fakeState, off: ['extra'], seconds: 1 });
    expect(state.tick).toBe(120);
    expect(state.a).toBe(0);
  });

  it('fails when another system depends on the switched-off one without saying so', () => {
    const options = fakePipelineOptions([extra, fakeSystem({ name: 'user', reads: ['a'] })]);
    expect(() =>
      runKnockout({ options, makeState: fakeState, off: ['extra'], seconds: 1 }),
    ).toThrow(PipelineError);
  });

  it('MOD-07: refuses to knock out a required system', () => {
    const options = fakePipelineOptions([extra, fakeSystem({ name: 'core' })]);
    expect(() => runKnockout({ options, makeState: fakeState, off: ['core'], seconds: 1 })).toThrow(
      "MOD-07: core is required and can't be switched off",
    );
  });

  it('refuses to knock out a system that does not exist', () => {
    const options = fakePipelineOptions([extra]);
    expect(() =>
      runKnockout({ options, makeState: fakeState, off: ['missing'], seconds: 1 }),
    ).toThrow('No system named missing');
  });
});
