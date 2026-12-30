import { EventType } from '../events';
import { NO_ROCKS, timeToContact } from '../rocks';
import { flying, ledLeader, type SimState } from '../state';
import type { SimSystem, StepContext } from '../system';
import { blendModel, wrap } from './blend';
import { flockingContract } from './contract';
import { crowdModel } from './crowd';
import { driftModel } from './drift';
import { keepFlockingGuarantees, surfaceFade } from './guarantees';
import type { FlockingModel } from './model';

/** Flocking models by id (MOD-03). */
export const FLOCKING_MODELS: Readonly<Record<string, FlockingModel>> = {
  [crowdModel.id]: crowdModel,
  [blendModel.id]: blendModel,
  [driftModel.id]: driftModel,
};

/**
 * `flock.model` on the tuning panel picks by number (DEC-0047, DEC-0056): 0 `crowd`, 1 `blend`,
 * 2 `drift` (the `orbits` look, with the `orbit` steering model).
 */
export const FLOCKING_CHOICES: readonly FlockingModel[] = [crowdModel, blendModel, driftModel];

/** Only a smoothed velocity faster than this, px/s, has a direction worth measuring (UI-001). */
const STILL = 5;
/** The followers mill when the sent leader is slower than this share of the safe speed. */
const MILL_SPEED = 0.2;

/**
 * Flocking (PH1.8, PH1.11) with the given model, or, with none, the one `flock.model` picks
 * each step. Each step:
 *
 * 1. **Hits (FLK-36, FLK-65):** a `Contact` from the last step faster than `impact.soft`
 *    kicks the turn of followers within `murmur.disturbReach` of it, by up to
 *    `murmur.disturbKick`, and leaves them `stream.disturbed` of their stream factor: the
 *    stream frays there and re-forms. Any touch stops the touched spark streaming.
 * 2. **The stream factor (FLK-60):** each follower's smoothed velocity follows its velocity at
 *    `stream.smoothing`, and how fast its direction turns, at `stream.turnSmoothing`. Faster
 *    than `stream.minSpeed` × the leader's top speed, turning slower than
 *    `stream.straightTurnRate` and touching nothing, its stream factor grows to full over
 *    `stream.formTime`; otherwise it falls back over `stream.breakTime`.
 * 3. **A push (FLK-32)** kicks the turn of followers within `murmur.swipeReach` of the leader
 *    towards the push, up to `murmur.swipeKick`: a wave that runs back through the flock.
 * 4. **The shape (FLK-34):** milling while the group holds in Send or has arrived, flowing
 *    while the followers go faster than the stream's speed, else swarming, blending over
 *    `murmur.stateBlendTime`.
 *    Steps 2 to 4 belong to the `blend` and `crowd` looks: with `drift` (the `orbits` look,
 *    DEC-0056) nothing streams and they are skipped.
 * 5. The model adds its accelerations; then the guarantees (guarantees.ts), each spark's
 *    flocking fading by its time to contact with a planet (FLK-22), and FLK-21's cap growing
 *    to `stream.relativeSpeedScale` × at full stream.
 */
