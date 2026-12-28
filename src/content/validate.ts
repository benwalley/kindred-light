import type { Content } from './index';
import type { ContentEntry, Registry } from './registry';

/**
 * Checks the content registries (CNT-03): unique, well-formed IDs, numbers in range, references
 * between registries, display names in the strings table (CNT-05), and the ring plan's shape
 * (WLD-01, DEC-0107). Returns every problem found; an empty list means the content is valid.
 * Run by tests/unit/ph4-1-content.test.ts, so bad data fails `npm run check`.
 */
export function validateContent(content: Content): string[] {
  const problems: string[] = [];
  const registries: readonly Registry<ContentEntry>[] = [content.rings, content.planetKinds];
  for (const registry of registries) problems.push(...checkIds(registry));

  const nameKey = (where: string, key: string | null, required: boolean): void => {
    if (key === null) {
      if (required) problems.push(`CNT-05: ${where} has no display name`);
    } else if (!Object.hasOwn(content.strings, key)) {
      problems.push(`CNT-05: ${where} names "${key}", which the strings table doesn't have`);
    }
  };

  for (const kind of content.planetKinds.entries) {
    nameKey(`planetKinds.${kind.id}`, kind.name, true);
  }

  const rings = content.rings.entries;
  rings.forEach((ring, i) => {
    const where = `rings.${ring.id}`;
    const last = i === rings.length - 1;
    nameKey(where, ring.name, false);
    if (ring.order !== i + 1) {
      problems.push(`CNT-03: ${where} has order ${ring.order}; rings are listed 1, 2, 3...`);
    }
    const from = i === 0 ? 0 : (rings[i - 1]?.toScreens ?? 0);
    if (ring.fromScreens !== from) {
      problems.push(
        `CNT-03: ${where} starts at ${ring.fromScreens} screens, not ${from}, where ${i === 0 ? 'home is' : 'the ring before ends'}`,
      );
    }
    if (last ? ring.toScreens !== Infinity : !(ring.toScreens > ring.fromScreens)) {
      problems.push(
        last
          ? `CNT-03: ${where} is the outermost ring, so it must go on forever (toScreens Infinity)`
          : `CNT-03: ${where} must end farther out than it starts, and only the outermost ring is endless`,
      );
    }
    // By its place in the list, so a wrong `order` is reported once, above.
    const expected = last && i > 0 ? 'mixed' : i % 2 === 0 ? 'species' : 'monster';
    if (ring.encounter !== expected) {
      problems.push(
        `WLD-01: ${where} brings a ${ring.encounter}, but rings take turns (odd a species, even a monster, the outermost mixed; DEC-0107), so it brings ${expected === 'mixed' ? 'a mix' : `a ${expected}`}`,
      );
    }
    if (ring.encounterId !== null) {
      problems.push(
        `CNT-03: ${where} names ${ring.encounter} "${ring.encounterId}", but there is no ${ring.encounter} registry yet (OQ-38, OQ-39)`,
      );
    }
    const weights = Object.entries(ring.planetKinds);
    if (weights.length === 0) problems.push(`CNT-03: ${where} has no planet kinds`);
    for (const [kind, weight] of weights) {
      if (!content.planetKinds.get(kind)) {
        problems.push(
          `CNT-03: ${where} uses planet kind "${kind}", which planetKinds doesn't have`,
        );
      }
      if (!(Number.isFinite(weight) && weight > 0)) {
        problems.push(
          `CNT-03: ${where} weighs planet kind "${kind}" ${weight}; weights are above 0`,
        );
      }
    }
  });
  if (rings.length === 0) problems.push('CNT-03: there are no rings');

  return problems;
}

/** Content IDs: lowercase words joined by hyphens, starting with a letter (CNT-01). */
const ID_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

function checkIds(registry: Registry<ContentEntry>): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const { id } of registry.entries) {
    if (!ID_PATTERN.test(id)) {
      problems.push(
        `CNT-01: ${registry.name} ID "${id}" must be lowercase words joined by hyphens`,
      );
    }
    if (seen.has(id)) problems.push(`CNT-03: ${registry.name} has two entries with ID "${id}"`);
    seen.add(id);
  }
  return problems;
}
