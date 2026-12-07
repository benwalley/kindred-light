/**
 * Turns real frame time into a whole number of fixed simulation steps (PH0.3).
 *
 * - Every step is the same length (SIM-04). Slow motion scales how much sim time a real
 *   second is worth, so it changes how many steps run, never the step length.
 * - At most `maxSteps` run per frame. Sim time beyond that is dropped, never queued (TEC-11),
 *   so one slow frame can't snowball into ever slower frames.
 * - What is left over (less than one step) carries to the next frame and is reported as
 *   `alpha`, how far the present is between the last step and the next (0 to 1), for
 *   interpolating positions when drawing.
 *
 * Pure: no clocks or DOM, so it is unit-tested directly.
 */

export interface FrameAdvance {
  /** Steps to run this frame. */
  steps: number;
  /** Leftover time as a share of a step, 0 (inclusive) to 1 (exclusive). */
  alpha: number;
  /** Sim seconds thrown away this frame because the step cap was hit. */
  droppedSeconds: number;
}

/**
 * Leftover time this close to a whole step counts as a whole step, so floating-point error
 * (60 Hz frames are 1/60 s, which isn't exact in binary) doesn't turn an even two steps per
 * frame into one-then-three.
 */
const STEP_TOLERANCE = 1e-6;

export class FixedStepClock {
  private accumulator = 0;
  /** Reused every frame, so advancing allocates nothing. */
  private readonly result: FrameAdvance = { steps: 0, alpha: 0, droppedSeconds: 0 };

  constructor(readonly stepSeconds: number) {
    if (!(stepSeconds > 0) || !Number.isFinite(stepSeconds)) {
      throw new RangeError(`stepSeconds must be a positive number, got ${stepSeconds}`);
    }
  }

  /**
   * Adds one frame of real time, scaled by `timeScale` (1 = normal, 0.08 = slow motion,
   * 0 = stopped), and says how many steps to run. Negative or invalid inputs count as zero.
   * The result object is reused: read it before the next call.
   */
  advance(frameSeconds: number, timeScale: number, maxSteps: number): Readonly<FrameAdvance> {
    const step = this.stepSeconds;
    this.accumulator += nonNegative(frameSeconds) * nonNegative(timeScale);

    let steps = Math.floor(this.accumulator / step + STEP_TOLERANCE);
    this.accumulator = Math.max(0, this.accumulator - steps * step);

    let droppedSeconds = 0;
    const cap = Math.max(0, Math.floor(nonNegative(maxSteps)));
    if (steps > cap) {
      droppedSeconds = (steps - cap) * step;
      steps = cap;
    }

    this.result.steps = steps;
    this.result.alpha = Math.min(this.accumulator / step, 1 - Number.EPSILON);
    this.result.droppedSeconds = droppedSeconds;
    return this.result;
  }

  /** Forgets leftover time, for example when the game comes back from the background. */
  reset(): void {
    this.accumulator = 0;
  }
}

function nonNegative(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}
