import { EventType } from '../events';
import { GroupKind, MAX_GROUPS, type SimState } from '../state';
import type { SimSystem } from '../system';
import { beaconsContract } from './contract';
import { beaconId, BeaconSites, cellOf, cellPx, fillOf } from './sites';

/** Light within this of the cost counts as full, so float sums always finish a beacon. */
const FULL_EPS = 1e-6;

/**
 * Beacons (PH4.3, WLD-10, DEC-0118). Each step, in order:
 *
 * 1. Light Light gave last step (`BeaconFed`) goes into its beacon; one that reaches
 *    `beacons.cost` is lit for good (`BeaconLit`) and its light forgotten (lit says it all).
 * 2. The first group's leader slower than `beacons.stopSpeed` and
 *    within `beacons.reach` of an unlit beacon (the nearest in its cell or the eight round it)
 *    asks Light for `beacons.rate` × the step, never more than the beacon still needs
 *    (`BeaconFeed`); Light gives what that group's sparks can spare above their keep (DEC-0132). The group you fly or flew last is looked at first, then the others by slot
 *    (DEC-0131: no spark is you); one beacon is fed at a time. Passing by takes nothing (UI-017
 *    Stop).
 *
 * How it scales (DEC-0079): nine cells round each stopped leader a step (at most `MAX_GROUPS`),
 * each a cached place; the light kept grows only with the beacons you have fed.
 */
export function createBeacons(): SimSystem {
  const sites = new BeaconSites();
  return {
    contract: beaconsContract,
    step(state: SimState, ctx) {
      const { beacons, field } = ctx.tuning;
      const cost = Math.max(0, beacons.cost);
      const { events } = ctx;
      while (events.next()) {
        if (events.type !== EventType.BeaconFed || !(events.value > 0)) continue;
        const id = events.rockId;
        if (state.beaconsLit.has(id)) continue;
        const cx = Math.floor(id / 65536) - 32768;
        const cy = (id & 0xffff) - 32768;
        const fill = fillOf(sites, state, beacons, field, cx, cy) + events.value;
        if (fill >= cost - FULL_EPS) {
          state.beaconsLit.add(id);
          state.beaconFill.delete(id);
          ctx.emit(EventType.BeaconLit, events.sparkId, id, cost);
        } else {
          state.beaconFill.set(id, fill);
        }
      }

      const stop = Math.max(0, beacons.stopSpeed);
      const size = cellPx(beacons, field);
      const reach = Math.max(0, beacons.reach);
      const { groups } = state;
      let you = -1;
      let bestX = 0;
      let bestY = 0;
      let found = false;
      for (let k = -1; k < MAX_GROUPS && !found; k++) {
        // The group you fly or flew last first, then the others (DEC-0131).
        const g = k < 0 ? state.led : k;
        if (k >= 0 && g === state.led) continue;
        if (!(g >= 0 && g < MAX_GROUPS) || groups.kind[g] === GroupKind.free) continue;
        you = groups.leader[g] ?? -1;
        if (you < 0 || you >= state.sparkCount) continue;
        const vx = state.velX[you] ?? 0;
        const vy = state.velY[you] ?? 0;
        if (vx * vx + vy * vy >= stop * stop) continue;
        const x = state.posX[you] ?? 0;
        const y = state.posY[you] ?? 0;
        const ccx = cellOf(x, size);
        const ccy = cellOf(y, size);
        let best = reach * reach;
        for (let cy = ccy - 1; cy <= ccy + 1; cy++) {
          for (let cx = ccx - 1; cx <= ccx + 1; cx++) {
            const s = sites.site(state.seed, beacons, field, cx, cy);
            if (!s.real || state.beaconsLit.has(s.id)) continue;
            const dx = s.x - x;
            const dy = s.y - y;
            const d = dx * dx + dy * dy;
            if (d >= best) continue;
            best = d;
            bestX = cx;
            bestY = cy;
            found = true;
          }
        }
      }
      if (!found) return;
      const id = beaconId(bestX, bestY);
      const need = cost - fillOf(sites, state, beacons, field, bestX, bestY);
      if (need <= FULL_EPS) {
        // Already full: the cost was lowered on the tuning panel.
        state.beaconsLit.add(id);
        state.beaconFill.delete(id);
        ctx.emit(EventType.BeaconLit, you, id, cost);
        return;
      }
      const ask = Math.min(Math.max(0, beacons.rate) * ctx.dt, need);
      ctx.emit(EventType.BeaconFeed, you, id, ask);
    },
  };
}

export const beaconsSystem: SimSystem = createBeacons();
