/** Histogram bins, ms wide. */
const BIN_MS = 0.5;
/** Bins: 0 to 100 ms; the last holds every longer frame. */
const BINS = 200;

/**
 * A few seconds of frame times, summarised for the quality governor (PH3.3, DEC-0104): a
 * histogram of intervals in half-millisecond bins, so a percentile and a count of slow frames
 * cost one walk of 200 bins when the window closes; and sums for the mean frame time and the
 * sim's cost per step. Fixed size, reused, allocation-free (STD-04, DEC-0079).
 */
export class FrameWindow {
  /** Frames counted. */
  n = 0;
  /** Their total time, ms. */
  ms = 0;
  /** Their total time with each frame clamped (so a stall doesn't swamp the mean), ms. */
  clamped = 0;
  /** Time in stalls (frames longer than the clamp), each clamped, ms. */
  stalled = 0;
  /** Sim time and steps in those frames. */
  sim = 0;
  steps = 0;
  private readonly bins = new Uint16Array(BINS);

  add(frameMs: number, clampMs: number, simMs: number, steps: number): void {
    const bin = Math.min(BINS - 1, Math.floor(frameMs / BIN_MS));
    // A window this long never holds 65,535 frames (2 s at 240 Hz is 480); saturate anyway.
    if ((this.bins[bin] ?? 0) < 0xffff) this.bins[bin] = (this.bins[bin] ?? 0) + 1;
    this.n++;
    this.ms += frameMs;
    this.clamped += Math.min(frameMs, clampMs);
    if (frameMs > clampMs) this.stalled += clampMs;
    if (steps > 0 && Number.isFinite(simMs) && simMs > 0) {
      this.sim += simMs;
      this.steps += steps;
    }
  }

  /** The mean frame time, each frame clamped, ms (0 with no frames). */
  mean(): number {
    return this.n > 0 ? this.clamped / this.n : 0;
  }

  /**
   * The frame time `share` (0 to 1) of the frames are at or under, to the middle of its bin, ms.
   * A low percentile is the display's own period: the fastest frames it offers (budget.ts).
   */
  percentile(share: number): number {
    if (this.n === 0) return 0;
    const want = Math.max(1, Math.ceil(share * this.n));
    let seen = 0;
    for (let b = 0; b < BINS; b++) {
      seen += this.bins[b] ?? 0;
      if (seen >= want) return (b + 0.5) * BIN_MS;
    }
    return BINS * BIN_MS;
  }

  /**
   * Frames longer than `ms` (to the bin: a bin counts when it starts at or past `ms`; the last bin,
   * every frame of 99.5 ms or more, counts for any `ms` past it).
   */
  countOver(ms: number): number {
    let count = 0;
    const from = Math.min(BINS - 1, Math.max(0, Math.ceil(ms / BIN_MS)));
    for (let b = from; b < BINS; b++) count += this.bins[b] ?? 0;
    return count;
  }

  clear(): void {
    this.bins.fill(0);
    this.n = 0;
    this.ms = 0;
    this.clamped = 0;
    this.stalled = 0;
    this.sim = 0;
    this.steps = 0;
  }
}
