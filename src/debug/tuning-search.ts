import type { TuningEntry } from '../config/tuning-paths';

/**
 * The tuning panel's search (DEC-0101). A value matches when every word of `query` appears,
 * in any case, somewhere in its path, note, rule IDs or unit: "bloom str" finds
 * `fx.bloomStrength`, "DEC-0080" every value that decision set. An empty query matches all.
 */
export function matchesTuningQuery(entry: TuningEntry, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const { path, spec } = entry;
  const text = `${path} ${spec.note} ${spec.ref} ${spec.unit}`.toLowerCase();
  return words.every((word) => text.includes(word));
}
