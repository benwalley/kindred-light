import { flockRadius, pathPoint, plumeShape, type PathPoint, type PlumeShape } from '../plume';
import { PATH_LENGTH } from '../state';
import { hashName, RngStream } from '../rng';
import {
  clearOfRocks,
  flowRound,
  flowsRound,
  NO_ROCKS,
  routeAround,
  spreadOffRocks,
} from '../rocks';
import { len } from '../vec';
import type { SteeringModel } from './model';

const TAU = Math.PI * 2;
const GROUPS = hashName('orbit-group');
const SPARKS = hashName('orbit-spark');
/** At least this many orbit groups, however few sparks. */
const MIN_GROUPS = 14;
/** How groups spread down the plume: more towards the wide back (u = random^0.8, UI-004 rev 8). */
const PLACE_POWER = 0.8;
/** Group orbit sizes: 0.2 to 1 of the scale, more of them large (UI-004 rev 8). */
const SIZE_MIN = 0.2;
const SIZE_POWER = 0.7;
/** A group's arc along its orbit, rad: from ARC_MIN to ARC_MIN + ARC_SPREAD. */
const ARC_MIN = 1.6;
const ARC_SPREAD = 2.6;
/** Most groups turn the same way (UI-004 rev 6). */
const SAME_WAY = 0.85;
/** How much a spark strays from its group: place, size, tilt and node. */
const STRAY_PLACE = 0.14;
const STRAY_SIZE = 0.09;
const STRAY_TILT = 0.16;
const STRAY_NODE = 0.2;
/** Orbit planes drift round, slowly, faster for wider orbits: rad per clock second. */
const NODE_DRIFT = 0.012;
const NODE_DRIFT_WIDE = 0.03;
/** How sway grows towards the back of the plume: a gentle curve, u × (1 − c + c × u). */
const SWAY_CURVE = 0.3;
/** Orbits never shrink below this share of the scale in the 1/√r spin rule. */
const SPIN_FLOOR = 0.18;

/** Each group's orbit and motion, and each spark's place in its group, worked out once from the world seed (SIM-06). */
interface Orbits {
  seed: number;
  count: number;
  groups: number;
  /** Per group: spin (way / √size), node and its drift, slide and sway. */
  spin: Float32Array;
  node: Float32Array;
  nodeRate: Float32Array;
  slidePhase: Float32Array;
  slideRate: Float32Array;
  swayPhase: Float32Array;
  swayRate: Float32Array;
  swayShare: Float32Array;
  /** Per group, this step: slide, sway, and the cos and sin of its spin angle and node. */
  slideNow: Float32Array;
  swayNow: Float32Array;
  spinCos: Float32Array;
  spinSin: Float32Array;
  nodeCos: Float32Array;
  nodeSin: Float32Array;
  /** Per spark: its group, place down the plume, orbit size, tilt share (of `orbit.tilt`). */
  group: Uint16Array;
  place: Float32Array;
  size: Float32Array;
  tilt: Float32Array;
  /** Per spark, cached: cos and sin of its tilt (for `tiltFor`), its phase on the orbit, its node offset. */
  tiltFor: number;
  tiltCos: Float32Array;
  tiltSin: Float32Array;
  phaseCos: Float32Array;
  phaseSin: Float32Array;
  nodeOffCos: Float32Array;
  nodeOffSin: Float32Array;
}

