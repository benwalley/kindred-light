import { describe, expect, it } from 'vitest';
import { findTuningSpec, listTuningEntries, type TuningEntry } from '../../src/config/tuning-paths';
import { matchesTuningQuery } from '../../src/debug/tuning-search';

/** DEC-0101: the tuning panel's search box. */
const entries = listTuningEntries();
const entry = (path: string): TuningEntry => {
  const spec = findTuningSpec(path);
  if (!spec) throw new Error(`no ${path}`);
  return { path, spec };
};
const found = (query: string) =>
  entries.filter((e) => matchesTuningQuery(e, query)).map((e) => e.path);

describe('DEC-0101: searching the tuning panel', () => {
  it('an empty or blank query shows every value', () => {
    expect(found('')).toHaveLength(entries.length);
    expect(found('   ')).toHaveLength(entries.length);
  });

  it('matches any part of the path, in any case', () => {
    expect(found('BLOOMSTR')).toEqual(['fx.bloomStrength']);
    expect(found('fx.').every((p) => p.startsWith('fx.'))).toBe(true);
  });

  it('every word must match, in any order and anywhere', () => {
    expect(found('strength bloom')).toEqual(['fx.bloomStrength']);
    expect(matchesTuningQuery(entry('fx.bloomStrength'), 'bloom nebula')).toBe(false);
  });

  it('matches the note and the rule or decision IDs too', () => {
    expect(found('DEC-0080')).toContain('camera.zoomStart');
    expect(matchesTuningQuery(entry('camera.zoomStart'), 'pinch')).toBe(false);
    expect(found('Farthest zoom')).toEqual(['camera.zoomMin']);
  });

  it('nothing matches a word no value has', () => {
    expect(found('xyzzy')).toEqual([]);
  });
});
