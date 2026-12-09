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
    slowFactor: num(0.3, {
      min: 0.05,
      max: 1,
      step: 0.01,
      unit: '×',
      ref: 'CTL-19, DEC-0038',
      note: 'Time scale while a finger is down in Lead',
    }),
    slowEase: num(14, {
      min: 1,
      max: 60,
      step: 1,
      unit: 'per s',
      ref: 'CTL-19, DEC-0033',
      note: 'How fast time eases into and out of slow motion (reduced motion snaps)',
    }),
  },
  lead: {
    thrust: num(140, {
      min: 20,
      max: 400,
      step: 5,
      unit: 'px/s',
      ref: 'CTL-14, DEC-0038',
      note: 'Push from a full-length swipe',
    }),
    topSpeed: num(420, {
      min: 75,
      max: 1000,
      step: 5,
      unit: 'px/s',
      ref: 'CTL-14, DEC-0038',
      note: "The leader's top speed in Lead",
    }),
    drag: num(0, {
      min: 0,
      max: 0.6,
      step: 0.02,
      unit: 'per s',
      ref: 'CTL-14, DEC-0040',
      note: 'Friction while coasting; 0, as there is no friction in space (UI-003 had 0.12)',
    }),
    headingHorizon: num(1.6, {
      min: 0.4,
      max: 4,
      step: 0.1,
      unit: 's',
      ref: 'DEC-0038, UI-003',
      note: 'How far ahead the heading line looks, in sim seconds',
    }),
  },
  send: {
    safeSpeed: num(75, {
      min: 20,
      max: 300,
      step: 5,
      unit: 'px/s',
      ref: 'FLK-83, CTL-15',
      note: 'Speed of a sent group; the speed ring marks it in Lead',
    }),
  },
  flock: {
    maxSpeed: num(500, {
      min: 100,
      max: 1200,
      step: 10,
      unit: 'px/s',
      ref: 'DEC-0039, UI-003',
      note: 'No spark goes faster; keep above lead.topSpeed so followers can catch up',
    }),
  },
  input: {
    swipeDeadZone: num(16, {
      min: 4,
      max: 48,
      step: 1,
      unit: 'px',
      ref: 'CTL-02',
      note: 'A drag shorter than this is a tap',
    }),
    swipeFullLength: num(150, {
      min: 60,
      max: 300,
      step: 5,
      unit: 'px',
      ref: 'CTL-14',
      note: 'Swipe length for a full push',
    }),
    swipeFullSnap: num(0.9, {
      min: 0.5,
      max: 1,
      step: 0.01,
      unit: '×',
      ref: 'CTL-14',
      note: 'Strength above this counts as full (Fall prototype)',
    }),
    swipeMinStrength: num(0.08, {
      min: 0,
      max: 0.5,
      step: 0.01,
      unit: '×',
      ref: 'CTL-14',
      note: 'Weakest push a swipe past the dead zone gives (Fall prototype)',
    }),
  },
  camera: {
    zoomMin: num(0.22, {
      min: 0.1,
      max: 1,
      step: 0.01,
      unit: '×',
      ref: 'CTL-17, UI-003',
      note: 'Farthest zoom out',
    }),
    zoomMax: num(2.2, {
      min: 1,
      max: 4,
      step: 0.1,
      unit: '×',
      ref: 'CTL-17, UI-003',
      note: 'Closest zoom in',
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