/**
 * The `orbit` steering model (DEC-0054 to DEC-0056), ported from the approved mockup UI-004 rev
 * 8 (`prototypes/flock-study-mockup.html`).
 *
 * Followers are split into groups (`orbit.groupsPerRoot` × √followers, at least 14) that each
 * share a tilted orbit and travel round it as a loose arc; inner orbits turn faster (by
 * 1/√size). Each spark steers to its point on its orbit: `orbit.pull` per px to it plus the
 * orbit centre's velocity and its own along the orbit, turning to that at `orbit.response`
 * per second, no harder than its agility (FLK-82).
 *
 * - **At rest** every orbit circles the leader, `orbit.restSize` × the flock radius at most.
 * - **Flying**, as the plume forms (Steering eases `plume.form`), each group's centre moves a
 *   set distance back along the leader's recorded path (its place down the plume × the plume's
 *   length, after the gap: `plumeShape`), so the plume bends along the path. Its orbit shrinks
 *   to `orbit.plumeFront` at the point and grows by `orbit.plumeBack` × `orbit.flare` to the
 *   back, stretched `orbit.stretch` along the path so sparks circle forwards and back.
 * - **Groups move:** each slides slowly up towards the point and back (`orbit.slide`) and
 *   sways side to side, more towards the back (`orbit.swayFront`, `orbit.swayBack`), so only the
 *   point is regular (DEC-0055).
 * - **No spark passes you** once you fly steadily: orbit points ease to a stop before a line
 *   `plume.front` behind the leader, and a spark past it is pushed back (DEC-0054).
 * - Each spark's depth along its tilted orbit is written to `depth`, for size and brightness.
 * - Orbit points on planets move clear, and a spark with a planet in the way heads round it,
 *   as in `follow` (DEC-0044). Flowing (`avoid.model` 1, DEC-0071), points within
 *   `orbit.planetGap` + `avoid.spread` of a planet are spread over that band instead of moved
 *   onto one circle, and where the spark wants to go bends round planets as its avoidance does,
 *   so the flock flows round a planet instead of piling up on it.
 *
 * Steering calls it once for each group (PH1.12): a sent group's sparks circle their own leader
 * with the plume unformed, as yours do at rest.
 *
 * Angles that change with time are worked out once a group a step; a spark adds its own fixed
 * offsets by angle addition, so the loop over sparks has no trig (PERF-01 at 4,000 sparks).
 */
