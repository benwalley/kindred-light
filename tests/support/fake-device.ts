import type { FrameSample } from '../../src/app/quality/governor';
import type { Tier } from '../../src/render/quality/tiers';

/**
 * A phone, faked for the quality governor's tests (PH3.3, DEC-0104): each frame costs some work
 * at the tier drawn, and the screen shows it at its next refresh (vsync), so frame times come in
 * whole periods, as rAF reports them. The sim runs 120 Hz steps for the time that passed, at most
 * 4 a frame (TEC-11), each costing `simPerStepMs`. Deterministic: a seeded jitter.
 */
export interface DeviceSpec {
  /**
   * The screen's refresh rate (rAF's): 60, 90, 120, 144; 30 in Low Power Mode. Or a function of
   * the time (s), for Low Power Mode switched on and off mid-play.
   */
  readonly hz: number | ((seconds: number) => number);
  /** Drawing work a frame at each tier, T0 first, ms; or a function of the tier and time (s). */
  readonly cost:
    readonly [number, number, number, number] | ((tier: Tier, seconds: number) => number);
  /** Each frame's work varies by up to this share either way. */
  readonly jitter?: number;
  readonly simPerStepMs?: number;
  /** Every this many seconds, one frame stalls for `stallMs` (a hiccup, a notification). */
  readonly stallEvery?: number;
  readonly stallMs?: number;
  /** Every this many seconds, the page is hidden and comes back (rAF reports a frame time of 0). */
  readonly resumeEvery?: number;
  /**
   * After each stall and return, frames take at least `frameMs` for `seconds` while the game
   * catches up (textures uploaded again, the sim's steps capped).
   */
  readonly catchUp?: { readonly seconds: number; readonly frameMs: number };
  /**
   * rAF's timestamps arrive up to this late (ms) and, with `wholeMs`, in whole ms, as a browser's
   * do: a late frame is followed by a short one.
   */
  readonly lateMs?: number;
  readonly wholeMs?: boolean;
  readonly seed?: number;
}

const STEP_MS = 1000 / 120;
const MAX_STEPS = 4;

export class FakeDevice {
  /** Time since the start, ms. */
  t = 0;
  private acc = 0;
  private steps = 2;
  private seed: number;
  private nextStall: number;
  private nextResume: number;
  /** Catching up until this time, ms. */
  private catchUpUntil = -1;
  /** The last timestamp reported, ms. */
  private stamp = 0;
  private readonly sample = { frameMs: 0, simMs: 0, steps: 0 };

  constructor(private readonly spec: DeviceSpec) {
    this.seed = spec.seed ?? 12345;
    this.nextStall = (spec.stallEvery ?? Infinity) * 1000;
    this.nextResume = (spec.resumeEvery ?? Infinity) * 1000;
  }

  /** The next frame's timing, drawn at `tier`. The same object each time. */
  frame(tier: Tier): FrameSample {
    const spec = this.spec;
    const hz = typeof spec.hz === 'function' ? spec.hz(this.t / 1000) : spec.hz;
    const period = 1000 / hz;
    const s = this.sample;
    if (this.t >= this.nextResume) {
      this.nextResume += (spec.resumeEvery ?? Infinity) * 1000;
      this.startCatchUp();
      s.frameMs = 0;
      s.simMs = 0;
      s.steps = 0;
      return s;
    }
    const base =
      typeof spec.cost === 'function' ? spec.cost(tier, this.t / 1000) : (spec.cost[tier] ?? 0);
    const jitter = spec.jitter ?? 0;
    const simMs = this.steps * (spec.simPerStepMs ?? 0.5);
    const work = base * (1 + jitter * (this.random() * 2 - 1)) + simMs;
    const least = this.t < this.catchUpUntil ? (spec.catchUp?.frameMs ?? 0) : 0;
    let frameMs = period * Math.max(1, Math.ceil(Math.max(work, least) / period - 1e-9));
    if (this.t >= this.nextStall) {
      this.nextStall += (spec.stallEvery ?? Infinity) * 1000;
      frameMs = spec.stallMs ?? 500;
      this.catchUpUntil = this.t + frameMs + (spec.catchUp?.seconds ?? 0) * 1000;
    }
    this.t += frameMs;
    if (spec.lateMs !== undefined) {
      let stamp = this.t + this.random() * spec.lateMs;
      if (spec.wholeMs) stamp = Math.floor(stamp);
      frameMs = Math.max(0.1, stamp - this.stamp);
      this.stamp = stamp;
    }
    s.frameMs = frameMs;
    s.simMs = simMs;
    s.steps = this.steps;
    // The steps the next frame runs: the time that passed, in 120 Hz steps, capped.
    this.acc += frameMs;
    this.steps = Math.min(MAX_STEPS, Math.floor(this.acc / STEP_MS));
    this.acc = Math.min(this.acc - this.steps * STEP_MS, STEP_MS);
    return s;
  }

  private startCatchUp(): void {
    this.catchUpUntil = this.t + (this.spec.catchUp?.seconds ?? 0) * 1000;
  }

  private random(): number {
    // mulberry32
    this.seed = (this.seed + 0x6d2b79f5) | 0;
    let r = Math.imul(this.seed ^ (this.seed >>> 15), 1 | this.seed);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  }
}

/** What a run did: time spent at each tier (s), tier changes and the tier it ended at. */
export interface RunResult {
  readonly seconds: [number, number, number, number];
  readonly changes: number;
  readonly final: Tier;
  /** When each change happened (s) and to which tier. */
  readonly log: { at: number; tier: Tier }[];
}

/** Runs `device` for `seconds`, drawing at whatever `frame` returns each time. */
export function runDevice(
  device: FakeDevice,
  seconds: number,
  start: Tier,
  frame: (sample: FrameSample) => Tier,
): RunResult {
  const at: [number, number, number, number] = [0, 0, 0, 0];
  const log: { at: number; tier: Tier }[] = [];
  let tier = start;
  while (device.t < seconds * 1000) {
    const before = device.t;
    const sample = device.frame(tier);
    at[tier] += (device.t - before) / 1000;
    const next = frame(sample);
    if (next !== tier) log.push({ at: device.t / 1000, tier: next });
    tier = next;
  }
  return { seconds: at, changes: log.length, final: tier, log };
}
