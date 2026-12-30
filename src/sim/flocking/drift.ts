import { flockRadius, plumeShape, type PlumeShape } from '../plume';
import { ledLeader, outOfPlay } from '../state';
import { len } from '../vec';
import type { FlockingModel } from './model';

const TAU = Math.PI * 2;
/** Cells a side of the coarse grid round the flock (one grid a step, no neighbour search). */
const G = 48;
/** The grid never gets finer than this, px a cell. */
const MIN_CELL = 8;
/** Points a side of the turbulence grid: the waves are worked out there and blended between (they are smooth). */
const F = 17;
/** Room round the flock's extent, px. */
const MARGIN = 60;
/**
 * The turbulence's three plane waves (UI-004 rev 6 Swarm, slowed in rev 7): wavelength as a
 * share of `drift.scale`, phase speed and turning speed per clock second, and weight. The shape
 * of the turbulence, not feel numbers: `drift.turbulence`, `drift.scale` and `drift.pace` tune it.
 */
const WAVES = [
  [1, 0.3, 0.05, 1],
  [1.6 / 2.4, -0.45, -0.04, 0.75],
  [3.3 / 2.4, 0.2, 0.03, 0.6],
] as const;

/**
 * The `drift` flocking model (DEC-0054 to DEC-0056), for the `orbits` look with the `orbit`
 * steering model; ported from the approved mockup UI-004 rev 8.
 *
 * - **Turbulence (Swarm's, UI-004 rev 6):** the curl of three slow plane waves, in the leader's
 *   frame (turning with its heading), so neighbouring sparks drift together in patches without
 *   bunching into sinks (curl noise). `drift.turbulence` × the flock radius px/s, applied at
 *   `drift.response`. Flying, it falls by `drift.calm` at the plume's point, so the point stays a
 *   point.
 * - **Clumps (School's, a little):** each spark turns `drift.clump` of the way towards the mean
 *   velocity of its cell on one coarse grid round the flock, so neighbours move together and
 *   clumps form, vaguely. No neighbour search (DEC-0048).
 * - **The glow:** each spark's `density` is its cell's blurred count per px² (FLK-64); the
 *   `orbits` look brightens denser patches (DEC-0055).
 *
 * Its push is held to `drift.maxAccel`, so avoidance always wins (FLK-83). It writes `heading`
 * along each spark's velocity and no turn (the `orbits` look has no light waves). Allocates
 * nothing once its grid exists (SIM-05).
 */
