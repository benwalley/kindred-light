import { hashName, RngStream } from '../rng';
import { ledLeader, outOfPlay } from '../state';
import type { FlockingModel } from './model';
import { nearest } from './neighbours';

const NOISE = hashName('murmur');
const TAU = Math.PI * 2;
/** The wobble's up-down part against its sideways part (UI-001 rev 4: 14 against 18). */
const WOBBLE_Y = 14 / 18;
/** The wobble's paces, rad/s (UI-001 rev 4): the shape of the rule, not a feel number. */
const WOBBLE_RATE_X = 1.7;
const WOBBLE_RATE_Y = 1.1;
/** How the heading's inertia grows from `murmur.turnInertia` (UI-001 rev 4's scale). */
const CHI_BASE = 0.15;
const CHI_PER = 1.4;
/** Seeded noise strength from `murmur.noise` (UI-001 rev 4's scale). */
const NOISE_BASE = 0.6;
const NOISE_PER = 2.4;
/** In a stream: separation narrows by this share; the own motion, wobble and heading noise fade by these. */
const STREAM_SEPARATION = 0.6;
const STREAM_SELF = 0.85;
const STREAM_NOISE = 0.95;
const STREAM_GROUP = 0.7;
/** While flowing the own motion falls by this share, the alignment doubles, swarming adds noise. */
const FLOW_SELF = 0.7;
const SWARM_NOISE = 1.5;
/** How fast a streaming spark's heading turns to its travel, per s at full stream. */
const STREAM_ALIGN = 10;
/** Room for the nearest-neighbour search (`murmur.k` is at most 12). */
const MAX_K = 12;

/**
 * The `blend` model (FLK-30 to FLK-34, FLK-61; DEC-0047), ported from the approved mockup
 * UI-001 rev 4 (`prototypes/flocking-mockup.html`, `stepBlend`) to a flock that follows its
 * leader (the stream's shape is the `follow` model's, along the leader's trail).
 *
 * The murmuration: each spark has a heading and a turn rate. Its nearest `murmur.k`
 * neighbours turn it towards their heading (`murmur.alignment`), slowed by its inertia and
 * `murmur.waveDamping`, so a turn spreads through the flock as a wave (FLK-31); seeded noise
 * keeps it alive (FLK-33). It wants to fly its heading at `murmur.selfSpeed`, towards its
 * neighbours' centre, away from those too close, a little towards the followers' centre,
 * with a gentle wobble; milling, it swirls round the centre (FLK-34). Its velocity against
 * the followers' mean turns towards that at `murmur.response`.
 *
 * All of that fades by the spark's stream factor (FLK-61): in a stream it only keeps apart
 * (closer, `stream.separation`), matches its neighbours' velocity (`stream.matchVelocity`)
 * and heads the way it travels. Its push is held to `murmur.maxAccel`, half a spark's agility,
 * so avoidance always has the upper hand (FLK-83). It also counts neighbours within `murmur.densityRadius` for
 * the glow (FLK-64). Noise comes from the `murmur` stream, reset each tick (SIM-06).
 */
