/**
 * Every gameplay number lives here (STD-02). The debug tuning panel is generated from this
 * file, so a number added here is automatically tunable on the phone.
 *
 * Each value is declared with its range, step, unit and the rule or decision it implements.
 * Namespaces follow the systems that read them (MOD-11). Starting values come from
 * docs/design/tuning-reference.md; once a value is here, this file is the source of truth.
 *
 * Keys arrive with the step that first uses them, so nothing here is unused.
 *
 * This module is pure (no DOM), because the simulation reads it (TEC-03).
 */

export interface NumberSpec {
  readonly kind: 'number';
  /** Starting value. */
  readonly value: number;
  readonly min: number;
  readonly max: number;
  /** Slider step on the tuning panel. Values are not snapped to it. */
  readonly step: number;
  readonly unit: string;
  /** Rule, decision or phase step IDs this value implements. */
  readonly ref: string;
  /** What the value does, in a few words. */
  readonly note: string;
  /**
   * False for values that can't change while the game runs. They are shown on the panel but
   * not editable (for example the fixed sim rate, SIM-04).
   */
  readonly live: boolean;
}

export interface TuningSpecTree {
  readonly [key: string]: NumberSpec | TuningSpecTree;
}

type NumberOptions = Omit<NumberSpec, 'kind' | 'value' | 'live'> & { readonly live?: boolean };

function num(value: number, options: NumberOptions): NumberSpec {
  return { kind: 'number', value, live: true, ...options };
}

export const tuningSpec = {
  sim: {
    hz: num(120, {
      min: 120,
      max: 120,
      step: 1,
      unit: 'Hz',
      ref: 'SIM-04',
      note: 'Fixed simulation rate; every step is 1/hz seconds',
      live: false,
    }),
    maxStepsPerFrame: num(6, {
      min: 1,
      max: 16,
      step: 1,
      unit: 'steps',
      ref: 'TEC-11, DEC-0025',
      note: 'Catch-up steps per frame; sim time beyond this is dropped, not queued',
    }),
  },
  time: {
    slowFactor: num(0.08, {
      min: 0.05,
      max: 1,
      step: 0.01,
      unit: '×',
      ref: 'CTL-04, DEC-0032',
      note: 'Time scale while a finger is down',
    }),
  },
} as const satisfies TuningSpecTree;

/** The values of a spec tree, with the same shape. Read-only: only `setTuningValue` writes. */
export type TuningValues<T extends TuningSpecTree> = {
  readonly [K in keyof T]: T[K] extends NumberSpec
    ? number
    : T[K] extends TuningSpecTree
      ? TuningValues<T[K]>
      : never;
};

export type TuningSpec = typeof tuningSpec;
export type Tuning = TuningValues<TuningSpec>;

/** A fresh tuning object holding the starting values. The game keeps one and reads it live. */
export function createTuning(spec: TuningSpecTree = tuningSpec): Tuning {
  return valuesOf(spec) as Tuning;
}

function valuesOf(tree: TuningSpecTree): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, node] of Object.entries(tree)) {
    out[key] = isNumberSpec(node) ? node.value : valuesOf(node);
  }
  return out;
}

export function isNumberSpec(node: NumberSpec | TuningSpecTree): node is NumberSpec {
  return (node as { kind?: unknown }).kind === 'number';
}
