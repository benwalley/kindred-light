import { describe, expect, it } from 'vitest';
import { createBudgetGovernor } from '../../src/app/quality/budget';
import { FrameWindow } from '../../src/app/quality/frame-window';
import type { QualityGovernor, TierLadder } from '../../src/app/quality/governor';
import { createTuning, type Tuning } from '../../src/config/tuning';
import { setTuningValue } from '../../src/config/tuning-paths';
import type { Tier } from '../../src/render/quality/tiers';
import { FakeDevice, runDevice, type DeviceSpec, type RunResult } from '../support/fake-device';

/**
 * PH3.3 (VIS-R02, DEC-0104): the `budget` governor on faked phones. It keeps the full look on
 * every phone that keeps up (any screen rate, Low Power Mode, a slow sim), finds the tier a slow
 * one can draw, goes back when lowering helped nothing, and never flickers.
 */
const FULL: TierLadder = {
  below: (t) => (t > 0 ? ((t - 1) as Tier) : -1),
  above: (t) => (t < 3 ? ((t + 1) as Tier) : -1),
};

function run(
  spec: DeviceSpec,
  seconds: number,
  start: Tier = 3,
  edit?: (t: Tuning) => void,
  ladder = FULL,
): RunResult & { governor: QualityGovernor; mostSlow: number } {
  const tuning = createTuning();
  edit?.(tuning);
  const governor = createBudgetGovernor(tuning.sim.hz);
  governor.reset(start, tuning.quality);
  // The largest share of slow frames any window was judged to have.
  let mostSlow = 0;
  const result = runDevice(new FakeDevice(spec), seconds, start, (s) => {
    const tier = governor.frame(s, tuning.quality, ladder);
    mostSlow = Math.max(mostSlow, governor.status.slowShare);
    return tier;
  });
  return { ...result, governor, mostSlow };
}

const TEN_MINUTES = 600;
const AT_60 = 1000 / 60;
const AT_30 = 1000 / 30;

/** Runs the governor on frames from `next` (by the tier drawn, the frame's index and the time). */
function feed(
  next: (tier: Tier, k: number, t: number) => { frameMs: number; simMs?: number },
  seconds: number,
  start: Tier = 3,
): { governor: QualityGovernor; log: { at: number; tier: Tier }[] } {
  const tuning = createTuning();
  const governor = createBudgetGovernor(tuning.sim.hz);
  governor.reset(start, tuning.quality);
  const log: { at: number; tier: Tier }[] = [];
  let tier = start;
  for (let t = 0, k = 0; t < seconds * 1000; k++) {
    const f = next(tier, k, t);
    t += f.frameMs;
    const now = governor.frame(
      { frameMs: f.frameMs, simMs: f.simMs ?? 1, steps: 2 },
      tuning.quality,
      FULL,
    );
    if (now !== tier) log.push({ at: t / 1000, tier: now });
    tier = now;
  }
  return { governor, log };
}

describe('PH3.3: frame windows', () => {
  it('a percentile and a count of slow frames from the histogram', () => {
    const w = new FrameWindow();
    for (let i = 0; i < 80; i++) w.add(16.7, 250, 1, 2);
    for (let i = 0; i < 20; i++) w.add(33.3, 250, 1, 2);
    expect(w.n).toBe(100);
    expect(w.percentile(0.1)).toBeCloseTo(16.75, 1);
    expect(w.percentile(0.9)).toBeCloseTo(33.25, 1);
    expect(w.countOver(24)).toBe(20);
    expect(w.sim / w.steps).toBeCloseTo(0.5);
    w.add(5000, 250, 0, 0);
    // A stall lands in the last bin and is clamped in the mean.
    expect(w.countOver(99)).toBe(1);
    expect(w.mean()).toBeLessThan(25);
    w.clear();
    expect(w.n).toBe(0);
    expect(w.percentile(0.5)).toBe(0);
  });
});

