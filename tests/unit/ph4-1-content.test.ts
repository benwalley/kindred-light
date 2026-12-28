import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';
import { createTuning } from '../../src/config/tuning';
import {
  CONTENT,
  CONTENT_FIELDS,
  createRegistry,
  idTable,
  NO_ENTRY,
  remapIds,
  validateContent,
  type Content,
  type PlanetKind,
  type Ring,
} from '../../src/content';
import { SYSTEMS, validatePipeline } from '../../src/sim/pipeline';
import { PIPELINE_WRITES, STATE_FIELDS } from '../../src/sim/state';
import { fakePipelineOptions, fakeSystem } from '../support/fake-sim';

/** The game's content with its rings or planet kinds replaced, to break one thing at a time. */
function contentWith(change: {
  rings?: (rings: Ring[]) => Ring[];
  kinds?: (kinds: PlanetKind[]) => PlanetKind[];
  strings?: Record<string, string>;
}): Content {
  const rings = change.rings ? change.rings([...CONTENT.rings.entries]) : CONTENT.rings.entries;
  const kinds = change.kinds
    ? change.kinds([...CONTENT.planetKinds.entries])
    : CONTENT.planetKinds.entries;
  return {
    rings: createRegistry('rings', rings),
    planetKinds: createRegistry('planetKinds', kinds),
    strings: change.strings ?? CONTENT.strings,
  };
}

/** Replaces the ring at `index` with a changed copy. */
const editRing =
  (index: number, edit: Partial<Ring>) =>
  (rings: Ring[]): Ring[] =>
    rings.map((ring, i) => (i === index ? { ...ring, ...edit } : ring));

describe('PH4.1 content registries (DEC-0011, CNT-03)', () => {
  it('CNT-03: the game content is valid', () => {
    expect(validateContent(CONTENT)).toEqual([]);
  });

  it('WLD-01 / DEC-0107: rings take turns, a species then a monster, the outermost mixed', () => {
    const kinds = CONTENT.rings.entries.map((r) => r.encounter);
    expect(kinds).toEqual([
      'species',
      'monster',
      'species',
      'monster',
      'species',
      'monster',
      'mixed',
    ]);
  });

  it('WLD-02 / GEN-03: rings cover every distance from home, with no gaps, out forever', () => {
    const rings = CONTENT.rings.entries;
    expect(rings[0]?.fromScreens).toBe(0);
    for (let i = 1; i < rings.length; i++) {
      expect(rings[i]?.fromScreens).toBe(rings[i - 1]?.toScreens);
    }
    expect(rings.at(-1)?.toScreens).toBe(Infinity);
    expect(CONTENT.strings[CONTENT.rings.get('ring1')?.name ?? '']).toBe('Hearthfield');
  });

  it('finds entries by ID and by place; a repeated ID keeps its first entry', () => {
    expect(CONTENT.planetKinds.get('hearth')?.heals).toBe(true);
    expect(CONTENT.planetKinds.indexOf('home')).toBe(2);
    expect(CONTENT.planetKinds.get('ice')).toBeUndefined();
    expect(CONTENT.planetKinds.indexOf('ice')).toBe(-1);
    const twin = createRegistry('twins', [
      { id: 'a', n: 1 },
      { id: 'a', n: 2 },
    ]);
    expect(twin.get('a')?.n).toBe(1);
  });

  it('CNT-03: reports repeated and badly formed IDs', () => {
    const planet = CONTENT.planetKinds.get('planet') as PlanetKind;
    const problems = validateContent(
      contentWith({ kinds: (k) => [...k, planet, { ...planet, id: 'Deep_Well' }] }),
    );
    expect(problems).toEqual([
      'CNT-03: planetKinds has two entries with ID "planet"',
      'CNT-01: planetKinds ID "Deep_Well" must be lowercase words joined by hyphens',
    ]);
  });

  it('CNT-05: reports display names missing from the strings table', () => {
    const strings = { ...CONTENT.strings };
    delete strings['planetKind.hearth'];
    delete strings['ring.hearthfield'];
    expect(validateContent(contentWith({ strings }))).toEqual([
      'CNT-05: planetKinds.hearth names "planetKind.hearth", which the strings table doesn\'t have',
      'CNT-05: rings.ring1 names "ring.hearthfield", which the strings table doesn\'t have',
    ]);
  });

  it('CNT-03: reports rings out of order, with gaps, or that end', () => {
    expect(validateContent(contentWith({ rings: editRing(1, { order: 5 }) }))).toEqual([
      'CNT-03: rings.ring2 has order 5; rings are listed 1, 2, 3...',
    ]);
    expect(validateContent(contentWith({ rings: editRing(2, { fromScreens: 9 }) }))).toEqual([
      'CNT-03: rings.ring3 starts at 9 screens, not 8, where the ring before ends',
    ]);
    expect(validateContent(contentWith({ rings: editRing(6, { toScreens: 90 }) }))).toEqual([
      'CNT-03: rings.ring7 is the outermost ring, so it must go on forever (toScreens Infinity)',
    ]);
    expect(validateContent(contentWith({ rings: (r) => r.slice(0, 0) }))).toEqual([
      'CNT-03: there are no rings',
    ]);
  });

  it('WLD-01: reports a ring that breaks the turns, or names an encounter with no registry', () => {
    expect(validateContent(contentWith({ rings: editRing(1, { encounter: 'species' }) }))).toEqual([
      'WLD-01: rings.ring2 brings a species, but rings take turns (odd a species, even a monster, the outermost mixed; DEC-0107), so it brings a monster',
    ]);
    expect(
      validateContent(contentWith({ rings: editRing(0, { encounterId: 'glimmers' }) })),
    ).toEqual([
      'CNT-03: rings.ring1 names species "glimmers", but there is no species registry yet (OQ-38, OQ-39)',
    ]);
  });

  it('CNT-03: reports planet kinds a ring uses that do not exist, and weights not above 0', () => {
    expect(
      validateContent(contentWith({ rings: editRing(0, { planetKinds: { ice: 1, planet: 0 } }) })),
    ).toEqual([
      'CNT-03: rings.ring1 uses planet kind "ice", which planetKinds doesn\'t have',
      'CNT-03: rings.ring1 weighs planet kind "planet" 0; weights are above 0',
    ]);
    expect(validateContent(contentWith({ rings: editRing(0, { planetKinds: {} }) }))).toEqual([
      'CNT-03: rings.ring1 has no planet kinds',
    ]);
  });
});

