import type { Tuning } from '../../src/config/tuning';
import { setTuningValue } from '../../src/config/tuning-paths';

/**
 * Empty space (PH1.10): no planets at all, for tests of flying, sending and following that
 * planets would only get in the way of. Returns the same tuning.
 */
export function emptySpace(tuning: Tuning): Tuning {
  setTuningValue(tuning, 'field.firstChance', 0);
  setTuningValue(tuning, 'field.secondChance', 0);
  setTuningValue(tuning, 'field.startPlanetRadius', 0);
  return tuning;
}

/**
 * An engine that spends any push in one step (DEC-0046), for tests that need the leader at a
 * given speed at once, or that check the push sums themselves. Past the panel's range on
 * purpose: the heavy rocket has its own tests. Returns the same tuning.
 */
export function instantEngine(tuning: Tuning): Tuning {
  (tuning.lead as { acceleration: number }).acceleration = Infinity;
  return tuning;
}
