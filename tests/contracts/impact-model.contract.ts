import { expect, it } from 'vitest';
import { createTuning } from '../../src/config/tuning';
import { IMPACT_MODELS, type ImpactModel, type ImpactResult } from '../../src/sim/impact/model';
import { contractSuite } from './harness';

/**
 * Every impact model keeps LGT-01 to LGT-03 (MOD-04, testing-strategy.md#contract-tests): below
 * the soft limit a hit never scatters or costs light, a harder hit never does less, and
 * toughness scales the limits. Adding a model to `IMPACT_MODELS` runs it through these checks.
 */
const implementations = Object.fromEntries(
  IMPACT_MODELS.map((m): [string, () => ImpactModel] => [m.id, () => m]),
);

const impact = createTuning().impact;
const result = (): ImpactResult => ({ scatter: false, loss: 0 });
const SPEEDS = Array.from({ length: 121 }, (_, k) => k * 5);

contractSuite('ImpactModel', implementations, (make) => {
  it('LGT-01: below the soft limit a hit never scatters or loses light', () => {
    const model = make();
    for (const speed of SPEEDS) {
      if (speed > impact.soft) break;
      const out = model.judge(speed, 1, impact, result());
      expect(out.scatter).toBe(false);
      expect(out.loss).toBe(0);
    }
  });

  it('LGT-01: a hit past the soft limit scatters, and past the hard limit costs light', () => {
    const model = make();
    expect(model.judge(impact.soft + 1, 1, impact, result()).scatter).toBe(true);
    expect(model.judge(impact.hard + 1, 1, impact, result()).loss).toBeGreaterThan(0);
  });

  it('the outcome never shrinks as the hit gets harder', () => {
    const model = make();
    let scattered = false;
    let loss = 0;
    for (const speed of SPEEDS) {
      const out = model.judge(speed, 1, impact, result());
      if (scattered) expect(out.scatter).toBe(true);
      expect(out.loss).toBeGreaterThanOrEqual(loss);
      scattered = out.scatter;
      loss = out.loss;
    }
  });

  it('LGT-02: toughness scales the limits', () => {
    const model = make();
    for (const tough of [0.5, 2]) {
      const soft = impact.soft * tough;
      const hard = impact.hard * tough;
      expect(model.judge(soft - 1, tough, impact, result()).scatter).toBe(false);
      expect(model.judge(soft + 1, tough, impact, result()).scatter).toBe(true);
      expect(model.judge(hard - 1, tough, impact, result()).loss).toBe(0);
      expect(model.judge(hard + 1, tough, impact, result()).loss).toBeGreaterThan(0);
    }
  });

  it('never loses a negative or non-finite amount', () => {
    const model = make();
    for (const speed of SPEEDS) {
      const out = model.judge(speed, 1, impact, result());
      expect(Number.isFinite(out.loss) && out.loss >= 0).toBe(true);
    }
  });
});

it('LGT-03: the bands model loses light in proportion to overspeed', () => {
  const bands = IMPACT_MODELS[0];
  if (!bands) throw new Error('no bands model');
  const over = 50;
  const out = bands.judge(impact.hard + over, 1, impact, result());
  expect(out.loss).toBeCloseTo(over * impact.lossPerOverspeed, 6);
  // A tougher spark loses less (LGT-03: × 1 / toughness) past its own, higher limit.
  const tough = bands.judge(impact.hard * 2 + over, 2, impact, result());
  expect(tough.loss).toBeCloseTo((over * impact.lossPerOverspeed) / 2, 6);
});
