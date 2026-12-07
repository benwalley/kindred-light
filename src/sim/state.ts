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
 * sized to a capacity (simulation.md#spark-data-layout); PH1.1 has the movement arrays only,
 * for one spark. The flock of 100, `held`, groups and the flocking fields come with PH1.2.
 */

export interface SimState {
  /** Steps since the world began. Written by the pipeline at the end of each step. */
  tick: number;
  /** Sparks in use: the first `sparkCount` entries of every spark array. */
  sparkCount: number;
  /** Spark position, px. */
  posX: Float32Array;
  posY: Float32Array;
  /** Spark velocity, px/s. */
  velX: Float32Array;
  velY: Float32Array;
  /** Each spark's own pull: the last gravity it received, px/s² (FLK-43). */
  gravX: Float32Array;
  gravY: Float32Array;
  /** The latest gravity command (CTL-08), as Input apply understood it. */
  command: GravityCommand;
}

/** The latest `setGravity` or `float`, turned into a gravity vector (Input apply). */
export interface GravityCommand {
  /** Gravity the command asks for, px/s². Zero for a float (CTL-02). */
  gravX: number;
  gravY: number;
  /** Where the finger first touched, in world px (FLK-40; used from PH1.2b). */
  x: number;
  y: number;
  /** The grab's reach, px (FLK-41; used from PH1.2b). */
  reach: number;
  /** The tick it was given at, or -1 before the first command. */
  tick: number;
}

export interface FieldInfo {
  /** Persists from step to step (and in the save), rather than being rebuilt every step. */
  readonly saved: boolean;
  readonly note: string;
}

export const STATE_FIELDS = {
  tick: { saved: true, note: 'Steps since the world began' },
  sparkCount: { saved: true, note: 'Sparks in use' },
  posX: { saved: true, note: 'Spark position x' },
  posY: { saved: true, note: 'Spark position y' },
  velX: { saved: true, note: 'Spark velocity x' },
  velY: { saved: true, note: 'Spark velocity y' },
  gravX: { saved: true, note: "Spark's own pull x (FLK-43)" },
  gravY: { saved: true, note: "Spark's own pull y (FLK-43)" },
  command: { saved: true, note: 'Latest gravity command (CTL-08)' },
} as const satisfies Record<string, FieldInfo>;

export type StateField = keyof typeof STATE_FIELDS;

/**
 * Fields no system writes. The pipeline advances `tick`. `sparkCount` is set when the state is
 * made or loaded and nothing changes it yet; the system that adds and loses sparks takes it
 * over (PH2), and the pipeline check will then insist this list lets go of it.
 */
export const PIPELINE_WRITES: readonly StateField[] = ['tick', 'sparkCount'];

export interface StateOptions {
  /** Sparks to start with. PH1.1 tests the controls on one; the flock arrives in PH1.2. */
  readonly sparks?: number;
  /** Room in the spark arrays. Defaults to `sparks`. */
  readonly capacity?: number;
}

/**
 * A new world: the sparks start at the origin, at rest and floating (no pull), and no command
 * has been given.
 */
export function createState(options: StateOptions = {}): SimState {
  const sparks = options.sparks ?? 1;
  const capacity = Math.max(sparks, options.capacity ?? sparks);
  return {
    tick: 0,
    sparkCount: sparks,
    posX: new Float32Array(capacity),
    posY: new Float32Array(capacity),
    velX: new Float32Array(capacity),
    velY: new Float32Array(capacity),
    gravX: new Float32Array(capacity),
    gravY: new Float32Array(capacity),
    command: { gravX: 0, gravY: 0, x: 0, y: 0, reach: 0, tick: -1 },
  };
}
