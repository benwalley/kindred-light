/**
 * The groups' colours (DEC-0072, UI-007): 0 is gold, the first group's (DEC-0131); the rest are working colours that
 * stay clear of the kinds' gold, mint and rose. A group's `colour` (sim/groups/names.ts) is an
 * index into these. Placeholder look from the mockup until the style tests (PH3).
 */
export const GROUP_COLOURS: readonly number[] = [
  0xffd89a, 0x8fd3ff, 0xc3a6ff, 0xff9f8f, 0xc8ee7e, 0x6fe0d6, 0xffbde6, 0xf2ee9a,
];

/** Each colour's name, for screen readers on the info popup's swatches. */
export const GROUP_COLOUR_NAMES: readonly string[] = [
  'gold',
  'sky',
  'violet',
  'coral',
  'lime',
  'teal',
  'pink',
  'lemon',
];

/** Colour `index` as a number, gold for one out of range. */
export function groupColour(index: number): number {
  return GROUP_COLOURS[index] ?? GROUP_COLOURS[0] ?? 0xffd89a;
}

/** Colour `index` as CSS, `#rrggbb`. */
export function groupCss(index: number): string {
  return `#${groupColour(index).toString(16).padStart(6, '0')}`;
}
