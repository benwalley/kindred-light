import type { Tuning } from '../../config/tuning';

/** Where a spark is, for healing: in which healing lights (WLD-11), worked out by Healing. */
export interface HealAt {
  /** In home's light, once home is settled (WLD-20, PH4.4). */
  home: boolean;
  /** In a lit beacon's light (WLD-11, PH4.3). */
  beacon: boolean;
}

/**
 * A healing model (MOD-03, DEC-0095): how fast a spark heals, in light a second, from the healing
 * lights it is in (`at`). Every model keeps the contract in tests/contracts/heal-model.contract.ts:
 * nothing heals in no light, the rate is never negative and never above `heal.cap` (LGT-10), and
 * adding a light never slows it.
 */
export interface HealModel {
  readonly id: string;
  rate(heal: Tuning['heal'], at: Readonly<HealAt>): number;
}

/**
 * Places (PH2.4, LGT-10, DEC-0094): home's light heals `heal.homeRate` (PH4.4, DEC-0122; it
 * replaced the lit zone and the hearth) and a lit beacon's light `heal.beaconRate` (PH4.3); where
 * both reach, they add up to at most `heal.cap`. Its cost per spark is constant (DEC-0079).
 */
export const places: HealModel = {
  id: 'places',
  rate(heal, at) {
    let rate = 0;
    if (at.beacon) rate += Math.max(0, heal.beaconRate);
    if (at.home) rate += Math.max(0, heal.homeRate);
    return Math.min(rate, Math.max(0, heal.cap));
  },
};

/** The healing models by `heal.model` (MOD-03). */
export const HEAL_MODELS: readonly HealModel[] = [places];

/** The model `heal.model` picks; the first for any number out of range. */
export function healModelFor(heal: Tuning['heal']): HealModel {
  return HEAL_MODELS[Math.round(heal.model)] ?? places;
}