describe('PH3.3: every phone that keeps up keeps the full look', () => {
  it.each([60, 90, 120, 144])('a %i Hz screen with time to spare holds T3', (hz) => {
    const r = run({ hz, cost: [3, 4, 5, 6], jitter: 0.3 }, TEN_MINUTES);
    expect(r.changes).toBe(0);
    expect(r.final).toBe(3);
  });

  it('a 120 Hz screen running at 60 is not slow (judged at about 60 fps, slowMin)', () => {
    const r = run({ hz: 120, cost: [11, 11, 11, 11], jitter: 0.2 }, TEN_MINUTES);
    expect(r.changes).toBe(0);
  });

  it('Low Power Mode (rAF capped at 30) holds T3', () => {
    const r = run({ hz: 30, cost: [8, 9, 10, 12], jitter: 0.3 }, TEN_MINUTES);
    expect(r.changes).toBe(0);
    expect(r.governor.status.periodMs).toBeGreaterThan(30);
  });

  it('Low Power Mode switched on mid-play, and off again, holds T3 and decides nothing', () => {
    for (const hz of [60, 120])
      for (const at of [10, 37.3, 61.7]) {
        const r = run(
          { hz: (s) => (s < at || s > at + 120 ? hz : 30), cost: [3, 4, 5, 6], jitter: 0.3 },
          300,
        );
        expect(r.changes, `${hz} Hz, on at ${at} s`).toBe(0);
        expect(r.governor.settled).toBe(-1);
      }
  });

  it('Low Power Mode with rAF timestamps late and in whole ms holds T3', () => {
    for (const seed of [1, 2, 3]) {
      const noisy = { cost: [3, 4, 5, 6], jitter: 0.3, lateMs: 4, wholeMs: true, seed } as const;
      expect(run({ ...noisy, hz: 30 }, TEN_MINUTES).changes).toBe(0);
      expect(run({ ...noisy, hz: (s) => (s < 60 ? 60 : 30) }, 300).changes).toBe(0);
    }
  });

  it('Low Power Mode on for a moment, or off for a moment, starts no descent', () => {
    for (const seconds of [1.5, 2.5, 3.5, 5])
      for (let k = 0; k < 8; k++) {
        const at = 20 + k * 0.37;
        const on = run(
          { hz: (s) => (s >= at && s < at + seconds ? 30 : 60), cost: [3, 4, 5, 6], jitter: 0.3 },
          90,
        );
        expect(on.changes, `on at ${at} s for ${seconds} s`).toBe(0);
      }
    for (const seconds of [0.2, 1, 1.5, 2.5])
      for (let k = 0; k < 8; k++) {
        const at = 40 + k * 0.37;
        const off = run(
          {
            hz: (s) => (s >= 20 && !(s >= at && s < at + seconds) ? 30 : 60),
            cost: [3, 4, 5, 6],
            jitter: 0.3,
          },
          100,
        );
        expect(off.changes, `off at ${at} s for ${seconds} s`).toBe(0);
      }
  });

  it('a slow sim is left alone: drawing less cannot help', () => {
    const r = run({ hz: 60, cost: [2, 3, 4, 5], simPerStepMs: 12, jitter: 0.2 }, 120);
    expect(r.changes).toBe(0);
    expect(r.governor.status.verdict).toBe('sim');
  });

  it('stalls and returns from the background are not judged, nor the frames that catch up', () => {
    const spec: DeviceSpec = {
      hz: 60,
      cost: [4, 5, 6, 8],
      jitter: 0.3,
      stallEvery: 7,
      stallMs: 600,
      resumeEvery: 23,
      catchUp: { seconds: 0.8, frameMs: 30 },
    };
    const q = createTuning().quality;
    const r = run(spec, TEN_MINUTES);
    expect(r.changes).toBe(0);
    expect(r.mostSlow).toBeLessThanOrEqual(q.climbShare);
    // Without the rest after each, the frames that catch up would be judged slow.
    const judged = run(spec, TEN_MINUTES, 3, (t) => setTuningValue(t, 'quality.resume', 0));
    expect(judged.mostSlow).toBeGreaterThan(q.dropShare);
  });

  it('the first `warmup` seconds are not judged', () => {
    const r = run({ hz: 60, cost: [30, 30, 30, 30], jitter: 0.4 }, 4.5, 3, (t) =>
      setTuningValue(t, 'quality.warmup', 3),
    );
    expect(r.changes).toBe(0);
  });
});

