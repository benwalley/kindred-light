import type { Tuning } from '../config/tuning';

/**
 * The finger's speed as it lifts from a pan in Send, so the camera can slide on (CTL-22,
 * DEC-0117). It keeps the last few positions in a fixed ring (no allocation per move) and reads
 * the speed over the last `camera.flingWindow` seconds before the lift: a finger that stopped
 * before lifting has no recent movement, so it reads 0 and the camera stays put.
 */
export interface FlingTracker {
  /** Forgets every sample: a new touch starts. */
  reset(): void;
  /** The finger was at screen `x`, `y` (CSS px) at page time `time` ms. */
  add(x: number, y: number, time: number): void;
  /**
   * The finger's velocity in screen px/s as it lifted at `x`, `y` at `time` ms, written to
   * `out`; capped at `camera.flingMax`, and 0 below `camera.flingMin`.
   */
  release(x: number, y: number, time: number, camera: Tuning['camera'], out: FlingVelocity): void;
}

export interface FlingVelocity {
  x: number;
  y: number;
}

/** Samples kept: enough for the window at 240 Hz pointer events. */
const SAMPLES = 32;

export function createFlingTracker(): FlingTracker {
  const xs = new Float64Array(SAMPLES);
  const ys = new Float64Array(SAMPLES);
  const ts = new Float64Array(SAMPLES);
  let count = 0;
  let head = 0;

  return {
    reset() {
      count = 0;
      head = 0;
    },
    add(x, y, time) {
      xs[head] = x;
      ys[head] = y;
      ts[head] = time;
      head = (head + 1) % SAMPLES;
      count = Math.min(SAMPLES, count + 1);
    },
    release(x, y, time, camera, out) {
      out.x = 0;
      out.y = 0;
      const window = Math.max(0, camera.flingWindow) * 1000;
      // The oldest sample still inside the window, walking back from the newest.
      let from = -1;
      for (let n = 0; n < count; n++) {
        const k = (head - 1 - n + SAMPLES) % SAMPLES;
        const age = time - (ts[k] ?? 0);
        if (age > window) break;
        if (age > 0) from = k;
      }
      if (from < 0) return;
      const dt = (time - (ts[from] ?? 0)) / 1000;
      const vx = (x - (xs[from] ?? 0)) / dt;
      const vy = (y - (ys[from] ?? 0)) / dt;
      const speed = Math.hypot(vx, vy);
      if (!(speed >= camera.flingMin) || !Number.isFinite(speed)) return;
      const k = Math.min(1, Math.max(0, camera.flingMax) / speed);
      out.x = vx * k;
      out.y = vy * k;
    },
  };
}

/**
 * Slows a fling's velocity (screen px/s) over `seconds` with `camera.flingFriction`: an
 * exponential ease, so it slides about `speed / friction` px in all. Returns false once it is
 * slower than `camera.flingStop` (and zeroes it): the slide is over.
 */
export function slowFling(v: FlingVelocity, seconds: number, camera: Tuning['camera']): boolean {
  const k = Math.exp(-Math.max(0, camera.flingFriction) * Math.max(0, seconds));
  v.x *= k;
  v.y *= k;
  if (Math.hypot(v.x, v.y) < camera.flingStop) {
    v.x = 0;
    v.y = 0;
    return false;
  }
  return true;
}
