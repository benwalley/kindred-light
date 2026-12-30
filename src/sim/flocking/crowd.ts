import { ledLeader, outOfPlay } from '../state';
import type { FlockingModel } from './model';

/**
 * The `crowd` model (FLK-01, simulation.md#movement-and-flocking-models), as in the approved
 * mockup UI-003 rev 2: sparks closer than `flock.separationRadius` push apart, by up to
 * `flock.separation` and falling to nothing at the radius, plus a gentle shimmer so the swarm
 * never looks frozen. No light waves of its own: a spark heads the way it moves. The
 * murmuration is `blend` (PH1.11, DEC-0047).
 *
 * Neighbours come from the spatial hash. The shimmer is a pair of slow waves per spark, its
 * phase set by the spark's place and its pace by its own `lateral` number, both seeded (FLK-52).
 */
export const crowdModel: FlockingModel = {
  id: 'crowd',
  step(view, ax, ay, ctx) {
    const fl = ctx.tuning.flock;
    const radius = fl.separationRadius;
    const r2 = radius * radius;
    const push = fl.separation;
    const { posX, posY, velX, velY, placeAngle, lateral, grid, heading, turnRate, density } = view;
    const dense2 = ctx.tuning.murmur.densityRadius * ctx.tuning.murmur.densityRadius;
    const { cellX, cellY, order, start } = grid;
    const rings = Math.max(1, Math.ceil(radius / grid.cellSize));
    const n = view.sparkCount;
    // The leader of the group you fly (DEC-0131); every leader is zeroed by the guarantees.
    const li = ledLeader(view);
    const t = ctx.tick * ctx.dt;

    for (let i = 0; i < n; i++) {
      // Sparks that went out are not part of the flock (DEC-0089).
      if (i === li || outOfPlay(view.group[i] ?? 0)) continue;
      const x = posX[i] ?? 0;
      const y = posY[i] ?? 0;
      const cx = cellX[i] ?? 0;
      const cy = cellY[i] ?? 0;
      let fx = 0;
      let fy = 0;
      let packed = 0;
      for (let gy = cy - rings; gy <= cy + rings; gy++) {
        for (let gx = cx - rings; gx <= cx + rings; gx++) {
          const s = grid.slot(gx, gy);
          for (let k = start[s] ?? 0, end = start[s + 1] ?? 0; k < end; k++) {
            const j = order[k] ?? 0;
            if (j === i || j === li || cellX[j] !== gx || cellY[j] !== gy) continue;
            const dx = x - (posX[j] ?? 0);
            const dy = y - (posY[j] ?? 0);
            const d2 = dx * dx + dy * dy;
            if (d2 < dense2) packed++;
            if (d2 >= r2 || d2 === 0) continue;
            const d = Math.sqrt(d2);
            const f = (push * (1 - d / radius)) / d;
            fx += dx * f;
            fy += dy * f;
          }
        }
      }
      // Shimmer: phases mixed from the place angle so neighbours never wobble together.
      const pace = 1 + (lateral[i] ?? 0) * fl.shimmerSpread;
      const phase = placeAngle[i] ?? 0;
      fx += Math.cos(t * fl.shimmerRateX * pace + phase * 5) * fl.shimmer;
      fy += Math.sin(t * fl.shimmerRateY * pace + phase * 7) * fl.shimmer;
      // No turning of its own: a crowd spark heads the way it moves (FLK-64 still counts).
      density[i] = packed;
      turnRate[i] = 0;
      const vx = velX[i] ?? 0;
      const vy = velY[i] ?? 0;
      if (vx !== 0 || vy !== 0) heading[i] = Math.atan2(vy, vx);
      ax[i] = (ax[i] ?? 0) + fx;
      ay[i] = (ay[i] ?? 0) + fy;
    }
  },
};