export function createDriftModel(): FlockingModel {
  const count = new Float32Array(G * G);
  const sumX = new Float32Array(G * G);
  const sumY = new Float32Array(G * G);
  const tmp = new Float32Array(G * G);
  let cell = new Int32Array(0);
  const wave = new Float64Array(WAVES.length * 3);
  // The turbulence at each point of a coarse grid over the flock, in the leader's frame turned back to the world's.
  const flowX = new Float32Array(F * F);
  const flowY = new Float32Array(F * F);
  const shape: PlumeShape = { gap: 0, length: 0, front: 0 };
  return {
    id: 'drift',
    step(view, ax, ay, ctx) {
      const n = view.sparkCount;
      // The leader of the group you fly (DEC-0131); every leader is zeroed by the guarantees.
      const li = ledLeader(view);
      const { posX, posY, velX, velY, heading, turnRate, density, plume, group } = view;
      if (cell.length < n) cell = new Int32Array(posX.length);
      const d = ctx.tuning.drift;
      const o = ctx.tuning.orbit;
      const followers = li >= 0 && li < n ? n - 1 : n;
      const radius = flockRadius(o, followers);
      plumeShape(plume, o, radius, shape);
      const lx = li >= 0 && li < n ? (posX[li] ?? 0) : 0;
      const ly = li >= 0 && li < n ? (posY[li] ?? 0) : 0;

      // One coarse grid round the flock: counts and summed velocities, blurred.
      let minX = lx;
      let maxX = lx;
      let minY = ly;
      let maxY = ly;
      // Sparks that went out stay where they were (DEC-0089): they are not part of the flock.
      for (let i = 0; i < n; i++) {
        if (outOfPlay(group[i] ?? 0)) continue;
        const x = posX[i] ?? 0;
        const y = posY[i] ?? 0;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
      const size = Math.max(MIN_CELL, (Math.max(maxX - minX, maxY - minY) + MARGIN) / (G - 4));
      const x0 = (minX + maxX) / 2 - (G / 2) * size;
      const y0 = (minY + maxY) / 2 - (G / 2) * size;
      count.fill(0);
      sumX.fill(0);
      sumY.fill(0);
      const inv = 1 / size;
      for (let i = 0; i < n; i++) {
        if (outOfPlay(group[i] ?? 0)) {
          cell[i] = -1;
          continue;
        }
        let cx = ((posX[i] ?? 0) - x0) * inv;
        let cy = ((posY[i] ?? 0) - y0) * inv;
        cx = cx < 1 ? 1 : cx > G - 2 ? G - 2 : cx | 0;
        cy = cy < 1 ? 1 : cy > G - 2 ? G - 2 : cy | 0;
        const c = cy * G + cx;
        cell[i] = c;
        count[c] = (count[c] ?? 0) + 1;
        sumX[c] = (sumX[c] ?? 0) + (velX[i] ?? 0);
        sumY[c] = (sumY[c] ?? 0) + (velY[i] ?? 0);
      }
      blur(count, tmp);
      blur(sumX, tmp);
      blur(sumY, tmp);

      // The waves for this step, in the leader's frame.
      const clock = plume.clock * d.pace;
      const longest = Math.max(1, d.scale * radius);
      for (let j = 0; j < WAVES.length; j++) {
        const spec = WAVES[j];
        if (!spec) continue;
        const k = TAU / (spec[0] * longest);
        const turn = j * 2.1 + clock * spec[2];
        wave[j * 3] = Math.cos(turn) * k;
        wave[j * 3 + 1] = Math.sin(turn) * k;
        wave[j * 3 + 2] = clock * spec[1] + j * 1.7;
      }
      const unit = TAU / longest;
      const hx = plume.headX;
      const hy = plume.headY;
      const form = plume.form;
      const reach = shape.gap + shape.length + 1;
      const strength = d.turbulence * radius * d.response;
      const clump = d.clump * d.response;
      const cap = d.maxAccel;
      const area = size * size;
      // The waves at each grid point, turned back to the world's frame.
      const fSize = (size * G) / (F - 1);
      const fInv = 1 / fSize;
      for (let iy = 0; iy < F; iy++) {
        for (let ix = 0; ix < F; ix++) {
          const rx = x0 + ix * fSize - lx;
          const ry = y0 + iy * fSize - ly;
          const fx = rx * hx + ry * hy;
          const fy = -rx * hy + ry * hx;
          let u = 0;
          let v = 0;
          for (let j = 0; j < WAVES.length; j++) {
            const kx = wave[j * 3] ?? 0;
            const ky = wave[j * 3 + 1] ?? 0;
            const w = Math.cos(kx * fx + ky * fy + (wave[j * 3 + 2] ?? 0)) * (WAVES[j]?.[3] ?? 0);
            u += w * ky;
            v -= w * kx;
          }
          u /= unit;
          v /= unit;
          const q = iy * F + ix;
          flowX[q] = u * hx - v * hy;
          flowY[q] = u * hy + v * hx;
        }
      }

      for (let i = 0; i < n; i++) {
        if (outOfPlay(group[i] ?? 0)) {
          density[i] = 0;
          turnRate[i] = 0;
          continue;
        }
        const c = cell[i] ?? 0;
        density[i] = (count[c] ?? 0) / area;
        const vx = velX[i] ?? 0;
        const vy = velY[i] ?? 0;
        const speed = len(vx, vy);
        if (speed > 1) heading[i] = Math.atan2(vy, vx);
        turnRate[i] = 0;
        if (i === li) continue;
        // Turbulence, blended from the grid (in the world's frame already).
        let gx = ((posX[i] ?? 0) - x0) * fInv;
        let gy = ((posY[i] ?? 0) - y0) * fInv;
        gx = gx < 0 ? 0 : gx > F - 1.001 ? F - 1.001 : gx;
        gy = gy < 0 ? 0 : gy > F - 1.001 ? F - 1.001 : gy;
        const ix = gx | 0;
        const iy = gy | 0;
        const fx = gx - ix;
        const fy = gy - iy;
        const q = iy * F + ix;
        const w00 = (1 - fx) * (1 - fy);
        const w10 = fx * (1 - fy);
        const w01 = (1 - fx) * fy;
        const w11 = fx * fy;
        const u =
          (flowX[q] ?? 0) * w00 +
          (flowX[q + 1] ?? 0) * w10 +
          (flowX[q + F] ?? 0) * w01 +
          (flowX[q + F + 1] ?? 0) * w11;
        const v =
          (flowY[q] ?? 0) * w00 +
          (flowY[q + 1] ?? 0) * w10 +
          (flowY[q + F] ?? 0) * w01 +
          (flowY[q + F + 1] ?? 0) * w11;
        // Calmer at the plume's point, so it stays a point (DEC-0055).
        const along = ((posX[i] ?? 0) - lx) * hx + ((posY[i] ?? 0) - ly) * hy;
        const behind = Math.min(1, Math.max(0, -along / reach));
        const calm = 1 - form * d.calm * (1 - behind);
        let x = strength * calm * u;
        let y = strength * calm * v;
        // Clumps: a little towards the patch's mean velocity.
        const m = count[c] ?? 0;
        if (m > 0.5) {
          x += ((sumX[c] ?? 0) / m - vx) * clump;
          y += ((sumY[c] ?? 0) / m - vy) * clump;
        }
        const a = len(x, y);
        if (a > cap) {
          x *= cap / a;
          y *= cap / a;
        }
        ax[i] = (ax[i] ?? 0) + x;
        ay[i] = (ay[i] ?? 0) + y;
      }
    },
  };
}

/** A 1-2-1 blur across then down, in place (`tmp` is scratch). */
function blur(a: Float32Array, tmp: Float32Array): void {
  for (let y = 0; y < G; y++) {
    const r = y * G;
    tmp[r] = a[r] ?? 0;
    tmp[r + G - 1] = a[r + G - 1] ?? 0;
    for (let x = 1; x < G - 1; x++) {
      tmp[r + x] = ((a[r + x - 1] ?? 0) + 2 * (a[r + x] ?? 0) + (a[r + x + 1] ?? 0)) * 0.25;
    }
  }
  for (let x = 0; x < G; x++) {
    a[x] = tmp[x] ?? 0;
    a[(G - 1) * G + x] = tmp[(G - 1) * G + x] ?? 0;
  }
  for (let y = 1; y < G - 1; y++) {
    const r = y * G;
    for (let x = 0; x < G; x++) {
      a[r + x] = ((tmp[r + x - G] ?? 0) + 2 * (tmp[r + x] ?? 0) + (tmp[r + x + G] ?? 0)) * 0.25;
    }
  }
}

export const driftModel: FlockingModel = createDriftModel();
