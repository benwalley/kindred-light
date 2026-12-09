import type { SimState } from '../state';
import type { StepContext } from '../system';

/**
 * How sparks move round each other (MOD-03, simulation.md#movement-and-flocking-models): a
 * swappable rule behind one interface, run through the shared contract suite
 * (`tests/contracts/flocking-model.contract.ts`). The Flocking system around it, not the model,
 * keeps the guarantees FLK-20 to FLK-22 (guarantees.ts), so a model can't break them by mistake.
 *
 * PH1.8 has `crowd`; `blend` (murmuration and stream, FLK-30 to FLK-36, FLK-60 to FLK-65)
 * joins in PH1.11.
 */
export interface FlockingModel {
  readonly id: string;
  /**
   * Adds each follower's flocking acceleration, px/s², into `ax/ay` (zeroed beforehand). The
   * leader is flown by you alone and gets none. Allocates nothing (SIM-05, FLK-52).
   */
  step(view: FlockingView, ax: Float32Array, ay: Float32Array, ctx: StepContext): void;
}

/** What a flocking model may read of the state. */
export type FlockingView = Readonly<
  Pick<
    SimState,
    'sparkCount' | 'leader' | 'posX' | 'posY' | 'velX' | 'velY' | 'placeAngle' | 'lateral' | 'grid'
  >
>;
