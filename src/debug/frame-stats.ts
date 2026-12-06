import type { FrameStats } from '../app/loop';

/**
 * Collects frame timings over a short window and summarizes them (average and peak), so the
 * performance overlay (STD-07) shows steady numbers instead of flickering every frame.
 * Pure, so it is unit-tested directly.
 */

export interface Spread {
  avg: number;
  max: number;
}

export interface FrameSummary {
  /** Frames in the window. */
  frames: number;
  /** Frames per real second. */
  fps: number;
  frameMs: Spread;
  simMs: Spread;
  renderMs: Spread;
  /** Simulation steps per frame. */
  steps: Spread;
  drawCalls: Spread;
  /** Sim time dropped in the whole window, ms (TEC-11). */
  droppedMs: number;
  /** Values from the last frame of the window. */
  tick: number;
  timeScale: number;
}

const spread = (): Spread => ({ avg: 0, max: 0 });

const TRACKED = ['frameMs', 'simMs', 'renderMs', 'steps', 'drawCalls'] as const;
type Tracked = (typeof TRACKED)[number];
type PerTracked = Record<Tracked, number>;

export class FrameStatsWindow {
  readonly summary: FrameSummary = {
    frames: 0,
    fps: 0,
    frameMs: spread(),
    simMs: spread(),
    renderMs: spread(),
    steps: spread(),
    drawCalls: spread(),
    droppedMs: 0,
    tick: 0,
    timeScale: 1,
  };

  private frames = 0;
  private elapsedMs = 0;
  private droppedMs = 0;
  private readonly sums: PerTracked = { frameMs: 0, simMs: 0, renderMs: 0, steps: 0, drawCalls: 0 };
  private readonly maxes: PerTracked = {
    frameMs: 0,
    simMs: 0,
    renderMs: 0,
    steps: 0,
    drawCalls: 0,
  };

  constructor(readonly windowMs = 500) {}

  /** Adds one frame. Returns true when a window has just closed and `summary` is updated. */
  add(stats: Readonly<FrameStats>, drawCalls: number): boolean {
    this.frames++;
    this.elapsedMs += stats.frameMs;
    this.droppedMs += stats.droppedMs;
    this.track('frameMs', stats.frameMs);
    this.track('simMs', stats.simMs);
    this.track('renderMs', stats.renderMs);
    this.track('steps', stats.steps);
    this.track('drawCalls', drawCalls);
    if (this.elapsedMs < this.windowMs) return false;

    const s = this.summary;
    s.frames = this.frames;
    s.fps = (this.frames * 1000) / this.elapsedMs;
    for (const key of TRACKED) {
      s[key].avg = this.sums[key] / this.frames;
      s[key].max = this.maxes[key];
      this.sums[key] = 0;
      this.maxes[key] = 0;
    }
    s.droppedMs = this.droppedMs;
    s.tick = stats.tick;
    s.timeScale = stats.timeScale;

    this.frames = 0;
    this.elapsedMs = 0;
    this.droppedMs = 0;
    return true;
  }

  private track(key: Tracked, value: number): void {
    this.sums[key] += value;
    if (value > this.maxes[key]) this.maxes[key] = value;
  }
}
