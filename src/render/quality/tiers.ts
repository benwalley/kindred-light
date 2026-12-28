import { tuningSpec, type Tuning } from '../../config/tuning';

/**
 * Quality tiers (PH3.3, VIS-R02, REN-04, DEC-0104): T3 High, T2 Medium, T1 Low, T0 Minimum.
 *
 * A tier is a set of caps on the owner's tuned `fx.*` values, never values of its own: T3 draws
 * every value exactly as tuned (the approved look, UI-015 rev 7), and each lower tier can only
 * lower a count, raise a divisor or switch a pass off, so it never costs more than the tier above
 * and never turns a pass on. Look dials (colours, brightness, cover, style) and danger cues are
 * never touched (VIS-R01). Caps add up: T1 has T2's, T0 has T1's, so turning the sky off at T0
 * starts no redraw of its cache. Every cap is a `quality.*` value (STD-02).
 *
 * | | T3 | T2 | T1 | T0 |
 * |---|---|---|---|---|
 * | Sky | as tuned | samples ≤ `t2SkySteps` | samples ≤ `t1SkySteps`, cache ÷ ≥ `t1SkyRes` | off |
 * | Light map | as tuned | as tuned | ÷ ≥ `t1LightRes` | as T1 |
 * | Bloom | as tuned | ÷ ≥ `t2BloomRes`, passes ≤ `t2BloomPasses` | off | off |
 * | Trails | as tuned | ≤ `t2TrailSeconds`, `t2TrailPoints` | ≤ `t1TrailSeconds`, `t1TrailPoints` | off |
 * | Sparks | as drawn | as drawn | as drawn | glow by `t0Glow` |
 *
 * Pure (no PixiJS): unit-tested directly.
 */
export type Tier = 0 | 1 | 2 | 3;

export const TOP_TIER: Tier = 3;

/** The tiers' names, by tier. */
export const TIER_NAMES = ['Minimum', 'Low', 'Medium', 'High'] as const;

/** The fx values as drawn at a tier: the same shape as `tuning.fx`, but written each frame. */
export type FxValues = { -readonly [K in keyof Tuning['fx']]: number };

type FxKey = keyof Tuning['fx'];

/** Every fx key, once, so copying allocates nothing. */
const FX_KEYS = Object.keys(tuningSpec.fx) as FxKey[];

/** A tier from any number: rounded and held within 0 to 3. */
export function tierOf(value: number): Tier {
  if (!Number.isFinite(value)) return TOP_TIER;
  return Math.max(0, Math.min(3, Math.round(value))) as Tier;
}

/** A fresh copy of `fx`, to be written by `applyTier` from then on. */
export function createFxValues(fx: Tuning['fx']): FxValues {
  const out = {} as FxValues;
  for (const key of FX_KEYS) out[key] = fx[key];
  return out;
}

/** Writes `fx` as drawn at `tier` into `out` and returns it. Allocates nothing. */
export function applyTier(
  fx: Tuning['fx'],
  q: Tuning['quality'],
  tier: Tier,
  out: FxValues,
): FxValues {
  for (const key of FX_KEYS) out[key] = fx[key];
  if (tier >= 3) return out;
  // T2 and lower.
  out.skySteps = Math.min(out.skySteps, q.t2SkySteps);
  out.bloomRes = Math.max(out.bloomRes, q.t2BloomRes);
  out.bloomPasses = Math.min(out.bloomPasses, q.t2BloomPasses);
  out.trailSeconds = Math.min(out.trailSeconds, q.t2TrailSeconds);
  out.trailPoints = Math.min(out.trailPoints, q.t2TrailPoints);
  if (tier >= 2) return out;
  // T1 and lower.
  out.skySteps = Math.min(out.skySteps, q.t1SkySteps);
  out.skyRes = Math.max(out.skyRes, q.t1SkyRes);
  out.lightRes = Math.max(out.lightRes, q.t1LightRes);
  out.bloom = 0;
  out.trailSeconds = Math.min(out.trailSeconds, q.t1TrailSeconds);
  out.trailPoints = Math.min(out.trailPoints, q.t1TrailPoints);
  if (tier >= 1) return out;
  // T0: the sky (the star tile shows) and trails off.
  out.sky = 0;
  out.trails = 0;
  return out;
}

/** Whether followers keep their short glow at `tier` (the `orbits` look's sprite under each dot). */
export function sparkGlowAt(tier: Tier, q: Tuning['quality']): boolean {
  return tier > 0 || q.t0Glow >= 0.5;
}

const on = (v: number): boolean => v >= 0.5;
const r = Math.round;

/**
 * Whether two tiers would draw at the same cost: the same passes on, each with the same settings
 * as drawn, and the same spark sprites. Without WebGL the passes never run (DEC-0002), so only
 * the sparks count. The governor skips a tier that costs the same as its neighbour: with the sky
 * off and every pass off there is nothing to lower.
 */
export function sameCost(
  a: Readonly<FxValues>,
  glowA: boolean,
  b: Readonly<FxValues>,
  glowB: boolean,
  webgl: boolean,
): boolean {
  if (glowA !== glowB) return false;
  if (!webgl) return true;
  if (on(a.sky) !== on(b.sky)) return false;
  if (on(a.sky) && (r(a.skySteps) !== r(b.skySteps) || r(a.skyRes) !== r(b.skyRes))) return false;
  if (on(a.lightMap) !== on(b.lightMap)) return false;
  if (on(a.lightMap) && r(a.lightRes) !== r(b.lightRes)) return false;
  if (on(a.bloom) !== on(b.bloom)) return false;
  if (on(a.bloom) && (r(a.bloomRes) !== r(b.bloomRes) || r(a.bloomPasses) !== r(b.bloomPasses)))
    return false;
  if (on(a.trails) !== on(b.trails)) return false;
  if (on(a.trails) && (a.trailSeconds !== b.trailSeconds || r(a.trailPoints) !== r(b.trailPoints)))
    return false;
  return true;
}