export function createBlendModel(): FlockingModel {
  const index = new Int32Array(MAX_K);
  const dist2 = new Float32Array(MAX_K);
  const rng = new RngStream();
  // Each heading's cos and sin, once a step: every spark reads its neighbours' headings from
  // before this step, whatever order they're stepped in (and 2 trig calls a spark, not 2k).
  let cosH = new Float32Array(0);
  let sinH = new Float32Array(0);
  return {
    id: 'blend',
    step(view, ax, ay, ctx) {
      const mu = ctx.tuning.murmur;
      const st = ctx.tuning.stream;
      const dt = ctx.dt;
      const n = view.sparkCount;
      // The leader of the group you fly (DEC-0131); every leader is zeroed by the guarantees.
      const li = ledLeader(view);
      const { posX, posY, velX, velY, placeAngle, grid, heading, turnRate, density } = view;
      const groupOf = view.group;
      const { streamFactor, smoothVelX, smoothVelY, shape } = view;
      const k = Math.max(1, Math.min(MAX_K, Math.round(mu.k)));
      const rings = Math.max(1, Math.round(mu.searchRings));
      const chi = CHI_BASE + mu.turnInertia * CHI_PER;
      const align = mu.alignment * (1 + shape.flow);
      const noise = (NOISE_BASE + NOISE_PER * mu.noise) * (1 + SWARM_NOISE * shape.swarm);
      const noiseStep = noise * Math.sqrt(dt);
      const dense2 = mu.densityRadius * mu.densityRadius;
      const t = ctx.tick * dt;
      rng.reset(view.seed, NOISE, ctx.tick, 0);

      // The followers' centre and mean velocity.
      let cx = 0;
      let cy = 0;
      let mvx = 0;
      let mvy = 0;
      let members = 0;
      for (let i = 0; i < n; i++) {
        // Sparks that went out are not part of the flock (DEC-0089).
        if (i === li || outOfPlay(groupOf[i] ?? 0)) continue;
        cx += posX[i] ?? 0;
        cy += posY[i] ?? 0;
        mvx += velX[i] ?? 0;
        mvy += velY[i] ?? 0;
        members++;
      }
      if (members === 0) return;
      cx /= members;
      cy /= members;
      mvx /= members;
      mvy /= members;
      if (cosH.length < n) {
        cosH = new Float32Array(heading.length);
        sinH = new Float32Array(heading.length);
      }
      for (let i = 0; i < n; i++) {
        const h = heading[i] ?? 0;
        cosH[i] = Math.cos(h);
        sinH[i] = Math.sin(h);
      }

      for (let i = 0; i < n; i++) {
        if (i === li || outOfPlay(groupOf[i] ?? 0)) continue;
        const s = streamFactor[i] ?? 0;
        const x = posX[i] ?? 0;
        const y = posY[i] ?? 0;
        const vx = velX[i] ?? 0;
        const vy = velY[i] ?? 0;
        const sepR = mu.separationRadius * (1 - STREAM_SEPARATION * s);
        const found = nearest(grid, posX, posY, i, k, rings, li, index, dist2);
        let hx = 0;
        let hy = 0;
        let qx = 0;
        let qy = 0;
        let ex = 0;
        let ey = 0;
        let nvx = 0;
        let nvy = 0;
        let packed = 0;
        for (let a = 0; a < found; a++) {
          const j = index[a] ?? 0;
          const d2 = dist2[a] ?? 0;
          hx += cosH[j] ?? 0;
          hy += sinH[j] ?? 0;
          const jx = posX[j] ?? 0;
          const jy = posY[j] ?? 0;
          qx += jx;
          qy += jy;
          nvx += velX[j] ?? 0;
          nvy += velY[j] ?? 0;
          if (d2 < dense2) packed++;
          const d = Math.sqrt(d2);
          if (d < sepR && d > 0) {
            const w = (1 - d / sepR) / d;
            ex += (x - jx) * w;
            ey += (y - jy) * w;
          }
        }
        density[i] = packed;

        // Heading and turn rate (FLK-31, FLK-33).
        let om = turnRate[i] ?? 0;
        let th = heading[i] ?? 0;
        if (found > 0) {
          qx = qx / found - x;
          qy = qy / found - y;
          nvx /= found;
          nvy /= found;
          const diff = wrap(Math.atan2(hy, hx) - th);
          om += (dt * (align * diff - mu.waveDamping * om)) / chi;
        } else {
          nvx = vx;
          nvy = vy;
        }
        om += noiseStep * (1 - STREAM_NOISE * s) * gauss(rng);
        th = wrap(th + om * dt);
        if (s > 0) {
          const travel = Math.atan2(smoothVelY[i] ?? 0, smoothVelX[i] ?? 0);
          th = wrap(th + wrap(travel - th) * Math.min(1, s * dt * STREAM_ALIGN));
        }
        turnRate[i] = om;
        heading[i] = th;

        // The murmuration's wanted velocity against the followers' mean (FLK-30, FLK-34).
        const self = mu.selfSpeed * (1 - FLOW_SELF * shape.flow) * (1 - STREAM_SELF * s);
        const group = mu.groupPull * (1 - STREAM_GROUP * s);
        let dx = Math.cos(th) * self + qx * mu.cohesion + ex * mu.separation + (cx - x) * group;
        let dy = Math.sin(th) * self + qy * mu.cohesion + ey * mu.separation + (cy - y) * group;
        if (shape.mill > 0) {
          const rx = x - cx;
          const ry = y - cy;
          const rl = Math.sqrt(rx * rx + ry * ry) || 1;
          const swirl = mu.selfSpeed * mu.millSwirl * shape.mill;
          dx += (-ry / rl) * swirl - rx * mu.millInward * shape.mill;
          dy += (rx / rl) * swirl - ry * mu.millInward * shape.mill;
        }
        const phase = placeAngle[i] ?? 0;
        dx += Math.sin(t * WOBBLE_RATE_X + phase) * mu.wobble * (1 - s);
        dy += Math.cos(t * WOBBLE_RATE_Y + phase * 1.7) * mu.wobble * WOBBLE_Y * (1 - s);
        const murmur = mu.response * (1 - s);
        let fx = (dx - (vx - mvx)) * murmur;
        let fy = (dy - (vy - mvy)) * murmur;

        // The stream's part (FLK-61): keep apart, match the neighbours.
        if (s > 0) {
          fx += (ex * st.separation + (nvx - vx) * st.matchVelocity) * s;
          fy += (ey * st.separation + (nvy - vy) * st.matchVelocity) * s;
        }
        // Never harder than murmur.maxAccel, so avoidance, with all the agility, wins (FLK-83).
        const f = Math.sqrt(fx * fx + fy * fy);
        if (f > mu.maxAccel) {
          fx *= mu.maxAccel / f;
          fy *= mu.maxAccel / f;
        }
        ax[i] = (ax[i] ?? 0) + fx;
        ay[i] = (ay[i] ?? 0) + fy;
      }
    },
  };
}

export const blendModel: FlockingModel = createBlendModel();

/** An angle wrapped to -π..π. */
export function wrap(a: number): number {
  if (a > Math.PI || a < -Math.PI) a -= TAU * Math.round(a / TAU);
  return a;
}

/** Roughly normal noise, mean 0 and spread 1, from four uniform draws (no logs: SIM-03). */
function gauss(rng: RngStream): number {
  return (rng.next() + rng.next() + rng.next() + rng.next() - 2) * Math.sqrt(3);
}
