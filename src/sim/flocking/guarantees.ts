import { inGroup, MAX_GROUPS } from '../state';
import type { FlockingView } from './model';

/**
 * The flocking guarantees, kept by the Flocking system around any model (MOD-04,
 * simulation.md#movement-and-flocking-models). Each group keeps them on its own (PH1.12,
 * DEC-0068): yours, every spark but you, and each group you sent, every spark but its leader.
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
 * Returns the smallest scale step 3 applied to any group: 1 unless the bound bit.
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
  const { velX, velY, group, groups, loose } = view;
  weight.fill(0);
  sumX.fill(0);
  sumY.fill(0);
  meanVX.fill(0);
  meanVY.fill(0);
  members.fill(0);
  scale.fill(1);
  for (let i = 0; i < n; i++) {
    const g = group[i] ?? 0;
    // Leaders steer; flocking never moves them (yours, and each sent group's), nor a spark left
    // behind, which only slows to a stop (DEC-0078), nor one that went out (DEC-0089), nor one
    // knocked loose, drifting on its own momentum (DEC-0090).
    if (!inGroup(g) || i === view.leader || groups.leader[g] === i || (loose[i] ?? 0) > 0) {
      ax[i] = 0;
      ay[i] = 0;
      continue;
    }
    const f = fade[i] ?? 1;
    const x = (ax[i] ?? 0) * f;
    const y = (ay[i] ?? 0) * f;
    ax[i] = x;
    ay[i] = y;
    weight[g] = (weight[g] ?? 0) + f;
    sumX[g] = (sumX[g] ?? 0) + x;
    sumY[g] = (sumY[g] ?? 0) + y;
    meanVX[g] = (meanVX[g] ?? 0) + (velX[i] ?? 0);
    meanVY[g] = (meanVY[g] ?? 0) + (velY[i] ?? 0);
    members[g] = (members[g] ?? 0) + 1;
  }
  for (let g = 0; g < MAX_GROUPS; g++) {
    const m = members[g] ?? 0;
    if (m === 0) continue;
    meanVX[g] = (meanVX[g] ?? 0) / m;
    meanVY[g] = (meanVY[g] ?? 0) / m;
    const w = weight[g] ?? 0;
    sumX[g] = w > 0 ? (sumX[g] ?? 0) / w : 0;
    sumY[g] = w > 0 ? (sumY[g] ?? 0) / w : 0;
  }

  for (let i = 0; i < n; i++) {
    const g = group[i] ?? 0;
    if (!inGroup(g) || i === view.leader || groups.leader[g] === i || (loose[i] ?? 0) > 0) {
      continue;
    }
    const f = fade[i] ?? 1;
    // A spark with no flocking left keeps exactly none (not -0 from the subtraction).
    const x = f === 0 ? 0 : (ax[i] ?? 0) - (sumX[g] ?? 0) * f;
    const y = f === 0 ? 0 : (ay[i] ?? 0) - (sumY[g] ?? 0) * f;
    ax[i] = x;
    ay[i] = y;

    // The largest share s of this push that keeps |rel + s·push·dt| within the cap.
    const rx = (velX[i] ?? 0) - (meanVX[g] ?? 0);
    const ry = (velY[i] ?? 0) - (meanVY[g] ?? 0);
    // A spark already over the cap may not be pushed further over it.
    const r2 = rx * rx + ry * ry;
    const cap = maxRelativeSpeed * (1 + (streamScale - 1) * (streamFactor?.[i] ?? 0));
    const cap2 = cap * cap;
    const limit2 = r2 > cap2 ? r2 : cap2;
    const bx = x * dt;
    const by = y * dt;
    const b2 = bx * bx + by * by;
    const k = scale[g] ?? 1;
    const ex = rx + bx * k;
    const ey = ry + by * k;
    if (b2 === 0 || ex * ex + ey * ey <= limit2) continue;
    const rb = rx * bx + ry * by;
    const s = (-rb + Math.sqrt(Math.max(0, rb * rb + b2 * (limit2 - r2)))) / b2;
    if (s < k) scale[g] = Math.max(0, s);
  }

  let least = 1;
  for (let g = 0; g < MAX_GROUPS; g++) least = Math.min(least, scale[g] ?? 1);
  if (least < 1) {
    for (let i = 0; i < n; i++) {
      const g = group[i] ?? 0;
      if (!inGroup(g) || (loose[i] ?? 0) > 0) continue;
      const k = scale[g] ?? 1;
      if (k === 1) continue;
      ax[i] = (ax[i] ?? 0) * k;
      ay[i] = (ay[i] ?? 0) * k;
    }
  }
  return least;
}

// Per-group sums, reused every step (SIM-05).
const weight = new Float64Array(MAX_GROUPS);
const sumX = new Float64Array(MAX_GROUPS);
const sumY = new Float64Array(MAX_GROUPS);
const meanVX = new Float64Array(MAX_GROUPS);
const meanVY = new Float64Array(MAX_GROUPS);
const members = new Int32Array(MAX_GROUPS);
const scale = new Float64Array(MAX_GROUPS);
