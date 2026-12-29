import type { SimQueries } from '../sim';

/**
 * The renderer's one adapter onto the spark arrays (MOD-06 fast path). It also keeps where
 * each spark was before the latest step, so drawing can sit between steps (`alpha` from the
 * loop). That matters most in slow motion, when a step only comes every few frames.
 */
export class FlockView {
  private prevX: Float32Array;
  private prevY: Float32Array;

  constructor(private readonly queries: SimQueries) {
    const { posX, posY } = queries.getSparkArrays();
    this.prevX = Float32Array.from(posX);
    this.prevY = Float32Array.from(posY);
  }

  get count(): number {
    return this.queries.getSparkCount();
  }

  /** Call before each sim step: remembers where the sparks are now. */
  capture(): void {
    const { posX, posY } = this.queries.getSparkArrays();
    if (this.prevX.length !== posX.length) {
      this.prevX = new Float32Array(posX.length);
      this.prevY = new Float32Array(posY.length);
    }
    this.prevX.set(posX);
    this.prevY.set(posY);
  }

  /**
   * Spark `i` jumped this step (taken off a planet, PH4.4): it is drawn where it is now, not on
   * the way from where it was.
   */
  snap(i: number): void {
    const { posX, posY } = this.queries.getSparkArrays();
    if (i < 0 || i >= this.prevX.length) return;
    this.prevX[i] = posX[i] ?? 0;
    this.prevY[i] = posY[i] ?? 0;
  }

  /** Spark `i`'s x, `alpha` of the way from before the last step to now. */
  x(i: number, alpha: number): number {
    const now = this.queries.getSparkArrays().posX[i] ?? 0;
    const before = this.prevX[i] ?? now;
    return before + (now - before) * alpha;
  }

  y(i: number, alpha: number): number {
    const now = this.queries.getSparkArrays().posY[i] ?? 0;
    const before = this.prevY[i] ?? now;
    return before + (now - before) * alpha;
  }
}