export function createFlocking(model?: FlockingModel): SimSystem {
  let fade = new Float32Array(0);
  let touched = new Uint8Array(0);
  return {
    contract: flockingContract,
    step(state: SimState, ctx) {
      const { flockX, flockY } = state;
      const n = state.sparkCount;
      if (fade.length < n) fade = new Float32Array(flockX.length).fill(1);
      if (touched.length < n) touched = new Uint8Array(flockX.length);
      flockX.fill(0, 0, n);
      flockY.fill(0, 0, n);
      touched.fill(0, 0, n);

      const chosen =
        model ??
        FLOCKING_CHOICES[Math.round(ctx.tuning.flock.model)] ??
        FLOCKING_CHOICES[FLOCKING_CHOICES.length - 1] ??
        blendModel;
      disturb(state, ctx, touched);
      if (chosen.id === driftModel.id) {
        // The `orbits` look has no stream, waves or shapes (DEC-0056): nothing streams.
        state.streamFactor.fill(0, 0, n);
      } else {
        updateStream(state, ctx, touched);
        kickFromPush(state, ctx);
        updateShape(state, ctx);
      }
      chosen.step(state, flockX, flockY, ctx);

      const { posX, posY, velX, velY, rocks: rocksOf, rockSlot } = state;
      const fadeTime = ctx.tuning.flock.surfaceFadeTime;
      const margin = ctx.tuning.rock.contactMargin;
      for (let i = 0; i < n; i++) {
        const rocks = rocksOf[rockSlot[i] ?? 0] ?? NO_ROCKS;
        fade[i] =
          rocks.count === 0
            ? 1
            : surfaceFade(
                timeToContact(
                  posX[i] ?? 0,
                  posY[i] ?? 0,
                  velX[i] ?? 0,
                  velY[i] ?? 0,
                  rocks,
                  margin,
                ),
                fadeTime,
              );
      }
      keepFlockingGuarantees(
        state,
        flockX,
        flockY,
        fade,
        ctx.tuning.flock.maxRelativeSpeed,
        ctx.dt,
        state.streamFactor,
        ctx.tuning.stream.relativeSpeedScale,
      );
    },
  };
}

/** Step 1: hits from the last step disturb the sparks round them (FLK-36, FLK-65). */
function disturb(state: SimState, ctx: StepContext, touched: Uint8Array): void {
  const { posX, posY, turnRate, streamFactor } = state;
  const n = state.sparkCount;
  const li = ledLeader(state);
  const mu = ctx.tuning.murmur;
  const soft = ctx.tuning.impact.soft;
  const reach = mu.disturbReach;
  const events = ctx.events;
  while (events.next()) {
    if (events.type !== EventType.Contact) continue;
    const hit = events.sparkId;
    if (hit < 0 || hit >= n) continue;
    touched[hit] = 1;
    if (events.value < soft || !(reach > 0)) continue;
    const hx = posX[hit] ?? 0;
    const hy = posY[hit] ?? 0;
    for (let i = 0; i < n; i++) {
      if (i === li) continue;
      const dx = (posX[i] ?? 0) - hx;
      const dy = (posY[i] ?? 0) - hy;
      const d2 = dx * dx + dy * dy;
      if (d2 >= reach * reach) continue;
      const near = 1 - Math.sqrt(d2) / reach;
      // Neighbours kicked opposite ways, so the hit shakes the flock rather than turning it.
      turnRate[i] = (turnRate[i] ?? 0) + (i % 2 === 1 ? 1 : -1) * mu.disturbKick * near;
      streamFactor[i] = (streamFactor[i] ?? 0) * ctx.tuning.stream.disturbed;
    }
  }
}

/** Step 2: each follower's smoothed velocity, bend rate and stream factor (FLK-60). */
function updateStream(state: SimState, ctx: StepContext, touched: Uint8Array): void {
  const { velX, velY, smoothVelX, smoothVelY, bendRate, streamFactor } = state;
  const n = state.sparkCount;
  const li = ledLeader(state);
  const st = ctx.tuning.stream;
  const dt = ctx.dt;
  const follow = Math.min(1, dt * st.smoothing);
  const settle = Math.min(1, dt * st.turnSmoothing);
  const fast = st.minSpeed * ctx.tuning.lead.topSpeed;
  const grow = st.formTime > 0 ? dt / st.formTime : 1;
  const fall = st.breakTime > 0 ? dt / st.breakTime : 1;
  for (let i = 0; i < n; i++) {
    if (i === li) {
      streamFactor[i] = 0;
      continue;
    }
    const ox = smoothVelX[i] ?? 0;
    const oy = smoothVelY[i] ?? 0;
    const sx = ox + ((velX[i] ?? 0) - ox) * follow;
    const sy = oy + ((velY[i] ?? 0) - oy) * follow;
    smoothVelX[i] = sx;
    smoothVelY[i] = sy;
    const speed = Math.sqrt(sx * sx + sy * sy);
    const before = Math.sqrt(ox * ox + oy * oy);
    const turn =
      speed > STILL && before > STILL
        ? Math.abs(Math.atan2(ox * sy - oy * sx, ox * sx + oy * sy)) / dt
        : 0;
    const bend = (bendRate[i] ?? 0) + (turn - (bendRate[i] ?? 0)) * settle;
    bendRate[i] = bend;
    const steady = speed > fast && bend < st.straightTurnRate && touched[i] !== 1;
    const s = (streamFactor[i] ?? 0) + (steady ? grow : -fall);
    streamFactor[i] = s < 0 ? 0 : s > 1 ? 1 : s;
  }
}

