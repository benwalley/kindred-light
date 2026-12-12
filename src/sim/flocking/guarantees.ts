import type { FlockingView } from './model';

/**
 * The flocking guarantees, kept by the Flocking system around any model (MOD-04,
 * simulation.md#movement-and-flocking-models). PH1.8 has one group: every spark but the
 * leader, which follows it. Groups the player draws arrive with PH1.12 and each keeps these
 * on its own.
 */

/**
 * FLK-22: how much flocking a spark keeps, from its time to contact with a surface along its
 * velocity, s: all of it at `fadeTime` or more, nothing at contact, a straight line between.
 */
export function surfaceFade(timeToContact: number, fadeTime: number): number {
  if (!(fadeTime > 0)) return 1;
  if (!(timeToContact < fadeTime)) return 1;
  return timeToContact > 0 ? timeToContact / fadeTime : 0;
}

/**
 * Applies the guarantees to the flocking accelerations `ax/ay` the model wrote, in order:
 *
 * 1. **FLK-22:** each spark's acceleration is scaled by its `fade` (1 far from surfaces).
 * 2. **FLK-20:** the group's fade-weighted mean is taken off, so the group's accelerations sum
 *    to zero and its centre moves only as steering, avoidance and collisions dictate. A spark
 *    with no flocking left (fade 0) stays at zero.
 * 3. **FLK-21:** flocking can't push a spark faster than `maxRelativeSpeed` against its
 *    group's mean velocity, nor push one already faster (steering can, catching up) any
 *    faster. If it would, the whole group's flocking is scaled down for this step, just
 *    enough, so the sum stays exactly zero and step 2 still holds. This bounds flocking's own
 *    push, not the spark's velocity, which Integrate owns (MOD-02), so a follower can still
 *    catch up faster than its group (DEC-0042). In flight the bound never bites (measured with
 *    full-strength turns at top speed); it is there for a model or numbers gone wrong. A
 *    streaming spark's cap grows with its stream factor, to `streamScale` × at full stream
 *    (PH1.11, DEC-0047): a stream is narrower and faster inside than a murmuration.
 *
 * Returns the scale step 3 applied: 1 unless the bound bit.
 */
export function keepFlockingGuarantees(
  view: FlockingView,
  ax: Float32Array,
  ay: Float32Array,
  fade: Float32Array,
  maxRelativeSpeed: number,
  dt: number,
  streamFactor?: Float32Array,
  streamScale = 1,
): number {
  const n = view.sparkCount;
  const li = view.leader;
  const { velX, velY } = view;
  let weight = 0;
  let sumX = 0;
  let sumY = 0;
  let meanVX = 0;
  let meanVY = 0;
  let members = 0;
  for (let i = 0; i < n; i++) {
    if (i === li) continue;
    const f = fade[i] ?? 1;
    const x = (ax[i] ?? 0) * f;
    const y = (ay[i] ?? 0) * f;
    ax[i] = x;
    ay[i] = y;
    weight += f;
    sumX += x;
    sumY += y;
    meanVX += velX[i] ?? 0;
    meanVY += velY[i] ?? 0;
    members++;
  }
  if (li >= 0 && li < n) {
    ax[li] = 0;
    ay[li] = 0;
  }
  if (members === 0) return 1;
  meanVX /= members;
  meanVY /= members;
  const offX = weight > 0 ? sumX / weight : 0;
  const offY = weight > 0 ? sumY / weight : 0;
  let scale = 1;

  for (let i = 0; i < n; i++) {
    if (i === li) continue;
    const f = fade[i] ?? 1;
    // A spark with no flocking left keeps exactly none (not -0 from the subtraction).
    const x = f === 0 ? 0 : (ax[i] ?? 0) - offX * f;
    const y = f === 0 ? 0 : (ay[i] ?? 0) - offY * f;
    ax[i] = x;
    ay[i] = y;

    // The largest share s of this push that keeps |rel + s·push·dt| within the cap.
    const rx = (velX[i] ?? 0) - meanVX;
    const ry = (velY[i] ?? 0) - meanVY;
    // A spark already over the cap may not be pushed further over it.
    const r2 = rx * rx + ry * ry;
    const cap = maxRelativeSpeed * (1 + (streamScale - 1) * (streamFactor?.[i] ?? 0));
    const cap2 = cap * cap;
    const limit2 = r2 > cap2 ? r2 : cap2;
    const bx = x * dt;
    const by = y * dt;
    const b2 = bx * bx + by * by;
    const ex = rx + bx * scale;
    const ey = ry + by * scale;
    if (b2 === 0 || ex * ex + ey * ey <= limit2) continue;
    const rb = rx * bx + ry * by;
    const s = (-rb + Math.sqrt(Math.max(0, rb * rb + b2 * (limit2 - r2)))) / b2;
    if (s < scale) scale = Math.max(0, s);
  }

  if (scale < 1) {
    for (let i = 0; i < n; i++) {
      ax[i] = (ax[i] ?? 0) * scale;
      ay[i] = (ay[i] ?? 0) * scale;
    }
  }
  return scale;
}