describe('PH3.3: a slow phone finds the tier it can draw', () => {
  // Bound by the sky's full-screen pass: every tier but T0 costs the same.
  const skyBound: DeviceSpec = { hz: 60, cost: [9, 20, 20, 20], jitter: 0.3 };

  it('keeps dropping while lower tiers help nothing, down to T0, and stays', () => {
    const r = run(skyBound, TEN_MINUTES);
    expect(r.final).toBe(0);
    expect(r.governor.settled).toBe(0);
    // Straight down, one tier at a time, and never back up out of T0.
    expect(r.log.map((c) => c.tier)).toEqual([2, 1, 0]);
    expect(r.log[2]?.at).toBeLessThan(30);
  });

  it.each([
    [120, 20],
    [144, 24],
  ])(
    'a phone at a steady rate under 42 fps on a %i Hz screen is slow (judged at 60)',
    (hz, cost) => {
      // Every frame takes three or four refreshes: 40 or 36 fps, no screen's own rate.
      const r = run({ hz, cost: [6, cost, cost, cost], jitter: 0.1 }, 120);
      expect(r.log.map((c) => c.tier)).toEqual([2, 1, 0]);
      expect(r.governor.settled).toBe(0);
    },
  );

  it('a phone whose frames straddle stallMs is judged: stalls that are its pace count', () => {
    for (const cost of [230, 245]) {
      const r = run({ hz: 60, cost: [40, cost, cost, cost], jitter: 0.3 }, 60);
      expect(r.final, `cost ${cost}`).toBe(0);
      expect(r.log[0]?.at).toBeLessThan(15);
    }
  });

  it('a drop that only moved the blame to the sim is not kept', () => {
    // Half the frames miss at every tier. From `at` the sim alone needs just over simBound of a
    // frame: the check windows are sim-bound, which is no faster than before.
    for (const at of [9, 12, 15]) {
      const tuning = createTuning();
      const g = createBudgetGovernor(tuning.sim.hz);
      g.reset(3, tuning.quality);
      const tiers = new Set<Tier>();
      for (let t = 0, k = 0; t < 120_000; k++) {
        const frameMs = k % 2 ? 1000 / 30 : 1000 / 60;
        const perStep = t < at * 1000 ? 6 : 6.4;
        tiers.add(g.frame({ frameMs, simMs: perStep * 2, steps: 2 }, tuning.quality, FULL));
        t += frameMs;
      }
      expect(tiers.has(0), `sim slower from ${at} s`).toBe(true);
      expect(g.tier).toBe(3);
      expect(g.settled).toBe(3);
      expect(g.status.reason).toBe('nothing helped: back');
    }
  });

  it('a descent that began uncapped is judged at 60 fps to the end', () => {
    // A 60 Hz phone at a steady 30 with a few frames on time: one in 16 at T3, one in 33 at T2 and
    // T1 (so those look like a capped screen), all of them at T0.
    const { governor, log } = feed(
      (tier, k) => ({
        frameMs: tier === 0 || k % (tier === 3 ? 16 : 33) === 0 ? AT_60 : AT_30,
      }),
      300,
    );
    expect(log.map((c) => c.tier)).toEqual([2, 1, 0]);
    expect(governor.settled).toBe(0);
  });

  it.each([4, 8, 20, 59])(
    'hitches every %i frames that only lower tiers remove are judged',
    (k) => {
      // A 260 ms stall every k frames at T1 to T3: under 3 in 8 frames, but the phone's pace.
      const { governor, log } = feed(
        (tier, i) => ({ frameMs: tier > 0 && i % k === k - 1 ? 260 : AT_60 }),
        120,
      );
      expect(log.map((c) => c.tier)).toEqual([2, 1, 0]);
      expect(governor.settled).toBe(0);
    },
  );

  it('hitches no tier removes: back where it started, not kept low by noise', () => {
    // 300 ms every 60 frames at every tier: right at dropShare of the time.
    const { governor } = feed((_, i) => ({ frameMs: i % 60 === 59 ? 300 : AT_60 }), 120);
    expect(governor.status.reverts).toBeGreaterThan(0);
    expect(governor.settled).toBe(3);
  });

  it('a phone slow only at T3 settles at T2', () => {
    const r = run({ hz: 60, cost: [6, 7, 9, 20], jitter: 0.3 }, 60);
    expect(r.final).toBe(2);
    expect(r.governor.settled).toBe(2);
  });

  it('nothing helped: back to where it started, waiting longer each time', () => {
    const r = run({ hz: 60, cost: [20, 20, 20, 20], jitter: 0.3 }, TEN_MINUTES);
    expect(r.final).toBe(3);
    expect(r.governor.status.reverts).toBeGreaterThan(0);
    // Each descent goes 3, 2, 1, 0, then back to 3.
    const backs = r.log.filter((c) => c.tier === 3).map((c) => c.at);
    expect(backs.length).toBeLessThanOrEqual(6);
    const gaps = backs.slice(1).map((t, k) => t - (backs[k] ?? 0));
    for (let k = 1; k < gaps.length; k++) expect(gaps[k]).toBeGreaterThan(gaps[k - 1] ?? 0);
    // Most of the time at the full look it started with.
    expect(r.seconds[3]).toBeGreaterThan(TEN_MINUTES * 0.75);
  });

  it('at the bottom, keeps the highest tier nearly as fast as the fastest, and waits', () => {
    // Slow at every tier, but T1 helped as much as T0 did, and far more than T2.
    const r = run({ hz: 60, cost: [16, 16, 30, 30], jitter: 0.3 }, 120);
    expect(r.log.slice(0, 4).map((c) => c.tier)).toEqual([2, 1, 0, 1]);
    // Never back up to where it started: T1 is the best this phone can do.
    expect(r.log.some((c) => c.tier >= 2 && c.at > (r.log[0]?.at ?? 0))).toBe(false);
    expect(r.seconds[1]).toBeGreaterThan(60);
  });

  it('skips a tier the ladder leaves out (no cheaper than the one above)', () => {
    const skip2: TierLadder = {
      below: (t) => (t === 3 ? 1 : t > 0 ? ((t - 1) as Tier) : -1),
      above: (t) => (t === 1 ? 3 : t < 3 ? ((t + 1) as Tier) : -1),
    };
    const r = run(skyBound, 60, 3, undefined, skip2);
    expect(r.log.map((c) => c.tier)).toEqual([1, 0]);
  });
});

