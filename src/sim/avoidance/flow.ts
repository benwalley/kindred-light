import type { AvoidanceModel } from './model';
import { flowRound } from '../rocks';
import { len } from '../vec';

const bent = { x: 0, y: 0 };

/**
 * The `flow` model (FLK-82, DEC-0071, `avoid.model` 1), as approved in mockup UI-008: sparks
 * go round planets like water round a rock. Near a planet a spark's velocity is bent along it,
 * keeping its speed (`flowRound`, rocks.ts), and the spark turns towards that at
 * `avoid.flowResponse` per second, no harder than `avoid.agility`; the closer the planet and
 * the more squarely it heads in, the more of its agility the turn takes (all of it heading in
 * at the clearance), so its steering can't press it in. It never brakes, so nothing piles up
 * against a planet. It bends from `avoid.flowBand` plus `avoid.flowTime` of its speed
 * beyond the clearance, so a spark rushing at top speed still cannot turn in time (FLK-83). A
 * spark slower than `avoid.minSpeed` is milling and doesn't bend.
 */
export const flowModel: AvoidanceModel = {
  id: 'flow',
  steer(x, y, vx, vy, rocks, avoid, out) {
    out.x = 0;
    out.y = 0;
    const speed = len(vx, vy);
    if (!(speed >= avoid.minSpeed) || speed === 0) return out;
    const near = flowRound(x, y, vx, vy, rocks, avoid, bent);
    if (near === 0) return out;
    let ax = (bent.x - vx) * avoid.flowResponse;
    let ay = (bent.y - vy) * avoid.flowResponse;
    const a = len(ax, ay);
    if (a === 0) return out;
    // Heading into a close planet it takes more of the agility, all of it at the clearance, so
    // steering or a planet's pull can never press it in (FLK-83); it only turns, never brakes.
    const most = Math.max(Math.min(a, avoid.agility), avoid.agility * near * near);
    ax *= most / a;
    ay *= most / a;
    out.x = ax;
    out.y = ay;
    return out;
  },
};
