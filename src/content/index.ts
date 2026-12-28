/**
 * The game's content as validated data (DEC-0011, TEC-05, content-pipeline.md): rings and planet
 * kinds so far (PH4.1), species from PH6 and monsters later (DEC-0107). Systems read behaviour
 * parameters from these entries and never branch on an ID; each lists the fields it reads in its
 * contract's `content` (MOD-11), and the pipeline checks they exist.
 *
 * Like the simulation, content is pure: it imports no browser, DOM or Node API, and nothing from
 * outside src/content (TEC-01, eslint.config.js, tsconfig.sim.json).
 */
import { PLANET_KINDS, type PlanetKind } from './planet-kinds';
import type { ContentEntry, Registry } from './registry';
import { RINGS, type Ring } from './rings';
import { STRINGS } from './strings';

export interface Content {
  readonly rings: Registry<Ring>;
  readonly planetKinds: Registry<PlanetKind>;
  readonly strings: Readonly<Record<string, string>>;
}

export const CONTENT: Content = {
  rings: RINGS,
  planetKinds: PLANET_KINDS,
  strings: STRINGS,
};

/**
 * Every content field a system may list in its contract, as `<registry>.<field>` (for example
 * `rings.toScreens`): each field any entry of a registry has.
 */
export function contentFields(content: Content): string[] {
  const registries: readonly Registry<ContentEntry>[] = [content.rings, content.planetKinds];
  const fields = new Set<string>();
  for (const registry of registries) {
    for (const entry of registry.entries) {
      for (const key of Object.keys(entry)) fields.add(`${registry.name}.${key}`);
    }
  }
  return [...fields];
}

export const CONTENT_FIELDS: readonly string[] = contentFields(CONTENT);

export { createRegistry, type ContentEntry, type Registry } from './registry';
export { idTable, NO_ENTRY, remapIds, type IdRemap } from './ids';
export { type PlanetKind, type PlanetLook } from './planet-kinds';
export { type Ring, type RingEncounter } from './rings';
export { validateContent } from './validate';
