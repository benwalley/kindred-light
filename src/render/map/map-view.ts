import type { Tuning } from '../../config/tuning';
import type { ZoomRange } from '../camera';

/**
 * The map (PH4.6, CTL-17, mockup UI-020 rev 2, DEC-0125): the world seen from far away. These
 * are its pure pieces, shared by the scene, the marks and play: how far into the map a zoom is,
 * the zoom range with the map on, and the waiting sparks gathered into marks.
 */

const smooth = (t: number): number => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};

/**
 * How far into the map `zoom` is: 0 in play (at `map.from` or closer), 1 all map (at `map.full`
 * or farther out), eased between on the zoom's log so a steady pinch feels even. 0 with the map
 * off.
 */
export function mapness(zoom: number, map: Tuning['map']): number {
  if (!(map.on > 0)) return 0;
  const from = Math.max(1e-6, map.from);
  const full = Math.min(from * 0.999, Math.max(1e-6, map.full));
  return smooth(Math.log(from / Math.max(1e-6, zoom)) / Math.log(from / full));
}

/** The zoom range: out to `map.zoomMin` with the map on, else `camera.zoomMin` (CTL-17). */
export function zoomRange(tuning: Pick<Tuning, 'camera' | 'map'>): ZoomRange {
  const { camera, map } = tuning;
  return {
    zoomMin: map.on > 0 ? Math.min(camera.zoomMin, map.zoomMin) : camera.zoomMin,
    zoomMax: camera.zoomMax,
  };
}

/** Waiting sparks gathered into marks: where each mark is (world px) and how many it holds. */
export interface LonerMarks {
  count: number;
  x: Float64Array;
  y: Float64Array;
  n: Uint32Array;
  /** Scratch: each mark's first spark, which others gather round. */
  readonly firstX: Float64Array;
  readonly firstY: Float64Array;
}

export function createLonerMarks(capacity = 16): LonerMarks {
  return {
    count: 0,
    x: new Float64Array(capacity),
    y: new Float64Array(capacity),
    n: new Uint32Array(capacity),
    firstX: new Float64Array(capacity),
    firstY: new Float64Array(capacity),
  };
}

/**
 * Gathers the sparks waiting on their own (`group[i] === lone`, FLK-14) into marks: a spark within
 * `reach` world px of a mark's first spark joins it, its middle the average of its sparks. At most
 * `out`'s capacity marks; sparks past that join the nearest. Costs the sparks times the marks,
 * and the marks are few (INF-07).
 */
export function gatherLoners(
  count: number,
  group: Uint8Array,
  lone: number,
  posX: ArrayLike<number>,
  posY: ArrayLike<number>,
  reach: number,
  out: LonerMarks,
): LonerMarks {
  const cap = out.x.length;
  const { firstX, firstY } = out;
  out.count = 0;
  const r2 = reach * reach;
  for (let i = 0; i < count; i++) {
    if (group[i] !== lone) continue;
    const x = posX[i] ?? 0;
    const y = posY[i] ?? 0;
    let best = -1;
    let bestD = Infinity;
    for (let k = 0; k < out.count; k++) {
      const dx = x - (firstX[k] ?? 0);
      const dy = y - (firstY[k] ?? 0);
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = k;
      }
    }
    if (best < 0 || (bestD > r2 && out.count < cap)) {
      best = out.count++;
      firstX[best] = x;
      firstY[best] = y;
      out.x[best] = 0;
      out.y[best] = 0;
      out.n[best] = 0;
    }
    out.x[best] = (out.x[best] ?? 0) + x;
    out.y[best] = (out.y[best] ?? 0) + y;
    out.n[best] = (out.n[best] ?? 0) + 1;
  }
  for (let k = 0; k < out.count; k++) {
    const n = Math.max(1, out.n[k] ?? 1);
    out.x[k] = (out.x[k] ?? 0) / n;
    out.y[k] = (out.y[k] ?? 0) / n;
  }
  return out;
}
