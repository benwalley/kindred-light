import { expect, it } from 'vitest';
import { createTuning } from '../../src/config/tuning';
import { setTuningValue } from '../../src/config/tuning-paths';
import { SPEND_MODELS, type SpendModel } from '../../src/sim/light/spend';
import { contractSuite } from './harness';

/**
 * Every spending model keeps LGT-15 (MOD-04, PH2.5, DEC-0098): a hurt spark never gets a
 * negative amount, more than it is missing, or more than the pool holds, and nothing comes from
 * an empty pool. Adding a model to `SPEND_MODELS` runs it through these.
 */
const implementations = Object.fromEntries(
  SPEND_MODELS.map((m): [string, () => SpendModel] => [m.id, () => m]),
);

const MISSING = [0, 0.5, 10, 60, 100];
const POOLS = [0, 0.25, 5, 100, 1e6];
const SECONDS = [0, 1 / 120, 0.25, 1];

contractSuite('SpendModel', implementations, (make) => {
  it('LGT-15: never negative, never past what is missing or what the pool holds', () => {
    const model = make();
    const t = createTuning();
    for (const rate of [1, 20, 100]) {
      setTuningValue(t, 'motes.autoRate', rate);
      for (const missing of MISSING)
        for (const pool of POOLS)
          for (const s of SECONDS) {
            const give = model.give(missing, pool, t.motes, s);
            expect(give).toBeGreaterThanOrEqual(0);
            expect(give).toBeLessThanOrEqual(missing);
            expect(give).toBeLessThanOrEqual(pool);
          }
    }
  });

  it('nothing comes from an empty pool, or goes to a full spark', () => {
    const model = make();
    const t = createTuning();
    for (const s of SECONDS) {
      expect(model.give(50, 0, t.motes, s)).toBe(0);
      expect(model.give(0, 500, t.motes, s)).toBe(0);
    }
  });
});
