import type { Tuning } from '../../config/tuning';

/** What one hit does to a spark (LGT-01 to LGT-03). */
export interface ImpactResult {
  /** It is knocked loose from its group (FLK-12). */
  scatter: boolean;
  /** Light it loses, 0 or more (LGT-03). */
  loss: number;
}

/**
 * An impact model (MOD-03, DEC-0089): how hard a hit was, and what it does. `speed` is how fast
 * the spark was going into the surface, px/s (LGT-01); `toughness` scales the limits, 1 for
 * every spark until species have their own (LGT-02, PH6). Writes into `out` and returns it.
 *
 * Every model keeps the contract in tests/contracts/impact-model.contract.ts: below the soft
 * limit nothing happens, a harder hit never does less, and toughness scales the limits.
 */
export interface ImpactModel {
  readonly id: string;
  judge(
    speed: number,
    toughness: number,
    impact: Tuning['impact'],
    out: ImpactResult,
  ): ImpactResult;
}

/**
 * The three bands (LGT-01 to LGT-03, DEC-0089): below `soft` a bounce and nothing more; past it
 * the spark scatters; past `hard` it scatters and loses `lossPerOverspeed` light for each px/s
 * over, less for a tougher spark.
 */
export const bands: ImpactModel = {
  id: 'bands',
  judge(speed, toughness, impact, out) {
    const tough = toughness > 0 ? toughness : 1;
    const soft = impact.soft * tough;
    const hard = Math.max(soft, impact.hard * tough);
    out.scatter = speed > soft;
    out.loss = speed > hard ? ((speed - hard) * Math.max(0, impact.lossPerOverspeed)) / tough : 0;
    return out;
  },
};

/** The impact models by `impact.model` (MOD-03). */
export const IMPACT_MODELS: readonly ImpactModel[] = [bands];

/** The model `impact.model` picks; the first for any number out of range. */
export function impactModelFor(impact: Tuning['impact']): ImpactModel {
  return IMPACT_MODELS[Math.round(impact.model)] ?? bands;
}
