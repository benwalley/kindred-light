import { EventType } from '../events';
import type { SimSystem } from '../system';
import { impactContract } from './contract';
import { impactModelFor, type ImpactModel, type ImpactResult } from './model';

/**
 * Every spark's toughness until species bring their own (LGT-02, PH6): the limits as tuned.
 * Not a feel number: `impact.soft` and `impact.hard` are.
 */
const TOUGHNESS = 1;

/**
 * Impact (PH2.2, DEC-0089). For each `Contact` from Integrate this step, the model judges the
 * hit (`impact.model`, MOD-03); past the soft limit it emits `Impact` (value: the speed) and
 * `Scattered`, and past the hard limit a `LightDelta` request (value: minus the loss). Who is
 * knocked loose and who goes out is for Groups and Light: your spark and a group's leader are
 * never knocked loose, and your spark never goes out (LGT-08).
 *
 * Its cost grows only with this step's hits, never with the world (DEC-0079).
 */
export function createImpact(chosen?: ImpactModel): SimSystem {
  const result: ImpactResult = { scatter: false, loss: 0 };
  return {
    contract: impactContract,
    step(_state, ctx) {
      const impact = ctx.tuning.impact;
      const model = chosen ?? impactModelFor(impact);
      const { events } = ctx;
      while (events.next()) {
        if (events.type !== EventType.Contact) continue;
        const spark = events.sparkId;
        const rock = events.rockId;
        const speed = events.value;
        model.judge(speed, TOUGHNESS, impact, result);
        if (!result.scatter && !(result.loss > 0)) continue;
        ctx.emit(EventType.Impact, spark, rock, speed);
        if (result.scatter) ctx.emit(EventType.Scattered, spark, rock, speed);
        if (result.loss > 0) ctx.emit(EventType.LightDelta, spark, rock, -result.loss);
      }
    },
  };
}

export const impact: SimSystem = createImpact();
