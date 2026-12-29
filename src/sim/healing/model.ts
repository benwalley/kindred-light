import type { Tuning } from '../../config/tuning';

/** A round place that heals: its middle and radius, world px. */
export interface HealPlace {
  x: number;
  y: number;
  r: number;
}

/**
 * The lit zone (PH2.4, WLD-11, DEC-0095): one circle of `heal.zoneRadius` round the warm start
 * planet, until home replaces it (PH4.4); lit beacons heal too from PH4.3. Shared by the healing
 * model and the renderer's Wash (UI-013), so what you see is where you heal. `r` 0: none.
 */
export function litZone(heal: Tuning['heal'], field: Tuning['field'], out: HealPlace): HealPlace {
  out.x = field.startPlanetX;
  out.y = field.startPlanetY;
  out.r = Math.max(0, heal.zoneRadius);
  return out;
}

/**
 * The hearth's reach (PH2.4, SOC-55, DEC-0095): the hearth planet (`field.hearth*`) widened by
 * `heal.hearthReach` past its surface, room for a flock orbiting it. `r` 0: no hearth.
 */
export function hearthReach(
  heal: Tuning['heal'],
  field: Tuning['field'],
  out: HealPlace,
): HealPlace {
  out.x = field.hearthX;
  out.y = field.hearthY;
  out.r = field.hearthRadius > 0 ? field.hearthRadius + Math.max(0, heal.hearthReach) : 0;
  return out;
}

/**
 * A healing model (MOD-03, DEC-0095): how fast a spark at (`x`, `y`) heals, in light a second,
 * from the places round it; `beaconLit` says whether it is in a lit beacon's light (WLD-11,
 * PH4.3), which Healing works out. Every model keeps the contract in
 * tests/contracts/heal-model.contract.ts: nothing heals away from every place, the rate is never
 * negative and never above `heal.cap` (LGT-10), and adding a place never slows it.
 */
export interface HealModel {
  readonly id: string;
  rate(
    x: number,
    y: number,
    heal: Tuning['heal'],
    field: Tuning['field'],
    beaconLit?: boolean,
  ): number;
}

const zone: HealPlace = { x: 0, y: 0, r: 0 };
const hearth: HealPlace = { x: 0, y: 0, r: 0 };

function inside(x: number, y: number, place: HealPlace): boolean {
  if (!(place.r > 0)) return false;
  const dx = x - place.x;
  const dy = y - place.y;
  return dx * dx + dy * dy < place.r * place.r;
}

/**
 * Places (PH2.4, LGT-10, DEC-0094): the lit zone heals `heal.zoneRate`, the hearth's reach
 * `heal.hearthRate` and a lit beacon's light `heal.beaconRate` (PH4.3); where several reach,
 * they add up to at most `heal.cap`. Two fixed places and one answer, so its cost per spark is
 * constant (DEC-0079).
 */
export const places: HealModel = {
  id: 'places',
  rate(x, y, heal, field, beaconLit = false) {
    let rate = 0;
    if (beaconLit) rate += Math.max(0, heal.beaconRate);
    if (inside(x, y, litZone(heal, field, zone))) rate += Math.max(0, heal.zoneRate);
    if (inside(x, y, hearthReach(heal, field, hearth))) rate += Math.max(0, heal.hearthRate);
    return Math.min(rate, Math.max(0, heal.cap));
  },
};

/** The healing models by `heal.model` (MOD-03). */
export const HEAL_MODELS: readonly HealModel[] = [places];

/** The model `heal.model` picks; the first for any number out of range. */
export function healModelFor(heal: Tuning['heal']): HealModel {
  return HEAL_MODELS[Math.round(heal.model)] ?? places;
}