/** Step 3: a push starts a wave of turning that runs back from the leader (FLK-32). */
function kickFromPush(state: SimState, ctx: StepContext): void {
  const { thrust, posX, posY, heading, turnRate } = state;
  const li = ledLeader(state);
  const n = state.sparkCount;
  const mu = ctx.tuning.murmur;
  const reach = mu.swipeReach;
  if ((thrust.x === 0 && thrust.y === 0) || li < 0 || li >= n || !(reach > 0)) return;
  const toward = Math.atan2(thrust.y, thrust.x);
  const strength = Math.min(1, Math.sqrt(thrust.x * thrust.x + thrust.y * thrust.y));
  const lx = posX[li] ?? 0;
  const ly = posY[li] ?? 0;
  const { group } = state;
  for (let i = 0; i < n; i++) {
    // Only the group you fly feels your push (PH1.12, DEC-0131).
    if (i === li || group[i] !== state.led) continue;
    const dx = (posX[i] ?? 0) - lx;
    const dy = (posY[i] ?? 0) - ly;
    const d2 = dx * dx + dy * dy;
    if (d2 >= reach * reach) continue;
    const near = 1 - Math.sqrt(d2) / reach;
    const side = wrap(toward - (heading[i] ?? 0)) >= 0 ? 1 : -1;
    turnRate[i] = (turnRate[i] ?? 0) + side * mu.swipeKick * near * strength;
  }
}

/** Step 4: mill, flow or swarm, blending over `murmur.stateBlendTime` (FLK-34). */
function updateShape(state: SimState, ctx: StepContext): void {
  const { velX, velY, shape, group } = state;
  const n = state.sparkCount;
  const li = ledLeader(state);
  const led = state.led;
  let mvx = 0;
  let mvy = 0;
  let members = 0;
  for (let i = 0; i < n; i++) {
    // The shape of the group you fly or flew last (PH1.12, DEC-0131: others mill where they are).
    if (i === li || group[i] !== led) continue;
    mvx += velX[i] ?? 0;
    mvy += velY[i] ?? 0;
    members++;
  }
  const speed = members > 0 ? Math.sqrt(mvx * mvx + mvy * mvy) / members : 0;
  const lvx = li >= 0 && li < n ? (velX[li] ?? 0) : 0;
  const lvy = li >= 0 && li < n ? (velY[li] ?? 0) : 0;
  const leaderSpeed = Math.sqrt(lvx * lvx + lvy * lvy);
  const { tuning, dt } = ctx;
  const mill = !flying(state) && leaderSpeed < tuning.send.safeSpeed * MILL_SPEED ? 1 : 0;
  const flow = !mill && speed > tuning.stream.minSpeed * tuning.lead.topSpeed ? 1 : 0;
  const swarm = 1 - mill - flow;
  const blend =
    tuning.murmur.stateBlendTime > 0 ? Math.min(1, dt / tuning.murmur.stateBlendTime) : 1;
  shape.mill += (mill - shape.mill) * blend;
  shape.flow += (flow - shape.flow) * blend;
  shape.swarm += (swarm - shape.swarm) * blend;
}

export const flocking: SimSystem = createFlocking();
