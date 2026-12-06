/**
 * The simulation's state and the catalogue of its fields.
 *
 * Every piece of state that a system reads or writes is named here, so contracts can refer to
 * it and the pipeline can check that each field has exactly one writer (MOD-02, MOD-08).
 * `saved` fields persist between steps (and, from PH4.5, in the save), so a system may read
 * them before their owner runs this step; the others are rebuilt every step and must be
 * written by an earlier system before anyone reads them.
 *
 * Fields arrive with the step that first needs them: the spark arrays with PH1.2.
 */

export interface SimState {
  /** Steps since the world began. Written by the pipeline at the end of each step. */
  tick: number;
}

export interface FieldInfo {
  /** Persists from step to step (and in the save), rather than being rebuilt every step. */
  readonly saved: boolean;
  readonly note: string;
}

export const STATE_FIELDS = {
  tick: { saved: true, note: 'Steps since the world began' },
} as const satisfies Record<string, FieldInfo>;

export type StateField = keyof typeof STATE_FIELDS;

/** Fields the pipeline writes itself rather than a system. */
export const PIPELINE_WRITES: readonly StateField[] = ['tick'];

export function createState(): SimState {
  return { tick: 0 };
}
