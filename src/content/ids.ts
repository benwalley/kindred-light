import type { ContentEntry, Registry } from './registry';

/**
 * The saved ID table (CNT-01): a save stores content by small indexes, plus the list of IDs those
 * indexes meant when it was written. Loading maps each saved index to the entry with the same ID
 * in this build, so reordering or adding to a registry never corrupts a save. An ID this build
 * doesn't have needs a save migration (CNT-02).
 */

/** What a saved index maps to when this build has no entry with its ID. */
export const NO_ENTRY = -1;

/** The ID table to save alongside indexes into this registry: its IDs, in order. */
export function idTable<T extends ContentEntry>(registry: Registry<T>): string[] {
  return registry.entries.map((entry) => entry.id);
}

export interface IdRemap {
  /** For each saved index, the index of the entry with the same ID in this build, or NO_ENTRY. */
  readonly toCurrent: Int32Array;
  /** Saved IDs this build doesn't have: each needs a migration (CNT-02). */
  readonly missing: readonly string[];
}

/** Maps a saved ID table onto this build's registry. */
export function remapIds<T extends ContentEntry>(
  saved: readonly string[],
  registry: Registry<T>,
): IdRemap {
  const toCurrent = new Int32Array(saved.length);
  const missing: string[] = [];
  saved.forEach((id, i) => {
    const index = registry.indexOf(id);
    toCurrent[i] = index < 0 ? NO_ENTRY : index;
    if (index < 0) missing.push(id);
  });
  return { toCurrent, missing };
}
