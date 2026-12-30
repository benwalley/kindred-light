import type { Tuning } from '../config/tuning';
import { crystalGives, CrystalKind, type Crystal } from '../sim';

/**
 * How crystals look and what they are called (PH4.7, DEC-0127, mockup UI-021 rev 2): each kind's
 * name, colour and what it does, the gem drawn for it in cards and the Journal (a long diamond
 * for the swarm's, a hexagon for a planet's), and what one gives in words.
 */
export interface CrystalLook {
  readonly name: string;
  /** Its colour, as CSS and as a number. */
  readonly css: string;
  readonly colour: number;
  /** It helps the whole swarm wherever it is set; else only its planet. */
  readonly swarm: boolean;
  /** What it does, in a sentence. */
  readonly says: string;
}

export const CRYSTAL_LOOKS: readonly CrystalLook[] = [
  {
    name: 'Speed',
    css: '#7fe3ff',
    colour: 0x7fe3ff,
    swarm: true,
    says: 'Your whole swarm flies faster.',
  },
  {
    name: 'Toughness',
    css: '#ff9b7a',
    colour: 0xff9b7a,
    swarm: true,
    says: 'Your whole swarm flies safely faster in Send and takes harder hits.',
  },
  {
    name: 'Sight',
    css: '#b79bff',
    colour: 0xb79bff,
    swarm: true,
    says: 'Your whole swarm sees farther in the dark.',
  },
  {
    name: 'Light',
    css: '#fff0b0',
    colour: 0xfff0b0,
    swarm: true,
    says: 'Every spark in your swarm holds more light.',
  },
  {
    name: 'Holds more',
    css: '#9be89a',
    colour: 0x9be89a,
    swarm: false,
    says: 'This planet holds more sparks.',
  },
  {
    name: 'Makes faster',
    css: '#ff9fd6',
    colour: 0xff9fd6,
    swarm: false,
    says: 'This planet makes sparks faster.',
  },
];

/** Kind `kind`'s look (Speed for one this build doesn't know). */
export function crystalLook(kind: number): CrystalLook {
  return CRYSTAL_LOOKS[kind] ?? (CRYSTAL_LOOKS[0] as CrystalLook);
}

/** A number for people: one decimal under 10, whole above. */
export function fmt(v: number): string {
  return (v >= 10 ? Math.round(v) : Math.round(v * 10) / 10).toString();
}

/** What crystal `c` gives, in words: "+5% top speed", "+4 sparks it holds". */
export function crystalValue(c: Crystal, tuning: Tuning): string {
  const v = crystalGives(c, tuning.crystals);
  const pct = fmt(v * 100);
  switch (c.kind) {
    case CrystalKind.speed:
      return `+${pct}% top speed`;
    case CrystalKind.tough:
      return `+${pct}% safe speed`;
    case CrystalKind.sight:
      return `+${pct}% sight`;
    case CrystalKind.light:
      return `+${pct}% light`;
    case CrystalKind.holds:
      return `+${v} sparks it holds`;
    default:
      return `+${pct}% faster`;
  }
}

/** Where a crystal of kind `kind` from ring `ring` helps: "Whole swarm · ring 2". */
export function crystalWhere(kind: number, ring: number): string {
  return `${crystalLook(kind).swarm ? 'Whole swarm' : 'This planet'} · ring ${ring}`;
}

/** The gem for kind `kind`, an inline SVG `size` px square, for cards and the Journal. */
export function gemSvg(kind: number, size = 18): string {
  const k = crystalLook(kind);
  return k.swarm
    ? `<svg class="kl-gem" viewBox="0 0 20 20" width="${size}" height="${size}" aria-hidden="true"><path d="M10 1.5 16 7.5 10 18.5 4 7.5Z" fill="${k.css}" stroke="#fff" stroke-opacity=".8"/><path d="M4 7.5h12M10 1.5v17" stroke="#fff" stroke-opacity=".4" fill="none"/></svg>`
    : `<svg class="kl-gem" viewBox="0 0 20 20" width="${size}" height="${size}" aria-hidden="true"><path d="M10 2 17 6v8l-7 4-7-4V6Z" fill="${k.css}" stroke="#fff" stroke-opacity=".8"/><path d="M10 6.5l3.5 2v3l-3.5 2-3.5-2v-3Z" fill="none" stroke="#fff" stroke-opacity=".45"/></svg>`;
}
