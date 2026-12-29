import type { Tuning } from '../../config/tuning';
import { GroupKind, inGroup, MAX_GROUPS, type SimState } from '../state';
import type { SimSystem } from '../system';
import { sightContract } from './contract';

/**
 * World px from the edge of sight to fully in or fully out, in the stored map: the edge drawn
 * from it is this soft before the cloud noise (UI-017). Technical: the map's values depend on it.
 */
export const SIGHT_RAMP = 512;

/**
 * How far a group sees (WLD-16): `sight.reach` round its middle, plus `sight.spread` × its sparks'
 * rms spread, so a group still gathering after a split sees round all of them. Shared with the
 * renderer, so what is bright now is what gets remembered.
 */
export function sightRadius(sight: Tuning['sight'], spread: number): number {
  return Math.max(0, sight.reach) + Math.max(0, sight.spread) * Math.max(0, spread);
}

/** How far round your planet is lit (WLD-15): its surface plus `sight.homeLight`. */
export function homeRadius(sight: Tuning['sight'], field: Tuning['field']): number {
  return Math.max(0, field.startPlanetRadius) + Math.max(0, sight.homeLight);
}

/**
 * Sight (PH4.3, WLD-15 to WLD-17, DEC-0118). Every `sight.markEvery` seconds: one pass over the
 * sparks for each group's middle and spread, then each group marks the map round its middle
 * (`ExploredMap.mark`). Your planet is marked once, when the map is empty: you have been home.
 *
 * How it scales (DEC-0079, WLD-17): a pass over the sparks every tenth of a second, and a mark
 * per group that touches only the few hundred cells round it; never the area explored, which only
 * the map's size grows with.
 */
export function createSight(): SimSystem {
  const sumX = new Float64Array(MAX_GROUPS);
  const sumY = new Float64Array(MAX_GROUPS);
  const sumR = new Float64Array(MAX_GROUPS);
  const count = new Int32Array(MAX_GROUPS);
  return {
    contract: sightContract,
    step(state: SimState, ctx) {
      const { sight, field } = ctx.tuning;
      const map = state.explored;
      if (map.chunkCount === 0) {
        map.mark(field.startPlanetX, field.startPlanetY, homeRadius(sight, field), SIGHT_RAMP);
      }
      const every = Math.max(1, Math.round(sight.markEvery / ctx.dt));
      if (state.tick % every !== 0) return;
      sumX.fill(0);
      sumY.fill(0);
      sumR.fill(0);
      count.fill(0);
      const { posX, posY, group } = state;
      const n = state.sparkCount;
      for (let i = 0; i < n; i++) {
        const g = group[i] ?? 0;
        if (!inGroup(g)) continue;
        sumX[g] = (sumX[g] ?? 0) + (posX[i] ?? 0);
        sumY[g] = (sumY[g] ?? 0) + (posY[i] ?? 0);
        count[g] = (count[g] ?? 0) + 1;
      }
      for (let g = 0; g < MAX_GROUPS; g++) {
        const m = count[g] ?? 0;
        if (m === 0) continue;
        sumX[g] = (sumX[g] ?? 0) / m;
        sumY[g] = (sumY[g] ?? 0) / m;
      }
      for (let i = 0; i < n; i++) {
        const g = group[i] ?? 0;
        if (!inGroup(g)) continue;
        const dx = (posX[i] ?? 0) - (sumX[g] ?? 0);
        const dy = (posY[i] ?? 0) - (sumY[g] ?? 0);
        sumR[g] = (sumR[g] ?? 0) + dx * dx + dy * dy;
      }
      const kind = state.groups.kind;
      for (let g = 0; g < MAX_GROUPS; g++) {
        const m = count[g] ?? 0;
        if (m === 0 || kind[g] === GroupKind.free) continue;
        const spread = Math.sqrt((sumR[g] ?? 0) / m);
        map.mark(sumX[g] ?? 0, sumY[g] ?? 0, sightRadius(sight, spread), SIGHT_RAMP);
      }
    },
  };
}

export const sightSystem: SimSystem = createSight();