describe('PH3.3: climbing back up', () => {
  it('a phone that got faster climbs a tier after `climbAfter` of good play', () => {
    // Slow for the first 40 s (a heavy scene), then fast at every tier.
    const r = run({ hz: 60, cost: (t, s) => (s < 40 && t >= 2 ? 20 : 6), jitter: 0.3 }, 200);
    expect(r.log[0]?.tier).toBe(2);
    expect(r.final).toBe(3);
    expect(r.governor.status.climbs).toBeGreaterThan(0);
  });

  it('a climb that is too slow goes straight back, and the next waits twice as long', () => {
    const r = run({ hz: 60, cost: [6, 7, 9, 20], jitter: 0.3 }, TEN_MINUTES);
    const tries = r.log.filter((c) => c.tier === 3).map((c) => c.at);
    expect(tries.length).toBeGreaterThan(1);
    expect(tries.length).toBeLessThanOrEqual(6);
    const gaps = tries.slice(1).map((t, k) => t - (tries[k] ?? 0));
    for (let k = 1; k < gaps.length; k++) expect(gaps[k]).toBeGreaterThan((gaps[k - 1] ?? 0) * 1.5);
    // Back at T2 within a window or two of each try.
    expect(r.final).toBe(2);
    expect(r.seconds[2]).toBeGreaterThan(TEN_MINUTES * 0.9);
  });

  it('a climb that only moved the blame to the sim goes straight back', () => {
    // All frames on time at T2; at T3 half miss, and the sim alone needs just over simBound.
    const { governor, log } = feed(
      (tier, k) => ({
        frameMs: tier === 3 && k % 2 ? AT_30 : AT_60,
        simMs: tier === 3 ? 12.8 : 1,
      }),
      60,
      2,
    );
    expect(log.map((c) => c.tier)).toEqual([3, 2]);
    expect(governor.status.reason).toBe('climb too slow: back');
    expect(governor.settled).toBe(2);
  });

  it('never climbs out of T0 in a session: the sky does not come back mid-play', () => {
    const r = run({ hz: 60, cost: (t, s) => (s < 40 && t >= 1 ? 20 : 4), jitter: 0.3 }, 300);
    expect(r.final).toBe(0);
    expect(r.log.at(-1)?.tier).toBe(0);
  });
});

