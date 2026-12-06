import type { SimState } from './state';

/**
 * Debug invariants (MOD-09): facts that must hold after every system runs. With debug checks
 * on, the pipeline checks every invariant after each system and stops at the first broken
 * one, naming the system that broke it. The state as loaded is checked too, before the first
 * step.
 *
 * Invariants arrive with the state they protect: no NaN in the spark arrays, light in 0..100,
 * unique IDs and spark counts that change only with an event come with PH1.2 and PH2.
 */
export interface Invariant<S = SimState> {
  /** Rule ID and a short name, for example `MOD-09 light range`. */
  readonly id: string;
  /** Returns what is wrong, or undefined if all is well. Must not change the state. */
  check(state: S): string | undefined;
}

export class InvariantError extends Error {
  constructor(
    /** The system that just ran, or `load` for the state as loaded. */
    readonly system: string,
    readonly invariant: string,
    readonly tick: number,
    detail: string,
  ) {
    super(`${invariant} broken after ${system} at tick ${tick}: ${detail}`);
    this.name = 'InvariantError';
  }
}

export const CORE_INVARIANTS: readonly Invariant[] = [
  {
    id: 'MOD-09 tick',
    check: (state) =>
      Number.isSafeInteger(state.tick) && state.tick >= 0
        ? undefined
        : `tick is ${state.tick}, expected a whole number from 0`,
  },
];
