import { describe, expect, it } from 'vitest';
import { createTuning, tuningSpec } from '../../src/config/tuning';
import { setTuningValue } from '../../src/config/tuning-paths';
import {
  applyTier,
  createFxValues,
  sameCost,
  sparkGlowAt,
  tierOf,
  type FxValues,
  type Tier,
} from '../../src/render/quality/tiers';

/**
 * PH3.3 (VIS-R02, REN-04, DEC-0104): the quality tiers are caps on the tuned fx values. T3 is the
 * approved look exactly; each tier below costs no more than the one above, never turns a pass on
 * and never changes a look dial.
 */
const TIERS: Tier[] = [3, 2, 1, 0];
/** The values a tier may lower or switch off; every other fx value is a look dial. */
const CAPPED = [
  'sky',
  'skySteps',
  'skyRes',
  'lightRes',
  'bloom',
  'bloomRes',
  'bloomPasses',
  'trails',
  'trailSeconds',
  'trailPoints',
] as const;
/** Values where more is cheaper (divisors); for the rest, less is cheaper. */
const DIVISORS = new Set(['skyRes', 'lightRes', 'bloomRes']);

function at(tier: Tier, edit?: (t: ReturnType<typeof createTuning>) => void): FxValues {
  const t = createTuning();
  edit?.(t);
  return applyTier(t.fx, t.quality, tier, createFxValues(t.fx));
}

describe('PH3.3: quality tiers', () => {
  it('T3 draws every value exactly as tuned', () => {
    const t = createTuning();
    expect(at(3)).toEqual({ ...t.fx });
  });

  it('look dials are the same at every tier (VIS-R01)', () => {
    const t = createTuning();
    for (const tier of TIERS) {
      const fx = at(tier);
      for (const key of Object.keys(tuningSpec.fx) as (keyof FxValues)[]) {
        if ((CAPPED as readonly string[]).includes(key)) continue;
        expect(fx[key], `${key} at T${tier}`).toBe(t.fx[key]);
      }
    }
  });

  it('each tier costs no more than the one above, with every pass switched on', () => {
    const allOn = (t: ReturnType<typeof createTuning>): void => {
      setTuningValue(t, 'fx.lightMap', 1);
      setTuningValue(t, 'fx.bloom', 1);
      setTuningValue(t, 'fx.trails', 1);
      setTuningValue(t, 'fx.skySteps', 48);
      setTuningValue(t, 'fx.bloomPasses', 4);
      setTuningValue(t, 'fx.trailSeconds', 0.5);
      setTuningValue(t, 'fx.trailPoints', 16);
    };
    for (let k = 1; k < TIERS.length; k++) {
      const above = at(TIERS[k - 1] as Tier, allOn);
      const below = at(TIERS[k] as Tier, allOn);
      for (const key of CAPPED) {
        if (DIVISORS.has(key)) expect(below[key], key).toBeGreaterThanOrEqual(above[key]);
        else expect(below[key], key).toBeLessThanOrEqual(above[key]);
      }
      expect(sameCost(above, true, below, true, true)).toBe(false);
    }
  });

  it('never turns on a pass that is off', () => {
    for (const tier of TIERS) {
      const fx = at(tier);
      const t = createTuning();
      for (const pass of ['sky', 'lightMap', 'bloom', 'trails'] as const)
        if (t.fx[pass] < 0.5) expect(fx[pass]).toBeLessThan(0.5);
    }
  });

  it('caps add up: T0 has every cap of T1 and T2, and turns the sky and trails off', () => {
    const t = createTuning();
    const q = t.quality;
    const t0 = at(0, (x) => {
      setTuningValue(x, 'fx.trails', 1);
      setTuningValue(x, 'fx.bloom', 1);
    });
    expect(t0.sky).toBe(0);
    expect(t0.trails).toBe(0);
    expect(t0.bloom).toBe(0);
    expect(t0.skySteps).toBeLessThanOrEqual(Math.min(q.t1SkySteps, q.t2SkySteps));
    expect(t0.skyRes).toBeGreaterThanOrEqual(q.t1SkyRes);
    expect(t0.lightRes).toBeGreaterThanOrEqual(q.t1LightRes);
  });

  it('T2 lowers the sky samples, which redraws its cache (in strips, nebula-plan.ts)', () => {
    const t = createTuning();
    expect(at(2).skySteps).toBe(Math.min(t.fx.skySteps, t.quality.t2SkySteps));
    expect(at(2).skyRes).toBe(t.fx.skyRes);
  });

  it('writes into the object given and allocates no other', () => {
    const t = createTuning();
    const out = createFxValues(t.fx);
    expect(applyTier(t.fx, t.quality, 1, out)).toBe(out);
    expect(applyTier(t.fx, t.quality, 3, out)).toEqual({ ...t.fx });
  });

  it('sparks keep their short glow at T0 unless quality.t0Glow is 0 (the owner decides)', () => {
    const t = createTuning();
    expect(sparkGlowAt(0, t.quality)).toBe(true);
    setTuningValue(t, 'quality.t0Glow', 0);
    expect(sparkGlowAt(0, t.quality)).toBe(false);
    expect(sparkGlowAt(1, t.quality)).toBe(true);
  });

  it('tiers that draw the same cost the same; without WebGL only the sparks count', () => {
    const off = (t: ReturnType<typeof createTuning>): void => {
      setTuningValue(t, 'fx.sky', 0);
    };
    // With the sky, light map, bloom and trails off, T3 to T0 draw the same.
    expect(sameCost(at(3, off), true, at(0, off), true, true)).toBe(true);
    expect(sameCost(at(3), true, at(0), true, false)).toBe(true);
    expect(sameCost(at(3), true, at(0), false, false)).toBe(false);
    expect(sameCost(at(3), true, at(0), true, true)).toBe(false);
  });

  it('any number names a tier', () => {
    expect(tierOf(-1)).toBe(0);
    expect(tierOf(1.4)).toBe(1);
    expect(tierOf(2.6)).toBe(3);
    expect(tierOf(9)).toBe(3);
    expect(tierOf(Number.NaN)).toBe(3);
  });
});
