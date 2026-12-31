import type { Tuning } from '../../config/tuning';
import { hashName, RngStream } from '../rng';
import { PLANET_RINGS, RING_HUES, RING_LOOK0, RingsField, ROCK_LOOK } from '../rings-field';
import { START_PLANET_ID, START_PLANET_LOOK } from '../rocks';
import type { GloomPlanet } from '../state';

/**
 * Which planets the Gloom holds, from the seed (PH5.2, GLM-30, GLM-39, DEC-0110, GEN-04).
 *
 * Each planet but the start planet, and none within `gloom.homeClear` screens of home, is
 * Gloom-held by its ring's chance (`gloom.chance1` to `chance3`). A full one holds shades by its
 * size: `gloom.shadesN` per 100 px of radius, a little more or less (±15%), each with its ring's
 * light (`gloom.lightN`). Past `gloom.farFrom` screens out, more planets are held
 * (`gloom.farChance` a screen, up to `gloom.chanceMax`) and their shades are more and stronger
 * (`gloom.farGrow` a screen). Some also keep Held sparks (`gloom.heldChance`), about `gloom.held`
 * per 100 px of radius. Nothing but the seed, the planet and tuning decides any of it, so only a
 * planet whose shades have changed is saved (state.ts `GloomPlanet`).
 *
 * Planets come from the seeded field (rocks.ts), so a planet's ID, place, size and look are the
 * same every time it is gathered; its own seeded stream decides the rest. No trigonometry
 * (SIM-03). It costs a few numbers per planet asked about, and keeps nothing (DEC-0079).
 */

/** The most shades a Gloom planet holds: room for them in one ring round the biggest planet. */
export const MAX_SHADES = 64;
/** The most Held a Gloom planet keeps. */
export const MAX_HELD = 32;

export interface GloomSite {
  /** Whether the Gloom holds this planet from the start. */
  gloom: boolean;
  /** Its ring, 0 for the first (as `RingsField.ringPick`). */
  ring: number;
  /** The most shades it holds, and how many when nothing has changed. */
  limit: number;
  /** Each shade's light, as a spark's. */
  light: number;
  /** The Held it keeps, 0 for none. */
  held: number;
}

export function createGloomSite(): GloomSite {
  return { gloom: false, ring: 0, limit: 0, light: 0, held: 0 };
}

const NAME = hashName('gloom');
/** How much a planet's shades vary from its size's, each way. */
const JITTER = 0.15;

/** The `gloom` and `field` numbers a planet's Gloom depends on: a change to one moves it. */
export const GLOOM_SITE_KEYS = [
  'homeClear',
  'chance1',
  'chance2',
  'chance3',
  'farFrom',
  'farChance',
  'chanceMax',
  'shades1',
  'shades2',
  'shades3',
  'light1',
  'light2',
  'light3',
  'farGrow',
  'heldChance',
  'held',
] as const;

const rng = new RngStream();

/** The ring (0-based) a planet with this look at `d` px from home is in. */
export function planetRing(field: Tuning['field'], look: number, d: number): number {
  if (look >= RING_LOOK0 && look < ROCK_LOOK) return Math.floor((look - RING_LOOK0) / RING_HUES);
  return Math.min(PLANET_RINGS - 1, RingsField.ringPick(field, d, 0.5));
}

/**
 * Planet `id`'s Gloom, written into `out`: whether the Gloom holds it from the start, how many
 * shades it holds when full, how strong they are and how many Held it keeps. Rock-field rocks and
 * the start planet are never held.
 */
