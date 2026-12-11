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