export function createOrbitModel(): SteeringModel {
  const rng = new RngStream();
  const shape: PlumeShape = { gap: 0, length: 0, front: 0 };
  const point: PathPoint = { x: 0, y: 0, tx: 1, ty: 0 };
  const clear = { x: 0, y: 0 };
  const way = { x: 0, y: 0 };
  const bent = { x: 0, y: 0 };
  let orbits: Orbits | undefined;
  // The path sampled once a step, every `orbit.pathStep` px back from the leader, with its direction.
  const sampleX = new Float32Array(PATH_LENGTH);
  const sampleY = new Float32Array(PATH_LENGTH);
  const sampleTX = new Float32Array(PATH_LENGTH);
  const sampleTY = new Float32Array(PATH_LENGTH);

  /**
   * Every spark's orbit group, whoever leads (DEC-0131: a leader is an ordinary spark and can
   * change), placed as they were when spark 0 led: spark `i` in group `(i - 1) mod groups`.
   */
  function build(seed: number, count: number, groupsPerRoot: number): Orbits {
    const followers = Math.max(0, count - 1);
    const groups = Math.max(MIN_GROUPS, Math.round(Math.sqrt(followers) * groupsPerRoot));
    const f = (k: number) => new Float32Array(k);
    const o: Orbits = {
      seed,
      count,
      groups,
      spin: f(groups),
      node: f(groups),
      nodeRate: f(groups),
      slidePhase: f(groups),
      slideRate: f(groups),
      swayPhase: f(groups),
      swayRate: f(groups),
      swayShare: f(groups),
      slideNow: f(groups),
      swayNow: f(groups),
      spinCos: f(groups),
      spinSin: f(groups),
      nodeCos: f(groups),
      nodeSin: f(groups),
      group: new Uint16Array(count),
      place: f(count),
      size: f(count),
      tilt: f(count),
      tiltFor: Number.NaN,
      tiltCos: f(count),
      tiltSin: f(count),
      phaseCos: f(count),
      phaseSin: f(count),
      nodeOffCos: f(count),
      nodeOffSin: f(count),
    };
    const place = f(groups);
    const size = f(groups);
    const tilt = f(groups);
    const phase = f(groups);
    const arc = f(groups);
    for (let k = 0; k < groups; k++) {
      rng.reset(seed, GROUPS, k);
      place[k] = rng.next() ** PLACE_POWER;
      const s = SIZE_MIN + (1 - SIZE_MIN) * rng.next() ** SIZE_POWER;
      size[k] = s;
      tilt[k] = rng.next() * 2 - 1;
      o.node[k] = rng.next() * TAU;
      o.nodeRate[k] = NODE_DRIFT + NODE_DRIFT_WIDE * s;
      phase[k] = rng.next() * TAU;
      arc[k] = ARC_MIN + ARC_SPREAD * rng.next();
      o.spin[k] = (rng.next() < SAME_WAY ? 1 : -1) / Math.sqrt(Math.max(SPIN_FLOOR, s));
      o.slidePhase[k] = rng.next() * TAU;
      o.slideRate[k] = (rng.next() < 0.5 ? -1 : 1) * (1 + 1.5 * rng.next());
      o.swayPhase[k] = rng.next() * TAU;
      o.swayRate[k] = (rng.next() < 0.5 ? -1 : 1) * (1 + 2 * rng.next());
      o.swayShare[k] = 0.3 + 0.7 * rng.next();
    }
    for (let i = 0; i < count; i++) {
      const k = (i + groups - 1) % groups;
      o.group[i] = k;
      rng.reset(seed, SPARKS, i);
      const p = (place[k] ?? 0) + (rng.next() - 0.5) * STRAY_PLACE;
      o.place[i] = Math.min(1, Math.max(0, p));
      o.size[i] = (size[k] ?? 1) * (1 + STRAY_SIZE * (rng.next() + rng.next() - 1));
      o.tilt[i] = (tilt[k] ?? 0) + (rng.next() - 0.5) * STRAY_TILT;
      const ph = (phase[k] ?? 0) + (arc[k] ?? ARC_MIN) * (rng.next() - 0.5);
      o.phaseCos[i] = Math.cos(ph);
      o.phaseSin[i] = Math.sin(ph);
      const off = (rng.next() - 0.5) * STRAY_NODE;
      o.nodeOffCos[i] = Math.cos(off);
      o.nodeOffSin[i] = Math.sin(off);
    }
    return o;
  }

  return {
    id: 'orbit',
    step(view, leader, steerX, steerY, ctx) {
      const tuning = ctx.tuning;
      const o = tuning.orbit;
      const agility = tuning.avoid.agility;
      const n = view.sparkCount;
      if (!orbits || orbits.seed !== view.seed || orbits.count !== n) {
        orbits = build(view.seed, n, o.groupsPerRoot);
      }
      const ob = orbits;
      if (ob.tiltFor !== o.tilt) {
        for (let i = 0; i < n; i++) {
          const inc = (ob.tilt[i] ?? 0) * o.tilt;
          ob.tiltCos[i] = Math.cos(inc);
          ob.tiltSin[i] = Math.sin(inc);
        }
        ob.tiltFor = o.tilt;
      }
      const { plume, path, posX, posY, velX, velY, depth, group } = view;
      // Only this group's sparks, never its leader (PH1.12, DEC-0068); each checks the planets
      // near it (DEC-0077).
      const gid = leader.group;
      const { rocks: rocksOf, rockSlot } = view;
      const skip = leader.index;
      const clock = plume.clock;
      // This step's slide, sway, spin angle and node of every group (the clock runs at `orbit.pace`).
      for (let k = 0; k < ob.groups; k++) {
        ob.slideNow[k] =
          o.slide *
          Math.sin((ob.slideRate[k] ?? 0) * o.slideRate * clock + (ob.slidePhase[k] ?? 0));
        ob.swayNow[k] =
          (ob.swayShare[k] ?? 0) *
          Math.sin((ob.swayRate[k] ?? 0) * o.swayRate * clock + (ob.swayPhase[k] ?? 0));
        const spinAngle = (ob.spin[k] ?? 0) * o.spin * clock;
        ob.spinCos[k] = Math.cos(spinAngle);
        ob.spinSin[k] = Math.sin(spinAngle);
        const nodeAngle = (ob.node[k] ?? 0) + (ob.nodeRate[k] ?? 0) * clock;
        ob.nodeCos[k] = Math.cos(nodeAngle);
        ob.nodeSin[k] = Math.sin(nodeAngle);
      }
      const followers = Math.max(0, leader.members - 1);
      const radius = flockRadius(o, followers);
      plumeShape(plume, o, radius, shape);
      // A sent group keeps its plume unformed (form 0): a round cloud round its leader.
      const form = leader.form;
      const formed = plume.form > 0 ? form / plume.form : 0;
      shape.gap *= formed;
      shape.length *= formed;
      const hx = plume.headX;
      const hy = plume.headY;
      const leaderSpeed = len(leader.vx, leader.vy);
      // The plume's centres move along the path at the leader's speed; at rest, with the leader.
      const pathSpeed = leaderSpeed * form;
      const restVX = leader.vx * (1 - form);
      const restVY = leader.vy * (1 - form);
      const spinSpeed = o.spin * o.pace;
      const restSize = (1 - form) * o.restSize;
      const flare = o.flare;
      const stretch = o.stretch * form;
      const soft = Math.max(1, o.frontSoft);
      const front = shape.front;
      const maxWanted = leader.maxSpeed;
      const clearance = o.planetGap;
      const flowing = flowsRound(tuning.avoid);
      const swayScale = form * radius * flare;
      const iR = radius > 0 ? 1 / radius : 0;
      const step = Math.max(0.5, o.pathStep);
      const samples = Math.min(PATH_LENGTH - 4, Math.ceil((shape.gap + shape.length) / step) + 2);
      for (let j = 0; j < samples; j++) {
        pathPoint(path, leader.x, leader.y, hx, hy, j * step, step, point);
        sampleX[j] = point.x;
        sampleY[j] = point.y;
        sampleTX[j] = point.tx;
        sampleTY[j] = point.ty;
      }
      const lastSample = samples - 1;

      for (let i = 0; i < n; i++) {
        if (i === skip || group[i] !== gid) continue;
        const rocks = rocksOf[rockSlot[i] ?? 0] ?? NO_ROCKS;
        const k = ob.group[i] ?? 0;
        // Its group's place down the plume, sliding up and back, reflected at the ends.
        let u = (ob.place[i] ?? 0) + (ob.slideNow[k] ?? 0);
        u = u < 0 ? -u : u > 1 ? 2 - u : u;
        let f = (shape.gap + u * shape.length) / step;
        if (f > lastSample) f = lastSample;
        const j0 = f | 0;
        const j1 = j0 < lastSample ? j0 + 1 : j0;
        const fr = f - j0;
        const px0 = sampleX[j0] ?? 0;
        const py0 = sampleY[j0] ?? 0;
        const tx = sampleTX[j0] ?? 1;
        const ty = sampleTY[j0] ?? 0;
        const pointX = px0 + ((sampleX[j1] ?? 0) - px0) * fr;
        const pointY = py0 + ((sampleY[j1] ?? 0) - py0) * fr;
        // The group sways side to side, more towards the back (DEC-0055).
        const sway =
          swayScale *
          (o.swayFront + o.swayBack * u * (1 - SWAY_CURVE + SWAY_CURVE * u)) *
          (ob.swayNow[k] ?? 0);
        const cx = pointX - ty * sway;
        const cy = pointY + tx * sway;

        // Its point on its tilted orbit, and the point's velocity along it (angle addition).
        const r =
          (ob.size[i] ?? 0) * radius * (restSize + form * (o.plumeFront + o.plumeBack * u) * flare);
        const pc = ob.phaseCos[i] ?? 1;
        const ps = ob.phaseSin[i] ?? 0;
        const sc = ob.spinCos[k] ?? 1;
        const ss = ob.spinSin[k] ?? 0;
        const ct = pc * sc - ps * ss;
        const st = ps * sc + pc * ss;
        const nc = ob.nodeCos[k] ?? 1;
        const ns = ob.nodeSin[k] ?? 0;
        const jc = ob.nodeOffCos[i] ?? 1;
        const js = ob.nodeOffSin[i] ?? 0;
        const cp = nc * jc - ns * js;
        const sp = ns * jc + nc * js;
        const ci = ob.tiltCos[i] ?? 1;
        const si = ob.tiltSin[i] ?? 0;
        const w = (ob.spin[k] ?? 0) * spinSpeed * r;
        let ox = r * (cp * ct - sp * st * ci);
        let oy = r * (sp * ct + cp * st * ci);
        let dvx = w * (-cp * st - sp * ct * ci);
        let dvy = w * (-sp * st + cp * ct * ci);
        // Flying, the orbit stretches along the path: sparks circle forwards and back.
        const a = (ox * tx + oy * ty) * stretch;
        const ad = (dvx * tx + dvy * ty) * stretch;
        ox += a * tx;
        oy += a * ty;
        dvx += ad * tx;
        dvy += ad * ty;
        const z = r * st * si * iR;
        depth[i] = z < -1 ? -1 : z > 1 ? 1 : z;

        let gx = cx + ox;
        let gy = cy + oy;
        // Never ahead of the leader once it flies steadily: ease to a stop before the line.
        const ahead = (gx - leader.x) * hx + (gy - leader.y) * hy + front + soft;
        if (ahead > 0) {
          // ahead² / (ahead + soft): eases in, then follows the line `soft` behind it.
          const back = ((ahead * ahead) / (ahead + soft)) * form;
          gx -= hx * back;
          gy -= hy * back;
        }
        if (rocks.count > 0) {
          if (flowing) spreadOffRocks(gx, gy, rocks, clearance, tuning.avoid.spread, clear);
          else clearOfRocks(gx, gy, rocks, clearance, clear);
          gx = clear.x;
          gy = clear.y;
        }
        const x = posX[i] ?? 0;
        const y = posY[i] ?? 0;
        if (rocks.count > 0) {
          routeAround(x, y, gx, gy, rocks, clearance, way);
          gx = way.x;
          gy = way.y;
        }
        let wantX = pathSpeed * tx + restVX + dvx + (gx - x) * o.pull;
        let wantY = pathSpeed * ty + restVY + dvy + (gy - y) * o.pull;
        // A spark past the line is pushed back.
        const past = (x - leader.x) * hx + (y - leader.y) * hy + front * 0.6;
        if (past > 0) {
          wantX -= hx * past * o.pushBack * form;
          wantY -= hy * past * o.pushBack * form;
        }
        // Flowing, where it wants to go bends round planets as its avoidance does (DEC-0071).
        if (
          flowing &&
          rocks.count > 0 &&
          flowRound(x, y, wantX, wantY, rocks, tuning.avoid, bent)
        ) {
          wantX = bent.x;
          wantY = bent.y;
        }
        const wanted = len(wantX, wantY);
        if (wanted > maxWanted) {
          wantX *= maxWanted / wanted;
          wantY *= maxWanted / wanted;
        }
        let ax = (wantX - (velX[i] ?? 0)) * o.response;
        let ay = (wantY - (velY[i] ?? 0)) * o.response;
        // Agility caps the turn (FLK-82); the Steering system then cuts it to what avoidance left.
        const acc = len(ax, ay);
        if (acc > agility) {
          ax *= agility / acc;
          ay *= agility / acc;
        }
        steerX[i] = ax;
        steerY[i] = ay;
      }
    },
  };
}

export const orbitModel: SteeringModel = createOrbitModel();
