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
 * sized to a capacity (simulation.md#spark-data-layout). PH1.8: the leader you fly (DEC-0036)
 * and the sparks following it (FLK-80), each with its own place in the swarm. PH1.9: the
 * group's order, Lead or Send (DEC-0043); groups, each with its own order, come with PH1.12.
 * PH1.10: the planets near the flock, and the avoidance and planet-pull accelerations
 * (DEC-0044).
 */

import { createRng } from './rng';
import { createRockList, type RockList } from './rocks';
import { SpatialGrid } from './spatial-grid';

export interface SimState {
  /** Steps since the world began. Written by the pipeline at the end of each step. */
  tick: number;
  /** Sparks in use: the first `sparkCount` entries of every spark array. */
  sparkCount: number;
  /** The world's seed: every random stream derives from it (SIM-06). */
  seed: number;
  /** Index of the leader spark, the one you fly in Lead (DEC-0036). */
  leader: number;
  /** Spark position, px. */
  posX: Float32Array;
  posY: Float32Array;
  /** Spark velocity, px/s. */
  velX: Float32Array;
  velY: Float32Array;
  /**
   * Each spark's place in the swarm round its leader (FLK-80): an angle, rad, and a share of
   * the swarm's radius, 0 to 1. Set when the spark is made, from the seeded `spawn` stream.
   */
  placeAngle: Float32Array;
  placeShare: Float32Array;
  /** Each spark's own number from -1 to 1, setting its shimmer's pace (and later its lane). */
  lateral: Float32Array;
  /** Turning away from planets ahead this step, px/s² (Avoidance; rebuilt every step). */
  avoidX: Float32Array;
  avoidY: Float32Array;
  /** Steering acceleration for this step, px/s² (Steering; rebuilt every step). */
  steerX: Float32Array;
  steerY: Float32Array;
  /** Planet pull this step, px/s² (Forces; rebuilt every step). */
  forceX: Float32Array;
  forceY: Float32Array;
  /** Flocking acceleration for this step, px/s² (Flocking; rebuilt every step). */
  flockX: Float32Array;
  flockY: Float32Array;
  /** Which sparks are near which, this step (Spatial hash; rebuilt every step). */
  grid: SpatialGrid;
  /** The planets near the flock this step (Field; rebuilt every step, never saved). */
  rocks: RockList;
  /** This step's pushes, as Input apply read them (rebuilt every step). */
  thrust: Thrust;
  /** Pushes the leader's engine has yet to spend, px/s (Steering; DEC-0046). */
  burn: Burn;
  /** What the leader's group is doing: Lead, or where Send sent it (Input apply). */
  order: Order;
}

/**
 * What a group is doing (CTL-13, CTL-15, FLK-81, DEC-0043):
 * - `lead`: flying by your pushes, coasting between them (CTL-14);
 * - `hold`: you switched to Send: it brakes to a stop where it is and mills there;
 * - `goto`: sent to world point `x`, `y`: it goes there at the safe speed and mills there.
 */
export interface Order {
  kind: OrderKind;
  /** Where it was sent, world px (`goto` only). */
  x: number;
  y: number;
}

export type OrderKind = 'lead' | 'hold' | 'goto';

/** The pushes given this step (CTL-14). Pushes in the same step add up. */
export interface Thrust {
  /** Sum of each push's strength (0 to 1) along its direction; 0 when there was none. */
  x: number;
  y: number;
}

/**
 * The speed, px/s, the leader's engine has still to add, along this vector (DEC-0046): pushes
 * add to it at once, the engine spends it at `lead.acceleration`. 0 outside Lead.
 */
export interface Burn {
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
  seed: { saved: true, note: 'World seed (SIM-06)' },
  leader: { saved: true, note: 'Index of the leader spark (DEC-0036)' },
  posX: { saved: true, note: 'Spark position x' },
  posY: { saved: true, note: 'Spark position y' },
  velX: { saved: true, note: 'Spark velocity x' },
  velY: { saved: true, note: 'Spark velocity y' },
  placeAngle: { saved: true, note: "Angle of the spark's place in the swarm (FLK-80)" },
  placeShare: { saved: true, note: "Share of the swarm's radius at the spark's place (FLK-80)" },
  lateral: { saved: true, note: "The spark's own number, -1 to 1 (shimmer pace)" },
  avoidX: { saved: false, note: 'Avoidance acceleration x this step (FLK-82)' },
  avoidY: { saved: false, note: 'Avoidance acceleration y this step (FLK-82)' },
  steerX: { saved: false, note: 'Steering acceleration x this step' },
  steerY: { saved: false, note: 'Steering acceleration y this step' },
  forceX: { saved: false, note: 'Planet pull x this step (WLD-40)' },
  forceY: { saved: false, note: 'Planet pull y this step (WLD-40)' },
  flockX: { saved: false, note: 'Flocking acceleration x this step' },
  flockY: { saved: false, note: 'Flocking acceleration y this step' },
  grid: { saved: false, note: 'Which sparks are near which this step' },
  rocks: { saved: false, note: 'The planets near the flock this step (from the seed)' },
  thrust: { saved: false, note: "This step's pushes (CTL-14)" },
  burn: { saved: true, note: "Pushes the leader's engine has yet to spend (DEC-0046)" },
  order: { saved: true, note: "The group's order: Lead, hold or go to a point (DEC-0043)" },
} as const satisfies Record<string, FieldInfo>;

export type StateField = keyof typeof STATE_FIELDS;

/**
 * Fields no system writes. The pipeline advances `tick`. The rest are set when the state is
 * made or loaded and nothing changes them yet: the systems that add and lose sparks (PH2) and
 * choose leaders (DEC-0036) take over `sparkCount`, `leader` and each new spark's place, and
 * the pipeline check will then insist this list lets go of them.
 */
export const PIPELINE_WRITES: readonly StateField[] = [
  'tick',
  'seed',
  'sparkCount',
  'leader',
  'placeAngle',
  'placeShare',
  'lateral',
];

/** Seed of a new world until worlds are generated from one (PH4.2). */
export const DEFAULT_SEED = 1;

export interface StateOptions {
  /** Sparks to start with, the leader included. Defaults to the leader alone. */
  readonly sparks?: number;
  /** Room in the spark arrays. Defaults to `sparks`. */
  readonly capacity?: number;
  /** The world's seed (SIM-06). */
  readonly seed?: number;
  /** Followers start at random in a disc this wide round `startX`, px. */
  readonly startRadius?: number;
  /** Centre of the followers' starting disc, px from the leader along x. */
  readonly startX?: number;
}

/**
 * A new world: spark 0 leads, at the origin, at rest, in Lead. The other sparks start at rest, scattered
 * over a disc (UI-003: 60 px wide, 30 px behind), each with its place in the swarm, all from
 * the seeded `spawn` stream (SIM-06).
 */
export function createState(options: StateOptions = {}): SimState {
  const sparks = options.sparks ?? 1;
  const capacity = Math.max(sparks, options.capacity ?? sparks);
  const seed = options.seed ?? DEFAULT_SEED;
  const state: SimState = {
    tick: 0,
    seed,
    sparkCount: sparks,
    leader: 0,
    posX: new Float32Array(capacity),
    posY: new Float32Array(capacity),
    velX: new Float32Array(capacity),
    velY: new Float32Array(capacity),
    placeAngle: new Float32Array(capacity),
    placeShare: new Float32Array(capacity),
    lateral: new Float32Array(capacity),
    avoidX: new Float32Array(capacity),
    avoidY: new Float32Array(capacity),
    steerX: new Float32Array(capacity),
    steerY: new Float32Array(capacity),
    forceX: new Float32Array(capacity),
    forceY: new Float32Array(capacity),
    flockX: new Float32Array(capacity),
    flockY: new Float32Array(capacity),
    grid: new SpatialGrid(capacity),
    rocks: createRockList(),
    thrust: { x: 0, y: 0 },
    burn: { x: 0, y: 0 },
    order: { kind: 'lead', x: 0, y: 0 },
  };
  const rng = createRng(seed, 'spawn');
  const radius = options.startRadius ?? 0;
  const startX = options.startX ?? 0;
  for (let i = 1; i < sparks; i++) {
    const angle = rng.next() * TAU;
    const r = Math.sqrt(rng.next()) * radius;
    state.posX[i] = startX + Math.cos(angle) * r;
    state.posY[i] = Math.sin(angle) * r;
    state.placeAngle[i] = rng.next() * TAU;
    // UI-003: share = random^0.7, so places crowd a little towards the edge.
    state.placeShare[i] = rng.next() ** PLACE_SHARE_POWER;
    state.lateral[i] = rng.next() * 2 - 1;
  }
  return state;
}

const TAU = Math.PI * 2;
/** How places spread over the swarm (UI-003 rev 2): the shape of the swarm, not a feel number. */
const PLACE_SHARE_POWER = 0.7;
