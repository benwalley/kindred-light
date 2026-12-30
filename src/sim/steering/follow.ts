import {
  clearOfRocks,
  flowRound,
  flowsRound,
  NO_ROCKS,
  routeAround,
  spreadOffRocks,
} from '../rocks';
import type { SteeringModel } from './model';
import { len } from '../vec';

/** A place moved clear of a planet, and the way to it round one (reused: steps never overlap). */
const clear = { x: 0, y: 0 };
const way = { x: 0, y: 0 };
const bent = { x: 0, y: 0 };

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
 *   round planets instead of pressing into them (PH1.10, DEC-0044). Flowing (`avoid.model` 1,
 *   DEC-0071), places within `follow.planetGap` + `avoid.spread` are spread over that band
 *   instead (`spreadOffRocks`), and the wanted velocity bends round planets (`flowRound`).
 *
 * - **The stream (PH1.11, FLK-61, FLK-62; DEC-0047):** as a spark's stream factor grows, its
 *   place slides onto the leader's trail, `stream.lead` + its rank × `stream.spacing` seconds
 *   back, `stream.width` (+ `stream.widthLoose` while forming) × its `lateral` number to one
 *   side, as in UI-003 rev 2. So the stream follows the path its front took and its tail cuts
 *   the corner of a tight turn.
 */
export const followModel: SteeringModel = {
  id: 'follow',
  step(view, leader, steerX, steerY, ctx) {
    const f = ctx.tuning.follow;
    const avoid = ctx.tuning.avoid;
    const agility = avoid.agility;
    const flowing = flowsRound(avoid);
    const n = view.sparkCount;
    // Only this group's sparks, never its leader (PH1.12, DEC-0068).
    const gid = leader.group;
    const skip = leader.index;
    const group = view.group;
    const followers = Math.max(0, leader.members - 1);
    const radius = f.radius + f.radiusPerSpark * Math.sqrt(followers + 1);
    const turn = ctx.tick * ctx.dt * f.spin;
    const centreX = leader.x - leader.vx * f.behind;
    const centreY = leader.y - leader.vy * f.behind;
    const matchX = leader.vx * f.matchLeader;
    const matchY = leader.vy * f.matchLeader;
    const maxWanted = leader.maxSpeed;
    const { posX, posY, velX, velY, placeAngle, placeShare } = view;
    // Each spark checks the planets near it (DEC-0077).
    const { rocks: rocksOf, rockSlot } = view;
    const { lateral, streamFactor, trail } = view;
    const clearance = f.planetGap;
    // The stream along the leader's trail (FLK-61, FLK-62; UI-003 rev 2).
    const st = ctx.tuning.stream;
    const trailLength = trail.x.length;
    const leaderSpeed = Math.sqrt(leader.vx * leader.vx + leader.vy * leader.vy);
    const ux = leaderSpeed > 1 ? leader.vx / leaderSpeed : 1;
    const uy = leaderSpeed > 1 ? leader.vy / leaderSpeed : 0;

    for (let i = 0; i < n; i++) {
      if (i === skip || group[i] !== gid) continue;
      const rocks = rocksOf[rockSlot[i] ?? 0] ?? NO_ROCKS;
      const angle = (placeAngle[i] ?? 0) + turn;
      const reach = (placeShare[i] ?? 0) * radius;
      let placeX = centreX + Math.cos(angle) * reach;
      let placeY = centreY + Math.sin(angle) * reach;
      // Only your group streams along your trail.
      const s = gid === 0 ? (streamFactor[i] ?? 0) : 0;
      if (s > 0) {
        // Each spark sits further back along the trail by its rank, a little to one side.
        // A rank of its own whoever leads (DEC-0131), as when spark 0 led.
        const rank = i > 0 ? i - 1 : 0;
        const back = Math.min(trailLength - 2, Math.round((st.lead + rank * st.spacing) / ctx.dt));
        const k = (trail.head - back + trailLength) % trailLength;
        const side = (lateral[i] ?? 0) * (st.width + st.widthLoose * (1 - s));
        const streamX = (trail.x[k] ?? 0) - uy * side;
        const streamY = (trail.y[k] ?? 0) + ux * side;
        placeX += (streamX - placeX) * s;
        placeY += (streamY - placeY) * s;
      }
      if (rocks.count > 0) {
        if (flowing) spreadOffRocks(placeX, placeY, rocks, clearance, avoid.spread, clear);
        else clearOfRocks(placeX, placeY, rocks, clearance, clear);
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
      // Flowing, where it wants to go bends round planets as its avoidance does (DEC-0071).
      if (flowing && rocks.count > 0 && flowRound(x, y, wantX, wantY, rocks, avoid, bent) > 0) {
        wantX = bent.x;
        wantY = bent.y;
      }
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
