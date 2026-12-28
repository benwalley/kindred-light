/**
 * A content registry (DEC-0011, CNT-01): a list of entries, each with a stable string ID, found by
 * ID or by place. Registries are data only; `validateContent` checks them (CNT-03).
 */

/** One piece of content. Its `id` never changes once shipped (CNT-01, CNT-02). */
export interface ContentEntry {
  readonly id: string;
}

export interface Registry<T extends ContentEntry> {
  /** The registry's name, as in content fields such as `rings.order` (MOD-11). */
  readonly name: string;
  readonly entries: readonly T[];
  /** The entry with this ID, if any. */
  get(id: string): T | undefined;
  /** The entry's place in `entries`, or -1. Places can change between builds; saves use IDs (ids.ts). */
  indexOf(id: string): number;
}

/**
 * Makes a registry. A repeated ID keeps its first entry here, and `validateContent` reports it.
 */
export function createRegistry<T extends ContentEntry>(
  name: string,
  entries: readonly T[],
): Registry<T> {
  const places = new Map<string, number>();
  entries.forEach((entry, i) => {
    if (!places.has(entry.id)) places.set(entry.id, i);
  });
  const list = Object.freeze([...entries]);
  return {
    name,
    entries: list,
    get: (id) => {
      const i = places.get(id);
      return i === undefined ? undefined : list[i];
    },
    indexOf: (id) => places.get(id) ?? -1,
  };
}
