import type { Tuning } from '../../config/tuning';
import { HeldChoice, type Gloom, type GloomPlanet, type HeldChoiceId } from '../state';
import { siteNow, type GloomSite } from './sites';

/** Who a planet belongs to, as far as the Gloom goes (PH5.4). */
export const GloomStatus = {
  /** Nobody's: it can be settled. */
  free: 0,
  /** The Gloom holds it. */
  gloom: 1,
  /** Freed, but its Held live there (left, given light or still to choose): theirs. */
  held: 2,
} as const;
export type GloomStatusId = (typeof GloomStatus)[keyof typeof GloomStatus];

/**
 * Whether planet `id` is the Gloom's, its Held's or nobody's now (PH5.4, GLM-16, GLM-41): a Gloom
 * planet from the seed is the Gloom's until it is freed, then its Held's while they live, then
 * nobody's. One the Gloom took (PH5.5) is the Gloom's in the same way. With the Gloom switched off (it did not run last step, `gloom.ranAt`) every planet is
 * nobody's (MOD-07). `site` is filled in with the planet's Gloom from the seed.
 */
export function gloomStatus(
  seed: number,
  tuning: Tuning,
  gloom: Readonly<Gloom>,
  tick: number,
  id: number,
  x: number,
  y: number,
  r: number,
  look: number,
  site: GloomSite,
): GloomStatusId {
  if (gloom.ranAt !== tick - 1 && gloom.ranAt !== tick) return GloomStatus.free;
  const planet = gloom.planets.get(id);
  siteNow(seed, tuning, planet, id, x, y, r, look, site);
  if (!site.gloom) return GloomStatus.free;
  if (!planet?.freed) return GloomStatus.gloom;
  if (site.held > 0 && planet.choice !== HeldChoice.taken) return GloomStatus.held;
  return GloomStatus.free;
}

/** A planet's Gloom as the app asks it (`getPlanetGloom`, PH5.4). */
export interface PlanetGloom {
  status: GloomStatusId;
  /** Its Held now: none once taken. */
  held: number;
  /** Whether its last shade is gone. */
  freed: boolean;
  /** The choice made about its Held (`HeldChoice`), once freed. */
  choice: HeldChoiceId;
  /** How bright its Held are now, 0 to 1. */
  lit: number;
}

export function createPlanetGloom(): PlanetGloom {
  return { status: GloomStatus.free, held: 0, freed: false, choice: HeldChoice.choose, lit: 0 };
}

/**
 * How bright a Gloom planet's Held are at `tick`, 0 to 1 (GLM-41, GLM-42): `gloom.heldDim` under
 * the Gloom and until a choice is made; left free or given light, they brighten from what they
 * had by `gloom.heldBrighten` a minute of play, up to full.
 */
export function heldLit(
  planet: Readonly<GloomPlanet> | undefined,
  tick: number,
  tuning: Tuning,
): number {
  const g = tuning.gloom;
  const dim = Math.min(1, Math.max(0, g.heldDim));
  if (!planet?.freed) return dim;
  const at = planet.lit ?? dim;
  if (planet.choice !== HeldChoice.left && planet.choice !== HeldChoice.given) return at;
  const minutes = (tick - (planet.litAt ?? tick)) / Math.max(1, tuning.sim.hz) / 60;
  return Math.min(1, at + Math.max(0, g.heldBrighten) * Math.max(0, minutes));
}
