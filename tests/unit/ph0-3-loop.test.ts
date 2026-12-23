import { describe, expect, it } from 'vitest';
import { createLoop, type FrameStats, type LoopEnvironment } from '../../src/app/loop';
import { createTuning } from '../../src/config/tuning';
import { setTuningValue } from '../../src/config/tuning-paths';

/** A fake browser: frames run only when the test says so. */
function fakeEnvironment() {
  let pending: ((t: number) => void) | undefined;
  let nextHandle = 1;
  let hidden = false;
  const visibilityListeners = new Set<() => void>();
  let clock = 0;

  const env: LoopEnvironment = {
    requestFrame(callback) {
      pending = callback;
      return nextHandle++;
    },
    cancelFrame() {
      pending = undefined;
    },
    now: () => clock,
    isHidden: () => hidden,
    onVisibilityChange(listener) {
      visibilityListeners.add(listener);
      return () => visibilityListeners.delete(listener);
    },
  };

  return {
    env,
    /** Runs the pending frame at `timestampMs`. Returns false if no frame was requested. */
    frame(timestampMs: number): boolean {
      const callback = pending;
      pending = undefined;
      if (!callback) return false;
      clock = timestampMs;
      callback(timestampMs);
      return true;
    },
    get framePending() {
      return pending !== undefined;
    },
    setHidden(value: boolean) {
      hidden = value;
      for (const listener of visibilityListeners) listener();
    },
    get visibilityListeners() {
      return visibilityListeners.size;
    },
  };
}

function setup() {
  const fake = fakeEnvironment();
  const tuning = createTuning();
  const ticks: number[] = [];
  const alphas: number[] = [];
  const loop = createLoop(
    { step: (tick) => ticks.push(tick), render: (alpha) => alphas.push(alpha) },
    tuning,
    fake.env,
  );
  const frames: FrameStats[] = [];
  loop.onFrame((stats) => frames.push({ ...stats }));
  /** Runs `count` frames `ms` apart, starting after the last timestamp used. */
  let time = 0;
  const runFrames = (count: number, ms = 1000 / 60) => {
    for (let i = 0; i < count; i++) {
      fake.frame(time);
      time += ms;
    }
  };
  const skip = (ms: number) => {
    time += ms;
  };
  return { fake, tuning, loop, ticks, alphas, frames, runFrames, skip };
}

