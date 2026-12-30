import { outOfPlay } from '../state';

/**
 * How light moves between sparks with no pool (DEC-0132): gathered light spreads over every
 * spark, the emptiest first (LGT-13), and a group feeds a beacon out of its sparks' own light,
 * each keeping a share of its limit (LGT-15). Pure functions over the spark arrays, so they are
 * tested on their own (`dec-0132-light-in-sparks`).
 */

/**
 * Spreads `amount` light over every spark in play, the emptiest first, up to `limit`: the lowest
 * are raised to the next lowest, and so on, like water filling a basin (LGT-13). Returns the
 * light used; what no spark can hold is not used. `scratch` must be at least as long as
 * `light`: it is sorted in place, so nothing is allocated (SIM-05).
 *
 * How it scales (DEC-0079): the spark arrays' length times its logarithm, only when called (a
 * step in which a mote was gathered); never the world's size.
 */
export function spreadLight(
  light: Float32Array,
  group: Uint8Array,
  count: number,
  amount: number,
  limit: number,
  scratch: Float32Array,
): number {
  if (!(amount > 0) || !(limit > 0)) return 0;
  let n = 0;
  for (let i = 0; i < count; i++) {
    if (outOfPlay(group[i] ?? 0)) continue;
    const v = light[i] ?? 0;
    if (v < limit) scratch[n++] = v;
  }
  if (n === 0) return 0;
  // The rest sorts to the end, so the whole array can be sorted without a view (SIM-05).
  scratch.fill(Infinity, n);
  scratch.sort();
  // The level the light raises the lowest to: the k lowest raised to the next one cost
  // k × next − their sum; the first k for which that is enough holds the level.
  let level = limit;
  let sum = 0;
  for (let k = 0; k < n; k++) {
    sum += scratch[k] ?? 0;
    const next = k + 1 < n ? Math.min(scratch[k + 1] ?? limit, limit) : limit;
    if ((k + 1) * next - sum >= amount) {
      level = Math.min(limit, (amount + sum) / (k + 1));
      break;
    }
  }
  let used = 0;
  for (let i = 0; i < count; i++) {
    if (outOfPlay(group[i] ?? 0)) continue;
    const v = light[i] ?? 0;
    if (v >= level) continue;
    used += level - v;
    light[i] = level;
  }
  return Math.min(used, amount);
}

/**
 * Takes up to `ask` light from the sparks of group `g` for a beacon (LGT-15): each gives its
 * share of what it holds above `keep`, so the fullest give most, and none ever goes below
 * `keep`. Returns the light taken: 0 when the group has nothing above `keep`.
 *
 * How it scales (DEC-0079): one pass over the sparks, only in a step that feeds a beacon.
 */
export function giveLight(
  light: Float32Array,
  group: Uint8Array,
  count: number,
  g: number,
  ask: number,
  keep: number,
): number {
  if (!(ask > 0)) return 0;
  let spare = 0;
  for (let i = 0; i < count; i++) {
    if (group[i] !== g) continue;
    const above = (light[i] ?? 0) - keep;
    if (above > 0) spare += above;
  }
  if (!(spare > 0)) return 0;
  const take = Math.min(ask, spare);
  const share = take / spare;
  for (let i = 0; i < count; i++) {
    if (group[i] !== g) continue;
    const now = light[i] ?? 0;
    const above = now - keep;
    if (above > 0) light[i] = Math.max(keep, now - above * share);
  }
  return take;
}
