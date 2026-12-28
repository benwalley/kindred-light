import type { Tuning } from '../../config/tuning';
import type { Tier } from '../../render/quality/tiers';
import { createBudgetGovernor } from './budget';

/**
 * Who picks the quality tier (PH3.3, VIS-R02, DEC-0104): a swappable rule behind one interface
 * (MOD-03), with a contract suite every model passes (MOD-04,
 * tests/contracts/quality-governor.contract.ts). The controller (quality.ts) feeds it frames and
 * draws what it says; it never reads the game, the screen or storage.
 */

/** One frame's timing, as the loop measured it (the same fields as `FrameStats`). */
export interface FrameSample {
  /** Real time since the previous frame, ms (0 on the first frame after a start or resume). */
  readonly frameMs: number;
  /** Time spent running simulation steps this frame, ms. */
  readonly simMs: number;
  /** Simulation steps run this frame. */
  readonly steps: number;
}

/**
 * The tiers a governor may move between: the next one down or up that draws differently. A tier
 * that would draw at the same cost as its neighbour (every pass it caps already off) is skipped.
 */
export interface TierLadder {
  /** The next tier below `tier` that costs less, or -1 at the bottom. */
  below(tier: Tier): Tier | -1;
  /** The next tier above `tier` that costs more, or -1 at the top. */
  above(tier: Tier): Tier | -1;
}

/** What the governor is doing, for the perf overlay and `klDebug.quality()`. Reused, not copied. */
export interface GovernorStatus {
  /** `warmup`, `resting`, `watching`, `checking` (a drop), `trying` (a climb) or `fixed`. */
  state: string;
  /** Why the tier last changed or held, in a few words. */
  reason: string;
  /**
   * The display period the last window was judged by: the fastest twentieth of frames, the
   * fastest over recent windows, ms (33.3 when the screen is capped at 30).
   */
  periodMs: number;
  /** The last window's share of slow frames, 0 to 1. */
  slowShare: number;
  /**
   * The last window's verdict: `good`, `mixed`, `over` (drawing too much), `sim` (the sim is) or
   * `rate` (the screen's own rate may have dropped to the cap: not judged).
   */
  verdict: string;
  drops: number;
  climbs: number;
  reverts: number;
  /** Tier changes since the last reset. */
  changes: number;
}

export interface QualityGovernor {
  /** The tier to draw at. */
  readonly tier: Tier;
  /**
   * The tier the governor last decided on (a drop that helped, a climb that held, a move back),
   * or -1 if it has decided nothing since its reset. The controller remembers this one (SAV-06).
   */
  readonly settled: Tier | -1;
  readonly status: Readonly<GovernorStatus>;
  /** Starts again at `start`: forgets every window and backoff, and waits `quality.warmup`. */
  reset(start: Tier, q: Tuning['quality']): void;
  /**
   * Judges no frames for the next `ms` of frame time (a resume, a redraw, the panel). The frames
   * of the window so far still count.
   */
  rest(ms: number): void;
  /** Counts one frame and returns the tier to draw at from now on. Allocates nothing. */
  frame(sample: FrameSample, q: Tuning['quality'], ladder: TierLadder): Tier;
}

export interface QualityModel {
  readonly id: string;
  /** A new governor; `stepHz` is the sim's fixed step rate (`sim.hz`). */
  create(stepHz: number): QualityGovernor;
}

/** `fixed`: stays at the tier it starts at. For tests, captures and devices measured by hand. */
export function createFixedGovernor(): QualityGovernor {
  let tier: Tier = 3;
  const status: GovernorStatus = {
    state: 'fixed',
    reason: 'fixed model',
    periodMs: 0,
    slowShare: 0,
    verdict: '',
    drops: 0,
    climbs: 0,
    reverts: 0,
    changes: 0,
  };
  return {
    get tier() {
      return tier;
    },
    settled: -1,
    status,
    reset(start) {
      tier = start;
    },
    rest() {},
    frame() {
      return tier;
    },
  };
}

/** Every model, in `quality.model` order. */
export const QUALITY_MODELS: readonly QualityModel[] = [
  { id: 'budget', create: (stepHz) => createBudgetGovernor(stepHz) },
  { id: 'fixed', create: () => createFixedGovernor() },
];

/** The model `quality.model` names (the first for any value out of range). */
export function qualityModelFor(q: Tuning['quality']): QualityModel {
  const index = Math.round(q.model);
  return QUALITY_MODELS[index] ?? (QUALITY_MODELS[0] as QualityModel);
}
