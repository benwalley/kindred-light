import type { SimState } from '../state';
import type { StepContext } from '../system';

/**
 * How sparks that aren't the leader steer (MOD-03, simulation.md#movement-and-flocking-models):
 * a swappable rule behind one interface, so a new way of following is written beside the old,
 * run through the shared contract suite (`tests/contracts/steering-model.contract.ts`) and
 * switched on. The leader's own flight in Lead is a plain rule (`leadSteer`, CTL-14).
 *
 * Steering calls the model once for each group (PH1.12, DEC-0068), with that group's leader.
 *
 * `follow` (FLK-80): the followers settle round their leader whether it flies (Lead) or is sent
 * (Send, FLK-81), so in Send they go where it goes and mill where it stops. `orbit` (DEC-0056):
 * small groups on tilted orbits round the leader, gathering into a plume behind it in flight.
 * A model may write each spark's `depth` (for size and brightness); `follow` leaves it at 0.
 */
export interface SteeringModel {
  readonly id: string;
  /**
   * Writes the steering acceleration, px/s², of every spark of `leader.group` but its leader
   * into `steerX/Y` (other entries are left alone). Allocates nothing (SIM-05).
   */
  step(
    view: SteeringView,
    leader: LeaderMotion,
    steerX: Float32Array,
    steerY: Float32Array,
    ctx: StepContext,
  ): void;
}

/** What a steering model may read of the state. */
export type SteeringView = Readonly<
  Pick<
    SimState,
    | 'sparkCount'
    | 'led'
    | 'groups'
    | 'posX'
    | 'posY'
    | 'velX'
    | 'velY'
    | 'placeAngle'
    | 'placeShare'
    | 'rocks'
    | 'rockSlot'
    | 'lateral'
    | 'streamFactor'
    | 'trail'
    | 'seed'
    | 'path'
    | 'plume'
    | 'depth'
    | 'group'
  >
>;

/**
 * The group being steered and where its leader will be after this step, from its own
 * steering, so followers keep up. A model steers only the sparks of `group`, never `index`
 * (PH1.12, DEC-0068).
 */
export interface LeaderMotion {
  /** The group: 0 yours, else one you sent. */
  group: number;
  /** Its leader spark. */
  index: number;
  /** Its sparks, the leader included. */
  members: number;
  /**
   * How far its plume has formed, 0 to 1: the state's for your group, 0 for a sent group, which
   * stays a round cloud round its leader as it goes (UI-006).
   */
  form: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /**
   * The fastest a follower should want to go, px/s: enough to catch the leader at top speed
   * in Lead, about the safe speed in Send (CTL-15). Set by the Steering system.
   */
  maxSpeed: number;
}
