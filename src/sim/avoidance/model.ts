import type { Tuning } from '../../config/tuning';
import type { Vec } from '../motion';
import type { RockList } from '../rocks';

/**
 * How a spark turns away from planets ahead (FLK-82, MOD-03): a swappable rule behind one
 * interface, run through the shared contract suite (`tests/contracts/avoidance-model.contract.ts`),
 * whose core check is FLK-83: below the safe speed, avoidance never fails.
 *
 * A model works on one spark at a time, so the Avoidance system and the heading line share it.
 * Its turn may be as hard as `avoid.agility` and no harder; whatever agility it leaves is the
 * spark's steering budget (Steering).
 */
export interface AvoidanceModel {
  readonly id: string;
  /**
   * Writes into `out` the acceleration, px/s², with which a spark at (`x`, `y`) moving at
   * (`vx`, `vy`) turns away from `rocks`: (0, 0) when nothing is ahead. Allocates nothing.
   */
  steer(
    x: number,
    y: number,
    vx: number,
    vy: number,
    rocks: Readonly<RockList>,
    avoid: Tuning['avoid'],
    out: Vec,
  ): Vec;
}
