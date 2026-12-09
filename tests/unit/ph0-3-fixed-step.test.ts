import { describe, expect, it } from 'vitest';
import { FixedStepClock } from '../../src/app/fixed-step';

const STEP = 1 / 120;

/** Advances the clock through `frames` frames and returns the total steps run. */
function run(clock: FixedStepClock, frames: number, frameSeconds: number, scale = 1, cap = 6) {
  let steps = 0;
  let dropped = 0;
  for (let i = 0; i < frames; i++) {
    const r = clock.advance(frameSeconds, scale, cap);
    steps += r.steps;
    dropped += r.droppedSeconds;
  }
  return { steps, dropped };
}

describe('PH0.3: fixed-step clock', () => {
  it('SIM-04: runs exactly two 120 Hz steps per 60 Hz frame', () => {
    const clock = new FixedStepClock(STEP);
    for (let i = 0; i < 600; i++) {
      expect(clock.advance(1 / 60, 1, 6).steps).toBe(2);
    }
  });

  it('SIM-04: keeps real time over many uneven frames', () => {
    const clock = new FixedStepClock(STEP);
    const frames = [1 / 60, 1 / 30, 1 / 144, 0.021, 0.0113];
    let seconds = 0;
    let steps = 0;
    for (let i = 0; i < 1000; i++) {
      const dt = frames[i % frames.length] ?? 0;
      seconds += dt;
      steps += clock.advance(dt, 1, 6).steps;
    }
    // Never more than one step behind real time, and never ahead of it.
    expect(seconds * 120 - steps).toBeGreaterThanOrEqual(-1e-6);
    expect(seconds * 120 - steps).toBeLessThan(1 + 1e-6);
  });

  it('reports leftover time as alpha between 0 and 1', () => {
    const clock = new FixedStepClock(STEP);
    const r = clock.advance(STEP * 2.25, 1, 6);
    expect(r.steps).toBe(2);
    expect(r.alpha).toBeCloseTo(0.25, 6);
    const next = clock.advance(STEP * 0.5, 1, 6);
    expect(next.steps).toBe(0);
    expect(next.alpha).toBeCloseTo(0.75, 6);
    expect(clock.advance(STEP * 0.25, 1, 6)).toMatchObject({ steps: 1 });
  });

  it('CTL-19 / SIM-04: slow motion runs fewer steps of the same length', () => {
    const clock = new FixedStepClock(STEP);
    // One real second at 18% is 0.18 sim seconds: 21.6 steps.
    const { steps } = run(clock, 60, 1 / 60, 0.18);
    expect(steps).toBe(21);
    expect(clock.stepSeconds).toBe(STEP);
  });

  it('TEC-12: a time scale of 0 runs no steps and keeps leftover time', () => {
    const clock = new FixedStepClock(STEP);
    const before = clock.advance(STEP * 0.5, 1, 6).alpha;
    const { steps } = run(clock, 100, 1 / 60, 0);
    expect(steps).toBe(0);
    expect(clock.advance(0, 1, 6).alpha).toBeCloseTo(before, 9);
  });

  it('TEC-11: caps steps per frame and drops the rest instead of queuing it', () => {
    const clock = new FixedStepClock(STEP);
    const r = clock.advance(0.5, 1, 6); // 60 steps' worth
    expect(r.steps).toBe(6);
    expect(r.droppedSeconds).toBeCloseTo(54 * STEP, 9);
    // Nothing is owed afterwards: the next normal frame runs normally.
    expect(clock.advance(1 / 60, 1, 6)).toMatchObject({ steps: 2, droppedSeconds: 0 });
  });

  it('TEC-11: a steady 30 fps frame is not capped at the default of 6', () => {
    const clock = new FixedStepClock(STEP);
    const { steps, dropped } = run(clock, 30, 1 / 30);
    expect(steps).toBe(120);
    expect(dropped).toBe(0);
  });

  it('treats negative and invalid inputs as zero', () => {
    const clock = new FixedStepClock(STEP);
    for (const bad of [-1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(clock.advance(bad, 1, 6).steps).toBe(0);
      expect(clock.advance(1, bad, 6).steps).toBe(0);
    }
    expect(clock.advance(1 / 60, 1, -3)).toMatchObject({ steps: 0 });
  });

  it('reset forgets leftover time', () => {
    const clock = new FixedStepClock(STEP);
    clock.advance(STEP * 0.9, 1, 6);
    clock.reset();
    expect(clock.advance(STEP * 0.5, 1, 6)).toMatchObject({ steps: 0, alpha: 0.5 });
  });

  it('rejects a step length that is not a positive number', () => {
    for (const bad of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => new FixedStepClock(bad)).toThrow(RangeError);
    }
  });
});