describe('PH0.3: game loop', () => {
  it('TEC-10: draws every frame and runs 120 steps per real second', () => {
    const { loop, ticks, alphas, runFrames } = setup();
    loop.start();
    runFrames(61); // the first frame only draws; the next 60 cover one second
    expect(ticks.length).toBe(120);
    expect(ticks.slice(0, 3)).toEqual([0, 1, 2]);
    expect(loop.tick).toBe(120);
    expect(alphas.length).toBe(61);
  });

  it('reports each frame’s timing', () => {
    const { loop, frames, runFrames } = setup();
    loop.start();
    runFrames(3);
    expect(frames[0]).toMatchObject({ frameMs: 0, steps: 0, tick: 0, timeScale: 1 });
    expect(frames[2]).toMatchObject({ steps: 2, tick: 4, droppedMs: 0, timeScale: 1 });
    expect(frames[2]?.frameMs).toBeCloseTo(1000 / 60, 6);
  });

  it('CTL-19: slow time runs at tuning.time.slowFactor, read live', () => {
    const { loop, tuning, ticks, frames, runFrames } = setup();
    // Time never slows by default (DEC-0046); the mechanism stays for tuning.
    setTuningValue(tuning, 'time.slowFactor', 0.3);
    loop.start();
    loop.reducedMotion = true; // switches at once, so the count is exact
    loop.slowTime = true;
    runFrames(61);
    expect(ticks.length).toBe(36); // 0.3 × 120
    expect(frames.at(-1)?.timeScale).toBe(0.3);

    setTuningValue(tuning, 'time.slowFactor', 0.5);
    ticks.length = 0;
    runFrames(60);
    expect(ticks.length).toBeGreaterThanOrEqual(59);
    expect(ticks.length).toBeLessThanOrEqual(61);
  });

  it('PH1.1 CTL-19: time eases into and out of slow motion at time.slowEase (DEC-0033)', () => {
    const { loop, tuning, frames, runFrames } = setup();
    setTuningValue(tuning, 'time.slowFactor', 0.3);
    loop.start();
    runFrames(2);
    loop.slowTime = true;
    runFrames(1);
    // One 60 fps frame at 14 per second covers 1 - e^(-14/60) ≈ 21% of the way.
    const first = frames.at(-1)?.timeScale ?? 0;
    expect(first).toBeCloseTo(1 - 0.7 * (1 - Math.exp(-14 / 60)), 6);
    runFrames(60); // a second: there
    expect(frames.at(-1)?.timeScale).toBe(0.3);
    expect(loop.timeScale).toBe(0.3);
    loop.slowTime = false;
    runFrames(1);
    expect(frames.at(-1)?.timeScale).toBeGreaterThan(0.3);
    expect(frames.at(-1)?.timeScale).toBeLessThan(0.5);
    runFrames(60);
    expect(frames.at(-1)?.timeScale).toBe(1);
  });

  it('PH1.1 STD-12: with reduced motion, slow time switches at once', () => {
    const { loop, tuning, frames, runFrames } = setup();
    setTuningValue(tuning, 'time.slowFactor', 0.3);
    loop.start();
    loop.reducedMotion = true;
    runFrames(2);
    loop.slowTime = true;
    runFrames(1);
    expect(frames.at(-1)?.timeScale).toBe(0.3);
    loop.slowTime = false;
    runFrames(1);
    expect(frames.at(-1)?.timeScale).toBe(1);
  });

  it('TEC-12: pause stops the simulation but keeps drawing', () => {
    const { loop, ticks, alphas, runFrames } = setup();
    loop.start();
    loop.paused = true;
    runFrames(30);
    expect(ticks.length).toBe(0);
    expect(alphas.length).toBe(30);
    loop.paused = false;
    runFrames(2);
    expect(ticks.length).toBe(4); // two whole frames: nothing owed from the pause
  });

  it('TEC-11: a long frame runs at most sim.maxStepsPerFrame steps and drops the rest', () => {
    const { loop, tuning, ticks, frames, runFrames, skip } = setup();
    loop.start();
    runFrames(1);
    skip(500 - 1000 / 60); // the next frame arrives 500 ms later
    runFrames(1);
    expect(ticks.length).toBe(tuning.sim.maxStepsPerFrame);
    expect(frames.at(-1)?.droppedMs).toBeCloseTo(
      (60 - tuning.sim.maxStepsPerFrame) * (1000 / 120),
      6,
    );
  });

  it('TEC-10 / NO-06 / LGT-11: a hidden page runs nothing, and time away is not caught up', () => {
    const { fake, loop, ticks, frames, runFrames, skip } = setup();
    loop.start();
    runFrames(10);
    const before = ticks.length;

    fake.setHidden(true);
    expect(fake.framePending).toBe(false);
    skip(60_000);
    fake.setHidden(false);
    runFrames(1);
    expect(ticks.length).toBe(before);
    expect(frames.at(-1)).toMatchObject({ frameMs: 0, droppedMs: 0 });

    runFrames(1);
    expect(ticks.length).toBe(before + 2);
  });

  it('stop ends frames and listeners; start resumes without catching up', () => {
    const { fake, loop, ticks, runFrames, skip } = setup();
    loop.start();
    expect(loop.running).toBe(true);
    expect(fake.visibilityListeners).toBe(1);
    runFrames(5);
    loop.stop();
    expect(loop.running).toBe(false);
    expect(fake.framePending).toBe(false);
    expect(fake.visibilityListeners).toBe(0);

    const before = ticks.length;
    skip(10_000);
    loop.start();
    runFrames(1);
    expect(ticks.length).toBe(before);
  });

  it('does not start frames while the page is hidden', () => {
    const { fake, loop } = setup();
    fake.setHidden(true);
    loop.start();
    expect(fake.framePending).toBe(false);
    fake.setHidden(false);
    expect(fake.framePending).toBe(true);
  });
});
