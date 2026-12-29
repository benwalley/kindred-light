import { expect, it } from 'vitest';
import { createTuning } from '../../src/config/tuning';
import { setTuningValue } from '../../src/config/tuning-paths';
import { HEAL_MODELS, type HealAt, type HealModel } from '../../src/sim/healing/model';
import { contractSuite } from './harness';

/**
 * Every healing model keeps LGT-10 (MOD-04, testing-strategy.md#contract-tests): nothing heals
 * in no healing light, the rate is never negative and never above `heal.cap`, lights add up, and
 * adding a light never heals slower (PH4.4, DEC-0122: home's light and lit beacons'). Adding a model to `HEAL_MODELS` runs it through these.
 */
const implementations = Object.fromEntries(
  HEAL_MODELS.map((m): [string, () => HealModel] => [m.id, () => m]),
);

/** Every place a spark can be, by the healing lights it is in. */
const PLACES: HealAt[] = [
  { home: false, beacon: false },
  { home: true, beacon: false },
  { home: false, beacon: true },
  { home: true, beacon: true },
];

contractSuite('HealModel', implementations, (make) => {
  it('LGT-10: never negative, never above the cap', () => {
    const model = make();
    const t = createTuning();
    for (const cap of [1, 5, 15, 50]) {
      setTuningValue(t, 'heal.cap', cap);
      for (const at of PLACES) {
        const rate = model.rate(t.heal, at);
        expect(rate).toBeGreaterThanOrEqual(0);
        expect(rate).toBeLessThanOrEqual(cap);
      }
    }
  });

  it('nothing heals in no healing light', () => {
    const model = make();
    const t = createTuning();
    expect(model.rate(t.heal, { home: false, beacon: false })).toBe(0);
  });

  it('LGT-10: home’s light and a lit beacon’s add up, to the cap', () => {
    const model = make();
    const t = createTuning();
    setTuningValue(t, 'heal.cap', 50);
    expect(model.rate(t.heal, { home: true, beacon: true })).toBeCloseTo(
      t.heal.homeRate + t.heal.beaconRate,
    );
    setTuningValue(t, 'heal.cap', t.heal.homeRate);
    expect(model.rate(t.heal, { home: true, beacon: true })).toBeCloseTo(t.heal.homeRate);
  });

  it('adding a healing light never heals slower', () => {
    const model = make();
    const t = createTuning();
    for (const a of PLACES) {
      for (const b of PLACES) {
        if ((a.home && !b.home) || (a.beacon && !b.beacon)) continue;
        expect(model.rate(t.heal, b)).toBeGreaterThanOrEqual(model.rate(t.heal, a));
      }
    }
  });
});