describe('PH3.3: no flicker', () => {
  it('a phone right at the edge changes tier rarely', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const r = run({ hz: 60, cost: [12, 13, 14, 15.5], jitter: 0.12, seed }, TEN_MINUTES);
      expect(r.changes).toBeLessThanOrEqual(12);
    }
  });

  it('a phone at the edge decides rarely: one decision an hour, at 60 Hz or 30', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      for (const spec of [
        { hz: 60, cost: [7.8, 8.78, 9.75, 13] },
        { hz: 30, cost: [14.6, 16.4, 18.2, 26] },
      ] as const) {
        const tuning = createTuning();
        const g = createBudgetGovernor(tuning.sim.hz);
        g.reset(3, tuning.quality);
        let decisions = 0;
        let last: Tier | -1 = -1;
        runDevice(new FakeDevice({ ...spec, jitter: 0.3, seed }), 3600, 3, (s) => {
          const tier = g.frame(s, tuning.quality, FULL);
          if (g.settled !== last) decisions++;
          last = g.settled;
          return tier;
        });
        expect(decisions, `${spec.hz} Hz, seed ${seed}`).toBeLessThanOrEqual(2);
      }
    }
  });

  it('Low Power Mode on mid-play is known within two windows: a slow T3 there drops', () => {
    // At 30 Hz half of T3's frames miss: slow even for a capped screen.
    for (const at of [40, 61.7, 100]) {
      const r = run(
        {
          hz: (s) => (s < at ? 60 : 30),
          cost: (t, s) => (t === 3 && s >= at ? 33 : 3),
          jitter: 0.25,
        },
        at + 30,
      );
      expect(r.log[0]?.tier).toBe(2);
      expect((r.log[0]?.at ?? 0) - at).toBeLessThan(9);
    }
  });

  it('only moves one rung at a time, and only at a window', () => {
    const r = run({ hz: 60, cost: [9, 20, 20, 20], jitter: 0.3 }, 60);
    let last = 3;
    for (const c of r.log) {
      expect(Math.abs(c.tier - last)).toBe(1);
      last = c.tier;
    }
  });

  it('rest() keeps the next frames from being judged', () => {
    const tuning = createTuning();
    const g = createBudgetGovernor(120);
    g.reset(3, tuning.quality);
    const device = new FakeDevice({ hz: 60, cost: [40, 40, 40, 40] });
    // Through warmup.
    while (device.t < 3100) g.frame(device.frame(3), tuning.quality, FULL);
    g.rest(60_000);
    expect(g.status.state).toBe('resting');
    while (device.t < 60_000) expect(g.frame(device.frame(3), tuning.quality, FULL)).toBe(3);
  });

  it('frame times that are not numbers are ignored', () => {
    const tuning = createTuning();
    const g = createBudgetGovernor(120);
    g.reset(2, tuning.quality);
    for (const frameMs of [Number.NaN, -5, Number.POSITIVE_INFINITY])
      expect(g.frame({ frameMs, simMs: 0, steps: 0 }, tuning.quality, FULL)).toBe(2);
  });
});
