import type { SpatialGrid } from '../spatial-grid';

/**
 * The `k` nearest sparks to spark `i` (FLK-30, simulation.md#finding-k-nearest-neighbors):
 * searches its cell, then rings of cells outwards, until it holds `k` and the next ring can't
 * hold anything closer, or `maxRings` rings are searched. Writes their indices nearest first
 * into `index` and their squared distances into `dist2`, both at least `k` long, and returns
 * how many it found. `skip` (the leader) is never a neighbour. Allocates nothing (SIM-05).
 */
export function nearest(
  grid: SpatialGrid,
  posX: Float32Array,
  posY: Float32Array,
  i: number,
  k: number,
  maxRings: number,
  skip: number,
  index: Int32Array,
  dist2: Float32Array,
): number {
  const { cellX, cellY, order, start, cellSize } = grid;
  const x = posX[i] ?? 0;
  const y = posY[i] ?? 0;
  const cx = cellX[i] ?? 0;
  const cy = cellY[i] ?? 0;
  let found = 0;
  for (let ring = 0; ring <= maxRings; ring++) {
    for (let gy = cy - ring; gy <= cy + ring; gy++) {
      const edgeRow = gy === cy - ring || gy === cy + ring;
      // Inside rows only need the ring's two end cells.
      const stepX = edgeRow || ring === 0 ? 1 : 2 * ring;
      for (let gx = cx - ring; gx <= cx + ring; gx += stepX) {
        const s = grid.slot(gx, gy);
        for (let m = start[s] ?? 0, end = start[s + 1] ?? 0; m < end; m++) {
          const j = order[m] ?? 0;
          if (j === i || j === skip || cellX[j] !== gx || cellY[j] !== gy) continue;
          const dx = (posX[j] ?? 0) - x;
          const dy = (posY[j] ?? 0) - y;
          const d2 = dx * dx + dy * dy;
          if (found === k && d2 >= (dist2[k - 1] ?? 0)) continue;
          // Insert in order, dropping the farthest when full.
          let p = found < k ? found++ : k - 1;
          while (p > 0 && (dist2[p - 1] ?? 0) > d2) {
            dist2[p] = dist2[p - 1] ?? 0;
            index[p] = index[p - 1] ?? 0;
            p--;
          }
          dist2[p] = d2;
          index[p] = j;
        }
      }
    }
    // Anything in the next ring is at least `ring` whole cells away.
    const reach = ring * cellSize;
    if (found === k && (dist2[k - 1] ?? 0) <= reach * reach) break;
  }
  return found;
}
