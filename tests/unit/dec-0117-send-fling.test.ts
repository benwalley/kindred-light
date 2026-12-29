import { describe, expect, it } from 'vitest';
import { createTuning } from '../../src/config/tuning';
import { createFlingTracker, slowFling } from '../../src/input/fling';

describe('CTL-22 DEC-0117: a pan in Send lifted while moving slides on', () => {
  const { camera } = createTuning();

  /** A finger moving at `vx` px/s, sampled every 8 ms for `ms`, from page time 1000. */
  const drag = (vx: number, ms: number) => {
    const track = createFlingTracker();
    let t = 1000;
    let x = 100;
    track.add(x, 200, t);
    for (let k = 0; k < ms / 8; k++) {
      t += 8;
      x += (vx * 8) / 1000;
      track.add(x, 200, t);
    }
    return { track, x, t };
  };

  it('reads the finger speed as it lifts', () => {
    const { track, x, t } = drag(1200, 200);
    const out = { x: 0, y: 0 };
    track.release(x + (1200 * 8) / 1000, 200, t + 8, camera, out);
    expect(out.x).toBeCloseTo(1200, 0);
    expect(out.y).toBe(0);
  });

  it('a finger that stopped before lifting does not slide', () => {
    const { track, x, t } = drag(1200, 200);
    const out = { x: 1, y: 1 };
    track.release(x, 200, t + camera.flingWindow * 1000 + 30, camera, out);
    expect(out).toEqual({ x: 0, y: 0 });
  });

  it('a slow pan stops dead, a very fast one is capped', () => {
    const out = { x: 0, y: 0 };
    const slow = drag(camera.flingMin / 2, 200);
    slow.track.release(slow.x, 200, slow.t, camera, out);
    expect(out.x).toBe(0);
    const fast = drag(camera.flingMax * 3, 100);
    fast.track.release(fast.x, 200, fast.t, camera, out);
    expect(Math.hypot(out.x, out.y)).toBeCloseTo(camera.flingMax, 3);
  });

  it('slows to a stop, sliding about speed ÷ friction px', () => {
    const v = { x: 2000, y: 0 };
    let moved = 0;
    let frames = 0;
    while (slowFling(v, 0, camera) && frames < 10_000) {
      moved += v.x / 60;
      slowFling(v, 1 / 60, camera);
      frames++;
    }
    expect(v).toEqual({ x: 0, y: 0 });
    expect(moved).toBeGreaterThan((2000 / camera.flingFriction) * 0.9);
    expect(moved).toBeLessThan((2000 / camera.flingFriction) * 1.05);
    // A slide of a couple of seconds, not an endless drift.
    expect(frames / 60).toBeLessThan(3);
  });
});
