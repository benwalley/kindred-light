import {
  isNumberSpec,
  tuningSpec,
  type NumberSpec,
  type Tuning,
  type TuningSpecTree,
} from './tuning';

/**
 * Reading and writing tuning values by dotted path (`time.slowFactor`), for the debug tuning
 * panel and its saved overrides. Game code reads tuning as plain properties instead.
 */

export interface TuningEntry {
  /** Dotted path, for example `time.slowFactor`. */
  readonly path: string;
  readonly spec: NumberSpec;
}

/** Every value in the spec, depth first, in declaration order. */
export function listTuningEntries(spec: TuningSpecTree = tuningSpec): TuningEntry[] {
  const entries: TuningEntry[] = [];
  const walk = (tree: TuningSpecTree, prefix: string): void => {
    for (const [key, node] of Object.entries(tree)) {
      const path = prefix ? `${prefix}.${key}` : key;
      if (isNumberSpec(node)) entries.push({ path, spec: node });
      else walk(node, path);
    }
  };
  walk(spec, '');
  return entries;
}

/** The spec for a path, or undefined if there is no such value. */
export function findTuningSpec(
  path: string,
  spec: TuningSpecTree = tuningSpec,
): NumberSpec | undefined {
  let node: NumberSpec | TuningSpecTree | undefined = spec;
  for (const key of path.split('.')) {
    if (node === undefined || isNumberSpec(node) || !Object.hasOwn(node, key)) return undefined;
    node = node[key];
  }
  return node !== undefined && isNumberSpec(node) ? node : undefined;
}

export function getTuningValue(tuning: Tuning, path: string): number | undefined {
  let node: unknown = tuning;
  for (const key of path.split('.')) {
    if (typeof node !== 'object' || node === null || !Object.hasOwn(node, key)) return undefined;
    node = (node as Record<string, unknown>)[key];
  }
  return typeof node === 'number' ? node : undefined;
}

/**
 * Sets a value, clamped to its range. Returns the value now in effect, or undefined if the
 * path is unknown, the value is fixed (`live: false`) or the input isn't a finite number.
 * This is the only writer of tuning values (MOD-02).
 */
export function setTuningValue(
  tuning: Tuning,
  path: string,
  value: number,
  spec: TuningSpecTree = tuningSpec,
): number | undefined {
  const entry = findTuningSpec(path, spec);
  if (!entry || !entry.live || !Number.isFinite(value)) return undefined;
  const keys = path.split('.');
  const last = keys.pop();
  if (last === undefined) return undefined;
  let parent: unknown = tuning;
  for (const key of keys) parent = (parent as Record<string, unknown>)[key];
  const clamped = Math.min(entry.max, Math.max(entry.min, value));
  (parent as Record<string, number>)[last] = clamped;
  return clamped;
}

/** Values that differ from their starting value, as a flat `{ path: value }` map. */
export function changedTuningValues(
  tuning: Tuning,
  spec: TuningSpecTree = tuningSpec,
): Record<string, number> {
  const changed: Record<string, number> = {};
  for (const { path, spec: entry } of listTuningEntries(spec)) {
    const value = getTuningValue(tuning, path);
    if (value !== undefined && value !== entry.value) changed[path] = value;
  }
  return changed;
}

/**
 * Applies a flat `{ path: value }` map, for example saved overrides. Unknown paths, fixed
 * values and non-numbers are skipped, so an old saved map can never break the game.
 * Returns the paths that were applied.
 */
export function applyTuningValues(
  tuning: Tuning,
  values: unknown,
  spec: TuningSpecTree = tuningSpec,
): string[] {
  if (typeof values !== 'object' || values === null) return [];
  const applied: string[] = [];
  for (const [path, value] of Object.entries(values)) {
    if (typeof value === 'number' && setTuningValue(tuning, path, value, spec) !== undefined) {
      applied.push(path);
    }
  }
  return applied;
}