export function gloomSite(
  seed: number,
  tuning: Tuning,
  id: number,
  x: number,
  y: number,
  r: number,
  look: number,
  out: GloomSite,
): GloomSite {
  const { gloom: g, field } = tuning;
  out.gloom = false;
  out.limit = 0;
  out.light = 0;
  out.held = 0;
  out.ring = 0;
  if (id === START_PLANET_ID || look === START_PLANET_LOOK || look === ROCK_LOOK) return out;
  const screen = Math.max(1, field.screen);
  const d = Math.sqrt(x * x + y * y);
  if (d < g.homeClear * screen) return out;
  const ring = planetRing(field, look, d);
  out.ring = ring;
  const far = Math.max(0, d / screen - g.farFrom);
  const base = ring === 0 ? g.chance1 : ring === 1 ? g.chance2 : g.chance3;
  const chance = Math.min(Math.max(base, g.chanceMax), base + g.farChance * far);
  rng.reset(seed, NAME, id | 0, 0);
  if (!(rng.next() < chance)) return out;
  const grow = 1 + Math.max(0, g.farGrow) * far;
  const per = ring === 0 ? g.shades1 : ring === 1 ? g.shades2 : g.shades3;
  const jitter = 1 - JITTER + 2 * JITTER * rng.next();
  out.gloom = true;
  out.limit = Math.max(1, Math.min(MAX_SHADES, Math.round((r / 100) * per * grow * jitter)));
  out.light = (ring === 0 ? g.light1 : ring === 1 ? g.light2 : g.light3) * grow;
  const keeps = rng.next() < g.heldChance;
  const heldJitter = 1 - JITTER + 2 * JITTER * rng.next();
  if (keeps)
    out.held = Math.max(1, Math.min(MAX_HELD, Math.round((r / 100) * g.held * heldJitter)));
  return out;
}

/**
 * Planet `id`'s Gloom once the Gloom has taken it (PH5.5, GLM-31, GLM-37), written into `out`: a
 * planet the seed gave it is as the seed made it; any other (yours, home too, or an empty one)
 * holds shades by its size and ring as one from the seed would, without the jitter, and keeps no
 * Held. Rock-field rocks are never taken.
 */
export function takenSite(
  seed: number,
  tuning: Tuning,
  id: number,
  x: number,
  y: number,
  r: number,
  look: number,
  out: GloomSite,
): GloomSite {
  gloomSite(seed, tuning, id, x, y, r, look, out);
  if (out.gloom || look === ROCK_LOOK) return out;
  const { gloom: g, field } = tuning;
  const screen = Math.max(1, field.screen);
  const d = Math.sqrt(x * x + y * y);
  const ring = planetRing(field, look, d);
  const far = Math.max(0, d / screen - g.farFrom);
  const grow = 1 + Math.max(0, g.farGrow) * far;
  const per = ring === 0 ? g.shades1 : ring === 1 ? g.shades2 : g.shades3;
  out.gloom = true;
  out.ring = ring;
  out.limit = Math.max(1, Math.min(MAX_SHADES, Math.round((r / 100) * per * grow)));
  out.light = (ring === 0 ? g.light1 : ring === 1 ? g.light2 : g.light3) * grow;
  out.held = 0;
  return out;
}

/**
 * Planet `id`'s Gloom now, written into `out`: from the seed, or as `takenSite` if the Gloom took
 * it (`changed.taken`).
 */
export function siteNow(
  seed: number,
  tuning: Tuning,
  changed: Readonly<GloomPlanet> | undefined,
  id: number,
  x: number,
  y: number,
  r: number,
  look: number,
  out: GloomSite,
): GloomSite {
  if (changed?.taken) return takenSite(seed, tuning, id, x, y, r, look, out);
  return gloomSite(seed, tuning, id, x, y, r, look, out);
}

/**
 * The shades a Gloom planet holds at tick `tick`: its full `limit` if nothing has changed, else
 * what it held then plus one each `gloom.refill` seconds since, up to `limit` (GLM-30). Worked out
 * when asked, so a planet far away costs nothing per step (gloom.md, how it scales).
 */
export function shadesAt(
  changed: Readonly<GloomPlanet> | undefined,
  limit: number,
  tick: number,
  hz: number,
  refill: number,
): number {
  if (!changed) return limit;
  // Freed (PH5.4): it holds none and never fills again.
  if (changed.freed) return 0;
  const seconds = Math.max(0, tick - changed.since) / Math.max(1, hz);
  const made = Math.floor(seconds / Math.max(0.01, refill));
  return Math.min(limit, Math.max(0, changed.shades) + made);
}
