import { GONE, GroupKind, MAX_GROUPS, type SimState } from './state';

/**
 * Debug invariants (MOD-09): facts that must hold after every system runs. With debug checks
 * on, the pipeline checks every invariant after each system and stops at the first broken
 * one, naming the system that broke it. The state as loaded is checked too, before the first
 * step.
 *
 * Invariants arrive with the state they protect: light in 0..100 since PH2.1 (DEC-0086); sparks
 * that went out since PH2.2 (DEC-0089); unique IDs come later.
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
  {
    id: 'MOD-09 led',
    // The group you fly or flew last: none (-1) or a group in use (DEC-0131).
    check: (state) =>
      state.led === -1 ||
      (Number.isSafeInteger(state.led) &&
        state.led >= 0 &&
        state.led < MAX_GROUPS &&
        state.groups.kind[state.led] !== GroupKind.free)
        ? undefined
        : `led is ${state.led}, expected -1 or a group in use`,
  },
  {
    id: 'MOD-09 spark count',
    check: (state) =>
      Number.isSafeInteger(state.sparkCount) &&
      state.sparkCount >= 0 &&
      state.sparkCount <= state.posX.length
        ? undefined
        : `sparkCount is ${state.sparkCount}, expected 0 to ${state.posX.length}`,
  },
  {
    id: 'MOD-09 finite sparks',
    check: (state) => {
      const arrays = SPARK_NUMBERS;
      for (let a = 0; a < arrays.length; a++) {
        const name = arrays[a] ?? 'posX';
        const values = state[name];
        for (let i = 0; i < state.sparkCount; i++) {
          if (!Number.isFinite(values[i])) return `${name}[${i}] is ${values[i]}`;
        }
      }
      const { thrust } = state;
      if (!Number.isFinite(thrust.x) || !Number.isFinite(thrust.y)) {
        return "the step's thrust holds a value that is not a finite number";
      }
      return undefined;
    },
  },
  {
    id: 'MOD-09 light range',
    check: (state) => {
      const { light } = state;
      for (let i = 0; i < state.sparkCount; i++) {
        const value = light[i] ?? 0;
        // Written so NaN fails too.
        // No ceiling here: the limit is tuning that Light crystals raise (DEC-0132); Light keeps
        // each spark within it.
        if (!(value >= 0 && Number.isFinite(value)))
          return `light[${i}] is ${value}, expected 0 or more`;
      }
      return undefined;
    },
  },
  {
    // LGT-04, DEC-0089: a spark goes out only with no light left, and no group is led by one
    // (any spark can go out, DEC-0131).
    id: 'MOD-09 gone sparks',
    check: (state) => {
      const { group, groups, light } = state;
      for (let g = 0; g < MAX_GROUPS; g++) {
        if (groups.kind[g] === GroupKind.free) continue;
        const lead = groups.leader[g] ?? -1;
        if (lead >= 0 && group[lead] === GONE)
          return `group ${g} is led by spark ${lead}, which went out`;
      }
      for (let i = 0; i < state.sparkCount; i++) {
        if (group[i] === GONE && (light[i] ?? 0) !== 0) {
          return `spark ${i} went out with ${light[i]} light`;
        }
      }
      return undefined;
    },
  },
];

/** Spark arrays that must hold finite numbers. */
const SPARK_NUMBERS = [
  'posX',
  'posY',
  'velX',
  'velY',
  'placeAngle',
  'placeShare',
  'lateral',
  'avoidX',
  'avoidY',
  'steerX',
  'steerY',
  'forceX',
  'forceY',
  'flockX',
  'flockY',
] as const;
