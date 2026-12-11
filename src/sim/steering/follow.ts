import { clearOfRocks, routeAround } from '../rocks';
import type { SteeringModel } from './model';
import { len } from '../vec';

/** A place moved clear of a planet, and the way to it round one (reused: steps never overlap). */
const clear = { x: 0, y: 0 };
const way = { x: 0, y: 0 };

/**
 * The `follow` model (FLK-80), ported from the approved mockup UI-003 rev 2: each spark steers
 * to its own place in a slowly turning swarm just behind the leader, plus most of the leader's
 * velocity, and changes velocity no faster than its agility (`avoid.agility`).
 *
 * - The swarm's centre trails the leader by `follow.behind` seconds of its velocity, so the
 *   flock settles around and behind you; its radius grows with the square root of its size.
 * - A spark's place turns round the centre at `follow.spin`; how far out it sits is its own
 *   `placeShare` (set when it was made).
 * - Wanted velocity: `follow.gain` per px to its place, plus `follow.matchLeader` of the
 *   leader's velocity, no faster than the Steering system's limit (`leader.maxSpeed`: the
 *   leader's top speed × `follow.speedOverTop` + `follow.speedExtra` in Lead, the safe speed ×
 *   `send.followMargin` in Send). It turns towards that at `follow.response` per second.
 *
 * - A place on or near a planet is moved `follow.planetGap` clear of its surface, and a spark
 *   with a planet between it and its place heads round it (`routeAround`), so the swarm flows
 *   round planets instead of pressing into them (PH1.10, DEC-0044).
 *
 * Fast travel turns the swarm into a stream along the leader's trail in PH1.11 (FLK-60).
 */
export const followModel: SteeringModel = {
  id: 'follow',
  step(view, leader, steerX, steerY, ctx) {
    const f = ctx.tuning.follow;
    const agility = ctx.tuning.avoid.agility;
    const n = view.sparkCount;
    const li = view.leader;
    const followers = li >= 0 && li < n ? n - 1 : n;
    const radius = f.radius + f.radiusPerSpark * Math.sqrt(followers + 1);
    const turn = ctx.tick * ctx.dt * f.spin;
    const centreX = leader.x - leader.vx * f.behind;
    const centreY = leader.y - leader.vy * f.behind;
    const matchX = leader.vx * f.matchLeader;
    const matchY = leader.vy * f.matchLeader;
    const maxWanted = leader.maxSpeed;
    const { posX, posY, velX, velY, placeAngle, placeShare, rocks } = view;
    const clearance = f.planetGap;

    for (let i = 0; i < n; i++) {
      if (i === li) continue;
      const angle = (placeAngle[i] ?? 0) + turn;
      const reach = (placeShare[i] ?? 0) * radius;
      let placeX = centreX + Math.cos(angle) * reach;
      let placeY = centreY + Math.sin(angle) * reach;
      if (rocks.count > 0) {
        clearOfRocks(placeX, placeY, rocks, clearance, clear);
        placeX = clear.x;
        placeY = clear.y;
      }

      const x = posX[i] ?? 0;
      const y = posY[i] ?? 0;
      if (rocks.count > 0) {
        // A planet between a spark and its place: head round it, not into it.
        routeAround(x, y, placeX, placeY, rocks, clearance, way);
        placeX = way.x;
        placeY = way.y;
      }
      let wantX = (placeX - x) * f.gain + matchX;
      let wantY = (placeY - y) * f.gain + matchY;
      const wanted = len(wantX, wantY);
      if (wanted > maxWanted) {
        wantX *= maxWanted / wanted;
        wantY *= maxWanted / wanted;
      }

      let ax = (wantX - (velX[i] ?? 0)) * f.response;
      let ay = (wantY - (velY[i] ?? 0)) * f.response;
      // Agility caps the turn (FLK-82); the Steering system then cuts it to what avoidance left.
      const a = len(ax, ay);
      if (a > agility) {
        ax *= agility / a;
        ay *= agility / a;
      }
      steerX[i] = ax;
      steerY[i] = ay;
    }
  },
};
