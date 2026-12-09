/**
 * Seeded random streams (SIM-06, STD-03): the only randomness the simulation uses.
 *
 * Each stream is named and derived from the world seed, plus up to two whole numbers (a chunk's
 * coordinates, for example), so adding a random use in one system never shifts another
 * system's results. Streams use whole-number arithmetic only (`Math.imul`, shifts), so they
 * give the same numbers on every JS engine (SIM-03).
 *
 * Make a stream once and keep it: `next()` allocates nothing.
 */
export interface Rng {
  /** A number from 0 (included) to 1 (excluded). */
  next(): number;
  /** A number from `min` (included) to `max` (excluded). */
  range(min: number, max: number): number;
}

/** A whole-number hash of a stream name (FNV-1a, 32 bits). */
export function hashName(name: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < name.length; i++) {
    h ^= name.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Mixes a value into a hash (the murmur3 finaliser). */
function mix(h: number, value: number): number {
  h = (h ^ (value | 0)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** The stream `name` (with optional coordinates `a`, `b`) of the world with this seed. */
export function createRng(seed: number, name: string, a = 0, b = 0): Rng {
  let state = mix(mix(mix(mix(0x9e3779b9, seed), hashName(name)), a), b);
  const next = (): number => {
    // mulberry32: small, fast and good enough for placing sparks and noise.
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range: (min, max) => min + (max - min) * next(),
  };
}