describe('PH4.1 the saved ID table (CNT-01, CNT-02)', () => {
  const registry = createRegistry('kinds', [{ id: 'planet' }, { id: 'hearth' }, { id: 'home' }]);

  it('CNT-01: a save made now maps straight back', () => {
    const saved = idTable(registry);
    expect(saved).toEqual(['planet', 'hearth', 'home']);
    expect([...remapIds(saved, registry).toCurrent]).toEqual([0, 1, 2]);
  });

  it('CNT-01: reordering or adding to a registry keeps every saved index pointing at its entry', () => {
    const saved = idTable(registry);
    const later = createRegistry('kinds', [
      { id: 'home' },
      { id: 'beacon' },
      { id: 'planet' },
      { id: 'hearth' },
    ]);
    const { toCurrent, missing } = remapIds(saved, later);
    expect([...toCurrent].map((i) => later.entries[i]?.id)).toEqual(saved);
    expect(missing).toEqual([]);
  });

  it('CNT-02: an ID this build no longer has maps to nothing and is listed for a migration', () => {
    const later = createRegistry('kinds', [{ id: 'planet' }, { id: 'home' }]);
    const { toCurrent, missing } = remapIds(idTable(registry), later);
    expect([...toCurrent]).toEqual([0, NO_ENTRY, 1]);
    expect(missing).toEqual(['hearth']);
  });
});

describe('PH4.1 content fields in contracts (MOD-11)', () => {
  it('lists each field of each registry', () => {
    expect(CONTENT_FIELDS).toContain('rings.toScreens');
    expect(CONTENT_FIELDS).toContain('rings.encounter');
    expect(CONTENT_FIELDS).toContain('planetKinds.heals');
    expect(CONTENT_FIELDS).not.toContain('rings.grip');
  });

  it('MOD-11: the game pipeline reads only content that exists', () => {
    const tuning = createTuning();
    const problems = validatePipeline({
      systems: SYSTEMS,
      fields: STATE_FIELDS,
      pipelineWrites: PIPELINE_WRITES,
      tuningNamespaces: Object.keys(tuning),
      contentFields: CONTENT_FIELDS,
    });
    expect(problems).toEqual([]);
  });

  it('MOD-11: rejects a system that reads a content field src/content does not have', () => {
    const options = fakePipelineOptions(
      [fakeSystem({ name: 'world', content: ['rings.toScreens', 'rockTypes.grip'] })],
      { contentFields: CONTENT_FIELDS },
    );
    expect(validatePipeline(options)).toEqual([
      "MOD-11: world reads content rockTypes.grip, which src/content doesn't have",
    ]);
  });
});

describe('PH4.1 content is pure data (TEC-05, TEC-01)', () => {
  const eslint = new ESLint();
  const ruleIdsFor = async (code: string): Promise<string[]> => {
    const [result] = await eslint.lintText(code, { filePath: 'src/content/example.ts' });
    return (result?.messages ?? []).map((m) => m.ruleId ?? m.message);
  };

  it.each([
    ["import { state } from '../sim/state';", 'sim/'],
    ["import { tuning } from '../config/tuning';", 'config/'],
    ["import { camera } from '../render/camera';", 'render/'],
    ["import { Container } from 'pixi.js';", 'PixiJS'],
    ["import { readFileSync } from 'node:fs';", 'Node APIs'],
  ])('rejects %s (%s)', async (line) => {
    expect(await ruleIdsFor(`${line}\nexport const x = 1;\n`)).toContain('no-restricted-imports');
  });

  it('rejects browser globals and Math.random', async () => {
    expect(await ruleIdsFor('export const x = window.innerWidth;\n')).toContain(
      'no-restricted-globals',
    );
    expect(await ruleIdsFor('export const x = Math.random();\n')).toContain(
      'no-restricted-properties',
    );
  });

  it('allows imports between content modules', async () => {
    expect(await ruleIdsFor("import { RINGS } from './rings';\nexport const x = RINGS;\n")).toEqual(
      [],
    );
  });
});
