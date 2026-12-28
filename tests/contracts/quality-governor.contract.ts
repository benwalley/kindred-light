import { expect, it } from 'vitest';
import {
  QUALITY_MODELS,
  type QualityGovernor,
  type TierLadder,
} from '../../src/app/quality/governor';
import { createTuning } from '../../src/config/tuning';
import type { Tier } from '../../src/render/quality/tiers';
import { FakeDevice } from '../support/fake-device';
import { contractSuite } from './harness';

/**
 * Every quality model keeps the rules the game relies on (MOD-04, PH3.3, DEC-0104): it starts
 * where it is told, only returns tiers the ladder offers, never lowers the look of a phone that
 * keeps up, ignores frame times that are not numbers, and never throws. Adding a model to
 * `QUALITY_MODELS` runs it through these.
 */
const implementations = Object.fromEntries(
  QUALITY_MODELS.map((m): [string, () => QualityGovernor] => [m.id, () => m.create(120)]),
);

const FULL: TierLadder = {
  below: (t) => (t > 0 ? ((t - 1) as Tier) : -1),
  above: (t) => (t < 3 ? ((t + 1) as Tier) : -1),
};
/** T2 costs the same as T3: never drawn. */
const NO_T2: TierLadder = {
  below: (t) => (t === 3 ? 1 : t > 0 ? ((t - 1) as Tier) : -1),
  above: (t) => (t === 1 ? 3 : t < 3 ? ((t + 1) as Tier) : -1),
};
const NOTHING: TierLadder = { below: () => -1, above: () => -1 };

function drive(
  g: QualityGovernor,
  spec: ConstructorParameters<typeof FakeDevice>[0],
  seconds: number,
  ladder: TierLadder,
  start: Tier,
): Tier[] {
  const tuning = createTuning();
  g.reset(start, tuning.quality);
  const device = new FakeDevice(spec);
  const seen = new Set<Tier>([g.tier]);
  let tier = g.tier;
  while (device.t < seconds * 1000) {
    tier = g.frame(device.frame(tier), tuning.quality, ladder);
    seen.add(tier);
  }
  return [...seen];
}

const SLOW = { hz: 60, cost: [9, 20, 20, 20] as [number, number, number, number], jitter: 0.3 };
const FAST = { hz: 60, cost: [3, 4, 5, 6] as [number, number, number, number], jitter: 0.3 };

contractSuite('QualityGovernor', implementations, (make) => {
  it('starts at the tier it is reset to, having decided nothing', () => {
    const q = createTuning().quality;
    for (const start of [0, 1, 2, 3] as Tier[]) {
      const g = make();
      g.reset(start, q);
      expect(g.tier).toBe(start);
      expect(g.settled).toBe(-1);
    }
  });

  it('only returns tiers 0 to 3 that the ladder offers', () => {
    for (const tier of drive(make(), SLOW, 300, NO_T2, 3)) {
      expect([0, 1, 3]).toContain(tier);
    }
  });

  it('never moves when the ladder offers nothing', () => {
    expect(drive(make(), SLOW, 120, NOTHING, 3)).toEqual([3]);
    expect(drive(make(), FAST, 120, NOTHING, 1)).toEqual([1]);
  });

  it('never lowers the look of a phone that keeps up', () => {
    expect(drive(make(), FAST, 300, FULL, 3)).toEqual([3]);
    expect(drive(make(), { ...FAST, hz: 120 }, 300, FULL, 3)).toEqual([3]);
    expect(drive(make(), { ...FAST, hz: 30 }, 300, FULL, 3)).toEqual([3]);
  });

  it('ignores frame times that are not numbers, and rests without moving', () => {
    const g = make();
    const q = createTuning().quality;
    g.reset(2, q);
    for (const frameMs of [Number.NaN, -1, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 0])
      expect(g.frame({ frameMs, simMs: Number.NaN, steps: -1 }, q, FULL)).toBe(2);
    g.rest(1000);
    g.rest(Number.NaN);
    expect(g.tier).toBe(2);
  });

  it('reports what it is doing', () => {
    const g = make();
    g.reset(3, createTuning().quality);
    expect(typeof g.status.state).toBe('string');
    expect(typeof g.status.reason).toBe('string');
    expect(g.status.changes).toBe(0);
  });
});
