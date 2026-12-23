import { expect, it } from 'vitest';
import { createTuning, type Tuning } from '../../src/config/tuning';
import { setTuningValue } from '../../src/config/tuning-paths';
import { HEAL_MODELS, type HealModel } from '../../src/sim/healing/model';
import { contractSuite } from './harness';

/**
 * Every healing model keeps LGT-10 (MOD-04, testing-strategy.md#contract-tests): nothing heals
 * away from every place, the rate is never negative and never above `heal.cap`, places add up,
 * and a wider place never heals slower. Adding a model to `HEAL_MODELS` runs it through these.
 */
const implementations = Object.fromEntries(
  HEAL_MODELS.map((m): [string, () => HealModel] => [m.id, () => m]),
);

/** Points round the start, the lit zone and the hearth, and far off. */
function points(t: Tuning): [number, number][] {
  const out: [number, number][] = [];
  for (let x = -3000; x <= 3000; x += 125)
    for (let y = -3000; y <= 3000; y += 125) out.push([x, y]);
  out.push([t.field.startPlanetX, t.field.startPlanetY], [t.field.hearthX, t.field.hearthY]);
  return out;
}

contractSuite('HealModel', implementations, (make) => {
  it('LGT-10: never negative, never above the cap', () => {
    const model = make();
    const t = createTuning();
    for (const cap of [1, 5, 15, 50]) {
      setTuningValue(t, 'heal.cap', cap);
      for (const [x, y] of points(t)) {
        const rate = model.rate(x, y, t.heal, t.field);
        expect(rate).toBeGreaterThanOrEqual(0);
        expect(rate).toBeLessThanOrEqual(cap);
      }
    }
  });

  it('nothing heals far from every place, or with every place left out', () => {
    const model = make();
    const t = createTuning();
    expect(model.rate(1e6, -1e6, t.heal, t.field)).toBe(0);
    setTuningValue(t, 'heal.zoneRadius', 0);
    setTuningValue(t, 'field.hearthRadius', 0);
    for (const [x, y] of points(t)) expect(model.rate(x, y, t.heal, t.field)).toBe(0);
  });

  it('LGT-10: places add up, to the cap', () => {
    const model = make();
    const t = createTuning();
    // The hearth inside the lit zone: both reach its middle.
    setTuningValue(t, 'field.hearthX', t.field.startPlanetX + 200);
    setTuningValue(t, 'field.hearthY', t.field.startPlanetY);
    const x = t.field.hearthX;
    const y = t.field.hearthY;
    setTuningValue(t, 'heal.cap', 50);
    expect(model.rate(x, y, t.heal, t.field)).toBeCloseTo(t.heal.zoneRate + t.heal.hearthRate);
    setTuningValue(t, 'heal.cap', t.heal.hearthRate);
    expect(model.rate(x, y, t.heal, t.field)).toBeCloseTo(t.heal.hearthRate);
  });

  it('a wider place never heals slower', () => {
    const model = make();
    const t = createTuning();
    const before = points(t).map(([x, y]) => model.rate(x, y, t.heal, t.field));
    setTuningValue(t, 'heal.zoneRadius', t.heal.zoneRadius * 2);
    setTuningValue(t, 'heal.hearthReach', t.heal.hearthReach * 2);
    points(t).forEach(([x, y], k) => {
      expect(model.rate(x, y, t.heal, t.field)).toBeGreaterThanOrEqual(before[k] ?? 0);
    });
  });
});
