import type { Tuning } from '../../config/tuning';

/**
 * A spending model (MOD-03, PH2.5, DEC-0098): how much light the pool gives one hurt spark over
 * `seconds`, given how much it is `missing` and how much is in the `pool`. Every model keeps the
 * contract in tests/contracts/spend-model.contract.ts: never negative, never more than the spark
 * is missing, never more than the pool holds.
 */
export interface SpendModel {
  readonly id: string;
  give(missing: number, pool: number, motes: Tuning['motes'], seconds: number): number;
}

/**
 * Auto (LGT-15, DEC-0097, UI-014): the pool flows into every hurt spark on its own at
 * `motes.autoRate` light a second each, outside the healing cap, until it is full or the pool is
 * empty. To be revisited at PH4.3, when beacons and hearths also take light.
 */
export const auto: SpendModel = {
  id: 'auto',
  give(missing, pool, motes, seconds) {
    const most = Math.max(0, motes.autoRate) * Math.max(0, seconds);
    return Math.max(0, Math.min(missing, pool, most));
  },
};

/** None (UI-014's Not yet): the pool only gathers. */
export const none: SpendModel = {
  id: 'none',
  give() {
    return 0;
  },
};

/** The spending models by `motes.spend` (MOD-03). */
export const SPEND_MODELS: readonly SpendModel[] = [auto, none];

/** The model `motes.spend` picks; the first for any number out of range. */
export function spendModelFor(motes: Tuning['motes']): SpendModel {
  return SPEND_MODELS[Math.round(motes.spend)] ?? auto;
}
