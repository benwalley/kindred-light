import type { SimState } from '../state';
import type { StepContext } from '../system';

/**
 * How sparks move round each other (MOD-03, simulation.md#movement-and-flocking-models): a
 * swappable rule behind one interface, run through the shared contract suite
 * (`tests/contracts/flocking-model.contract.ts`). The Flocking system around it, not the model,
 * keeps the guarantees FLK-20 to FLK-22 (guarantees.ts), so a model can't break them by mistake.
 * The system also keeps each spark's stream factor (FLK-60), the flock's shape (FLK-34) and the
 * kicks from pushes and hits (FLK-32, FLK-36); a model reads them.
 *
 * PH1.8 has `crowd`; PH1.11 adds `blend`, the murmuration (FLK-30 to FLK-34) fading into the
 * stream (FLK-61) by each spark's stream factor (DEC-0047). `drift` (DEC-0056) goes with the
 * `orbit` steering model: slow turbulence and a vague clumping, reading the plume's state.
 */
export interface FlockingModel {
  readonly id: string;
  /**
   * Adds each follower's flocking acceleration, px/s², into `ax/ay` (zeroed beforehand), and
   * writes each follower's `heading`, `turnRate` and `density` (FLK-31, FLK-64). The leader is
   * flown by you alone and gets none. Allocates nothing (SIM-05, FLK-52).
   */
  step(view: FlockingView, ax: Float32Array, ay: Float32Array, ctx: StepContext): void;
}

/** What a flocking model may read of the state, and the look it writes (`heading`, `turnRate`, `density`). */
export type FlockingView = Readonly<
  Pick<
    SimState,
    | 'sparkCount'
    | 'leader'
    | 'seed'
    | 'posX'
    | 'posY'
    | 'velX'
    | 'velY'
    | 'placeAngle'
    | 'lateral'
    | 'grid'
    | 'heading'
    | 'turnRate'
    | 'density'
    | 'streamFactor'
    | 'smoothVelX'
    | 'smoothVelY'
    | 'shape'
    | 'plume'
    | 'group'
    | 'groups'
    | 'loose'
  >
>;
