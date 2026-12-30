import { GroupKind, MAX_GROUPS, type Groups } from '../state';

/**
 * Names and colours for groups (DEC-0072, UI-007). New groups are named after stars, the first
 * one no group in use has; once those run out, "Group 2", "Group 3"… A merged group is named
 * after those it was made from, "Merged Vega and Lyra". Names are kept short enough for the
 * info popup and the send toast.
 */
export const STAR_NAMES: readonly string[] = [
  'Vega',
  'Lyra',
  'Altair',
  'Deneb',
  'Rigel',
  'Mira',
  'Capella',
  'Electra',
  'Sirius',
  'Nova',
  'Maia',
  'Alcor',
];

/** The longest name a player can give a group (the info popup's field allows this many). */
export const GROUP_NAME_MAX = 28;

/**
 * How many colours the groups' palette has (render/group-colours.ts): 0 is yours, gold; the rest
 * are working colours clear of the kinds' gold, mint and rose (DEC-0072).
 */
export const GROUP_COLOUR_COUNT = 8;

const inUse = (groups: Readonly<Groups>, g: number): boolean => groups.kind[g] !== GroupKind.free;

/** The name a new group gets: the first star no group in use is named after, else "Group n". */
export function nextGroupName(groups: Groups): string {
  for (const star of STAR_NAMES) {
    let taken = false;
    for (let g = 0; g < MAX_GROUPS && !taken; g++)
      taken = inUse(groups, g) && groups.name[g] === star;
    if (!taken) return star;
  }
  groups.numbered += 1;
  return `Group ${groups.numbered}`;
}

/**
 * The colour a new group gets: the first one no group in use has, else one by its slot. Never
 * gold (0), the first group's, though any group can be recoloured gold (DEC-0131).
 */
export function nextGroupColour(groups: Readonly<Groups>, slot: number): number {
  for (let c = 1; c < GROUP_COLOUR_COUNT; c++) {
    let taken = false;
    for (let g = 0; g < MAX_GROUPS && !taken; g++)
      taken = inUse(groups, g) && groups.colour[g] === c;
    if (!taken) return c;
  }
  return 1 + (slot % (GROUP_COLOUR_COUNT - 1));
}

/** "Merged Vega and Lyra", or "Merged Vega, Lyra and Altair" (DEC-0072, UI-007). */
export function mergedName(names: readonly string[]): string {
  const list =
    names.length < 3
      ? names.join(' and ')
      : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1] ?? ''}`;
  return `Merged ${list}`;
}

/** A name as a group keeps it: trimmed and cut to `GROUP_NAME_MAX`; empty if there is nothing left. */
export function cleanGroupName(name: string): string {
  return name.trim().slice(0, GROUP_NAME_MAX);
}
