/**
 * The simulation's state and the catalogue of its fields.
 *
 * Every piece of state that a system reads or writes is named here, so contracts can refer to
 * it and the pipeline can check that each field has exactly one writer (MOD-02, MOD-08).
 * `saved` fields persist between steps (and, from PH4.5, in the save), so a system may read
 * them before their owner runs this step; the others are rebuilt every step and must be
 * written by an earlier system before anyone reads them.
 *
 * Fields arrive with the step that first needs them. Sparks are a structure of typed arrays
 * sized to a capacity (simulation.md#spark-data-layout). PH1.7 flies one spark, the leader
 * (DEC-0036, DEC-0039); the followers, groups and flocking fields come with PH1.8.
 */

export interface SimState {
  /** Steps since the world began. Written by the pipeline at the end of each step. */
  tick: number;
  /** Sparks in use: the first `sparkCount` entries of every spark array. */
  sparkCount: number;
  /** Index of the leader spark, the one you fly in Lead (DEC-0036). */
  leader: number;
  /** Spark position, px. */
  posX: Float32Array;
  posY: Float32Array;
  /** Spark velocity, px/s. */
  velX: Float32Array;
  velY: Float32Array;
  /** Steering acceleration for this step, px/s² (Steering; rebuilt every step). */
  steerX: Float32Array;
  steerY: Float32Array;
  /** This step's pushes, as Input apply read them (rebuilt every step). */
  thrust: Thrust;
}

/** The pushes given this step (CTL-14). Pushes in the same step add up. */
export interface Thrust {
  /** Sum of each push's strength (0 to 1) along its direction; 0 when there was none. */
  x: number;
  y: number;
}

export interface FieldInfo {
  /** Persists from step to step (and in the save), rather than being rebuilt every step. */
  readonly saved: boolean;
  readonly note: string;
}

export const STATE_FIELDS = {
  tick: { saved: true, note: 'Steps since the world began' },
  sparkCount: { saved: true, note: 'Sparks in use' },
  leader: { saved: true, note: 'Index of the leader spark (DEC-0036)' },
  posX: { saved: true, note: 'Spark position x' },
  posY: { saved: true, note: 'Spark position y' },
  velX: { saved: true, note: 'Spark velocity x' },
  velY: { saved: true, note: 'Spark velocity y' },
  steerX: { saved: false, note: 'Steering acceleration x this step' },
  steerY: { saved: false, note: 'Steering acceleration y this step' },
  thrust: { saved: false, note: "This step's pushes (CTL-14)" },
} as const satisfies Record<string, FieldInfo>;

export type StateField = keyof typeof STATE_FIELDS;

/**
 * Fields no system writes. The pipeline advances `tick`. `sparkCount` and `leader` are set
 * when the state is made or loaded and nothing changes them yet; the systems that add and lose
 * sparks (PH2) and choose leaders (DEC-0036) take them over, and the pipeline check will then
 * insist this list lets go of them.
 */
export const PIPELINE_WRITES: readonly StateField[] = ['tick', 'sparkCount', 'leader'];

export interface StateOptions {
  /** Sparks to start with. PH1.7 flies the leader alone; the flock arrives in PH1.8. */
  readonly sparks?: number;
  /** Room in the spark arrays. Defaults to `sparks`. */
  readonly capacity?: number;
}

/** A new world: the sparks start at the origin, at rest, and spark 0 leads. */
export function createState(options: StateOptions = {}): SimState {
  const sparks = options.sparks ?? 1;
  const capacity = Math.max(sparks, options.capacity ?? sparks);
  return {
    tick: 0,
    sparkCount: sparks,
    leader: 0,
    posX: new Float32Array(capacity),
    posY: new Float32Array(capacity),
    velX: new Float32Array(capacity),
    velY: new Float32Array(capacity),
    steerX: new Float32Array(capacity),
    steerY: new Float32Array(capacity),
    thrust: { x: 0, y: 0 },
  };
}
