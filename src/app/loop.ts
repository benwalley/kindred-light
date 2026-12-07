import type { Tuning } from '../config/tuning';
import { FixedStepClock } from './fixed-step';

/**
 * The game loop (PH0.3, TEC-10 to TEC-12). Driven by `requestAnimationFrame`; each frame it
 * runs as many fixed 120 Hz simulation steps as the elapsed time calls for (capped), then
 * draws once.
 *
 * - Hidden page: no frames and no steps; on return, the time away is forgotten, not caught up
 *   (TEC-10, NO-06).
 * - Paused (Journal, pause): no steps, but the screen keeps drawing (TEC-12).
 * - Slow time (finger down): steps run at `tuning.time.slowFactor` of real time (CTL-04,
 *   SIM-04). Time eases into and out of slow motion at `tuning.time.slowEase` per second, as
 *   in the Fall prototype; with `reducedMotion` it switches at once (STD-12, DEC-0033).
 *
 * It owns no game state: `step` and `render` are supplied by the caller.
 */

export interface LoopHooks {
  /** Runs one fixed simulation step. `tick` counts steps since the loop was created. */
  step(tick: number): void;
  /** Draws the latest state. `alpha` (0 to 1) is how far the present is past the last step. */
  render(alpha: number): void;
}

/** Timing of the frame just finished. The same object is reused every frame. */
export interface FrameStats {
  /** Real time since the previous frame, ms (0 on the first frame after a start or resume). */
  frameMs: number;
  /** Time spent running simulation steps this frame, ms. */
  simMs: number;
  /** Time spent drawing this frame, ms. */
  renderMs: number;
  /** Simulation steps run this frame. */
  steps: number;
  /** Sim time dropped this frame because the step cap was hit, ms (TEC-11). */
  droppedMs: number;
  /** Steps run since the loop was created. */
  tick: number;
  /** Sim seconds per real second this frame: 1, the slow factor, or 0 when paused. */
  timeScale: number;
}

/** The browser services the loop needs, injectable for tests. */
export interface LoopEnvironment {
  requestFrame(callback: (timestampMs: number) => void): number;
  cancelFrame(handle: number): void;
  /** A high-resolution clock in ms, for measuring work inside a frame. */
  now(): number;
  isHidden(): boolean;
  /** Calls `listener` whenever the page is hidden or shown. Returns an unsubscribe. */
  onVisibilityChange(listener: () => void): () => void;
}

export interface Loop {
  start(): void;
  stop(): void;
  readonly running: boolean;
  /** Stops the simulation but keeps drawing (TEC-12). */
  paused: boolean;
  /** Runs the simulation at `tuning.time.slowFactor` (CTL-04). */
  slowTime: boolean;
  /** Switch slow time at once instead of easing (prefers-reduced-motion, STD-12). */
  reducedMotion: boolean;
  /** Sim seconds per real second in the last frame: 1, eased toward the slow factor, or 0. */
  readonly timeScale: number;
  /** Steps run so far. */
  readonly tick: number;
  /** Calls `listener` after every frame with that frame's timing. Returns an unsubscribe. */
  onFrame(listener: (stats: Readonly<FrameStats>) => void): () => void;
}

export function createLoop(
  hooks: LoopHooks,
  tuning: Tuning,
  env: LoopEnvironment = browserEnvironment(),
): Loop {
  // The sim rate is fixed for the life of the loop (SIM-04).
  const clock = new FixedStepClock(1 / tuning.sim.hz);
  const listeners = new Set<(stats: Readonly<FrameStats>) => void>();
  const stats: FrameStats = {
    frameMs: 0,
    simMs: 0,
    renderMs: 0,
    steps: 0,
    droppedMs: 0,
    tick: 0,
    timeScale: 1,
  };

  let tick = 0;
  let running = false;
  let paused = false;
  let slowTime = false;
  let reducedMotion = false;
  /** The eased time scale, ignoring pause. */
  let easedScale = 1;
  let frameHandle: number | undefined;
  let lastTimestamp: number | undefined;
  let unsubscribeVisibility: (() => void) | undefined;

  const scheduleFrame = (): void => {
    if (frameHandle === undefined) frameHandle = env.requestFrame(frame);
  };

  const cancelScheduledFrame = (): void => {
    if (frameHandle !== undefined) env.cancelFrame(frameHandle);
    frameHandle = undefined;
  };

  /** Forget elapsed time, so the next frame starts fresh instead of catching up. */
  const forgetElapsed = (): void => {
    lastTimestamp = undefined;
    clock.reset();
  };

  function frame(timestamp: number): void {
    frameHandle = undefined;
    if (!running || env.isHidden()) return;

    const frameMs = lastTimestamp === undefined ? 0 : Math.max(0, timestamp - lastTimestamp);
    lastTimestamp = timestamp;

    const target = slowTime ? tuning.time.slowFactor : 1;
    // Ease by real time, frame-rate independent; the first frame after a start snaps.
    const ease =
      reducedMotion || frameMs === 0 ? 1 : 1 - Math.exp(-tuning.time.slowEase * (frameMs / 1000));
    easedScale += (target - easedScale) * ease;
    if (Math.abs(target - easedScale) < 1e-4) easedScale = target;
    const timeScale = paused ? 0 : easedScale;
    const advance = clock.advance(frameMs / 1000, timeScale, tuning.sim.maxStepsPerFrame);
    const steps = advance.steps;
    const droppedMs = advance.droppedSeconds * 1000;
    const alpha = advance.alpha;

    const simStart = env.now();
    for (let i = 0; i < steps; i++) {
      hooks.step(tick);
      tick++;
    }
    const renderStart = env.now();
    hooks.render(alpha);
    const renderEnd = env.now();

    stats.frameMs = frameMs;
    stats.simMs = renderStart - simStart;
    stats.renderMs = renderEnd - renderStart;
    stats.steps = steps;
    stats.droppedMs = droppedMs;
    stats.tick = tick;
    stats.timeScale = timeScale;
    for (const listener of listeners) listener(stats);

    scheduleFrame();
  }

  const onVisibilityChange = (): void => {
    if (!running) return;
    if (env.isHidden()) {
      cancelScheduledFrame();
    } else {
      forgetElapsed();
      scheduleFrame();
    }
  };

  return {
    start() {
      if (running) return;
      running = true;
      forgetElapsed();
      unsubscribeVisibility = env.onVisibilityChange(onVisibilityChange);
      if (!env.isHidden()) scheduleFrame();
    },
    stop() {
      if (!running) return;
      running = false;
      cancelScheduledFrame();
      unsubscribeVisibility?.();
      unsubscribeVisibility = undefined;
    },
    get running() {
      return running;
    },
    get paused() {
      return paused;
    },
    set paused(value: boolean) {
      paused = value;
    },
    get slowTime() {
      return slowTime;
    },
    set slowTime(value: boolean) {
      slowTime = value;
    },
    get reducedMotion() {
      return reducedMotion;
    },
    set reducedMotion(value: boolean) {
      reducedMotion = value;
    },
    get timeScale() {
      return stats.timeScale;
    },
    get tick() {
      return tick;
    },
    onFrame(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export function browserEnvironment(): LoopEnvironment {
  return {
    requestFrame: (callback) => window.requestAnimationFrame(callback),
    cancelFrame: (handle) => window.cancelAnimationFrame(handle),
    now: () => performance.now(),
    isHidden: () => document.visibilityState === 'hidden',
    onVisibilityChange(listener) {
      document.addEventListener('visibilitychange', listener);
      return () => document.removeEventListener('visibilitychange', listener);
    },
  };
}
