import type { Tuning } from '../config/tuning';
import { applyTuningValues, changedTuningValues } from '../config/tuning-paths';

/**
 * Keeps tuning panel edits across reloads on this device, so a feel can be tuned on the phone
 * over several sessions (PH0.3, DEC-0025). Only loaded with `?debug`; the game without it
 * always uses the values in tuning.ts. Edits become permanent only when copied into tuning.ts.
 */

const STORAGE_KEY = 'kindred-light:debug:tuning';

/** Applies saved edits to `tuning`. Returns the paths applied; anything unreadable is ignored. */
export function loadTuningOverrides(
  tuning: Tuning,
  storage: Storage | undefined = safeStorage(),
): string[] {
  const raw = storage?.getItem(STORAGE_KEY);
  if (!raw) return [];
  try {
    return applyTuningValues(tuning, JSON.parse(raw));
  } catch {
    return [];
  }
}

/** Saves every value that differs from tuning.ts, or clears the saved edits if none do. */
export function saveTuningOverrides(
  tuning: Tuning,
  storage: Storage | undefined = safeStorage(),
): void {
  if (!storage) return;
  const changed = changedTuningValues(tuning);
  try {
    if (Object.keys(changed).length === 0) storage.removeItem(STORAGE_KEY);
    else storage.setItem(STORAGE_KEY, JSON.stringify(changed));
  } catch {
    // Storage full or blocked (private browsing): edits still apply for this session.
  }
}

function safeStorage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}
