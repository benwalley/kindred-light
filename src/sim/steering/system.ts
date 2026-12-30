import { groupRadius } from '../groups/system';
import {
  kickFrom,
  orbitFreeAfter,
  steerLeader,
  steeringBudget,
  type SendSettings,
  type Vec,
} from '../motion';
import {
  flying,
  GroupKind,
  inGroup,
  ledLeader,
  LONE,
  MAX_GROUPS,
  type Order,
  type SimState,
} from '../state';
import type { SimSystem } from '../system';
import { steeringContract } from './contract';
import { followModel } from './follow';
import type { LeaderMotion, SteeringModel } from './model';
import { orbitModel } from './orbit';
import { advancePlume } from '../plume';
import { NO_ROCKS } from '../rocks';
import { len } from '../vec';

/** Steering models by id (MOD-03). */
export const STEERING_MODELS: Readonly<Record<string, SteeringModel>> = {
  [followModel.id]: followModel,
  [orbitModel.id]: orbitModel,
};

/**
 * `flock.model` picks the look (DEC-0056): 0 `crowd` and 1 `blend` follow by `follow`, 2
 * `orbits` by `orbit` (with the `drift` flocking model).
 */
export function steeringFor(look: number): SteeringModel {
  return Math.round(look) === 2 ? orbitModel : followModel;
}

/**
 * Steering (PH1.7 to PH1.11) with the given steering model for the followers, or, with none, the
 * one `flock.model` picks each step (`steeringFor`). Every group is steered the same way
 * (DEC-0131: no group is yours): its leader spark steers first, by the group's order
 * (`steerLeader`), so its followers aim at where it will be after this step, not where it was.
 *
 * - The group you fly in Lead (kind `lead`): this step's pushes kick its leader's speed a little,
 *   and nothing more (DEC-0080); it brakes while a finger is held still (DEC-0082), and with no
 *   push for a while a planet's orbit catches it (CTL-20). It flies by your pushes alone, so
 *   avoidance takes nothing from it. Its followers want enough to catch a leader at top speed.
 * - Any other group: its leader goes where it was sent at the safe speed (`goto`, or to the
 *   group it is joining), or stops where it is (`hold`). Its followers want no more than the
 *   safe speed × `send.followMargin` (CTL-15). A group other than the one you flew last waits for
 *   sparks split off from all over to gather before it sets off (`group.goSpread`).
 *
 * The plume, trail and path are the group you fly or flew last (`led`): it records its leader's
 * path by distance and eases the plume's state (`advancePlume`, DEC-0056), which the `orbit`
 * model and the `drift` flocking model read; other groups' plumes are unformed. When `led` names
 * another group than the plume was of, they start again where its leader is (`plume.of`).
 *
 * Avoidance has already taken its share of each spark's agility (FLK-82, UI-003): a follower's
 * steering, and a sent leader's, is cut to what is left (`steeringBudget`).
 */
export function createSteering(model?: SteeringModel): SimSystem {
  const steer: Vec = { x: 0, y: 0 };
  const kick: Vec = { x: 0, y: 0 };
  const motion: LeaderMotion = {
    group: 0,
    index: 0,
    members: 0,
    form: 0,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    maxSpeed: 0,
  };
  const order: Order = { kind: 'goto', x: 0, y: 0 };
  // A sent leader's Send settings, its speed scaled while it waits for its sparks to gather.
  const sentSend: { -readonly [K in keyof SendSettings]: SendSettings[K] } = {
    safeSpeed: 0,
    response: 0,
    arriveGain: 0,
    leaderMargin: 0,
    passMargin: 0,
  };
  const spreadSum = new Float64Array(MAX_GROUPS);
  const spreadCount = new Int32Array(MAX_GROUPS);
  const noKick = { x: 0, y: 0 } as const;
  return {
    contract: steeringContract,
    step(state: SimState, ctx) {
      const { steerX, steerY, avoidX, avoidY, groups } = state;
      const n = state.sparkCount;
      steerX.fill(0, 0, n);
      steerY.fill(0, 0, n);
      // Depth is rebuilt every step; only the `orbit` model gives sparks one (DEC-0056).
      state.depth.fill(0, 0, n);
      const { tuning, dt } = ctx;
      const { thrust } = state;
      const led = state.led;
      const leader = ledLeader(state);
      // Pushes kick the leader of the group you fly (DEC-0080), and let an orbit go for a while.
      const lead = leader >= 0 && flying(state);
      const pushed = lead && (thrust.x !== 0 || thrust.y !== 0);
      // Braking (a finger held still, DEC-0082) also keeps an orbit from catching it.
      const braking = lead && state.braking;
      if (lead) kickFrom(thrust.x, thrust.y, tuning.lead, kick);
      else kick.x = kick.y = 0;
      state.orbitFree = lead
        ? orbitFreeAfter(state.orbitFree, pushed || braking, tuning.lead, dt)
        : 0;
      const holdOrbit = !pushed && !braking && state.orbitFree <= 0;
      const agility = tuning.avoid.agility;
      const followers = model ?? steeringFor(tuning.flock.model);
      const follow = tuning.follow;

      // The plume, trail and path start again on the group you fly now (DEC-0131).
      const { trail, path, plume } = state;
      if (leader >= 0 && plume.of !== led) {
        const lx = state.posX[leader] ?? 0;
        const ly = state.posY[leader] ?? 0;
        trail.x.fill(lx);
        trail.y.fill(ly);
        path.x.fill(lx);
        path.y.fill(ly);
        plume.of = led;
        plume.form = 0;
        plume.speed = len(state.velX[leader] ?? 0, state.velY[leader] ?? 0);
      }

      // How spread each group is round its leader, so a leader waits for sparks split off from
      // all over a flock to gather before it sets off.
      const safeWanted = tuning.send.safeSpeed;
      spreadSum.fill(0);
      spreadCount.fill(0);
      const { group, posX, posY } = state;
      for (let i = 0; i < n; i++) {
        const g = group[i] ?? 0;
        if (g === led || !inGroup(g)) continue;
        const gl = groups.leader[g] ?? -1;
        const dx = (posX[i] ?? 0) - (posX[gl] ?? 0);
        const dy = (posY[i] ?? 0) - (posY[gl] ?? 0);
        spreadSum[g] = (spreadSum[g] ?? 0) + dx * dx + dy * dy;
        spreadCount[g] = (spreadCount[g] ?? 0) + 1;
      }
      Object.assign(sentSend, tuning.send);
      const sentSettings = {
        lead: tuning.lead,
        rock: tuning.rock,
        avoid: tuning.avoid,
        send: sentSend,
      };
      const { goSpread, waitSpread } = tuning.group;
      for (let g = 0; g < MAX_GROUPS; g++) {
        const kind = groups.kind[g];
        const gl = groups.leader[g] ?? -1;
        if (kind === GroupKind.free || gl < 0 || gl >= n) continue;
        const flown = kind === GroupKind.lead && g === led;
        order.kind = flown ? 'lead' : kind === GroupKind.hold ? 'hold' : 'goto';
        order.x = groups.x[g] ?? 0;
        order.y = groups.y[g] ?? 0;
        const gx = state.posX[gl] ?? 0;
        const gy = state.posY[gl] ?? 0;
        const gvx = state.velX[gl] ?? 0;
        const gvy = state.velY[gl] ?? 0;
        const room = steeringBudget(agility, avoidX[gl] ?? 0, avoidY[gl] ?? 0);
        // Each leader checks the planets near it (DEC-0077).
        const near = state.rocks[state.rockSlot[gl] ?? 0] ?? NO_ROCKS;
        if (g === led) {
          // The group you fly, or flew last: the full Send settings, as it is gathered already.
          steerLeader(
            gx,
            gy,
            gvx,
            gvy,
            kick,
            braking,
            holdOrbit,
            order,
            near,
            tuning,
            room,
            dt,
            steer,
          );
        } else {
          const radius = groupRadius(tuning, Math.max(0, (groups.size[g] ?? 1) - 1));
          const spread = Math.sqrt((spreadSum[g] ?? 0) / Math.max(1, spreadCount[g] ?? 0)) / radius;
          const pace =
            waitSpread > goSpread
              ? Math.min(1, Math.max(0, (waitSpread - spread) / (waitSpread - goSpread)))
              : spread <= goSpread
                ? 1
                : 0;
          sentSend.safeSpeed = safeWanted * pace;
          steerLeader(
            gx,
            gy,
            gvx,
            gvy,
            noKick,
            false,
            false,
            order,
            near,
            sentSettings,
            room,
            dt,
            steer,
          );
        }
        steerX[gl] = steer.x;
        steerY[gl] = steer.y;
        motion.group = g;
        motion.index = gl;
        motion.members = groups.size[g] ?? 0;
        motion.vx = gvx + steer.x * dt;
        motion.vy = gvy + steer.y * dt;
        motion.x = gx + motion.vx * dt;
        motion.y = gy + motion.vy * dt;
        if (g === led) {
          // The trail the stream follows: where the leader will be after this step (FLK-62).
          trail.head = (trail.head + 1) % trail.x.length;
          trail.x[trail.head] = motion.x;
          trail.y[trail.head] = motion.y;
          // The path by distance and the plume, for the `orbits` look (DEC-0056).
          advancePlume(path, plume, motion.x, motion.y, motion.vx, motion.vy, tuning, dt);
          motion.form = plume.form;
        } else {
          motion.form = 0;
        }
        motion.maxSpeed = flown
          ? tuning.lead.topSpeed * follow.speedOverTop + follow.speedExtra
          : // In Send no faster than the safe speed, or than the leader, still braking (DEC-0046).
            Math.max(safeWanted, len(gvx, gvy)) * tuning.send.followMargin;
        followers.step(state, motion, steerX, steerY, ctx);
      }

      // A spark knocked loose by a hit drifts on its own momentum, unsteered, until Groups lets
      // it fly back (FLK-12, DEC-0090).
      const { loose } = state;
      for (let i = 0; i < n; i++) {
        if ((loose[i] ?? 0) <= 0) continue;
        steerX[i] = 0;
        steerY[i] = 0;
      }

      // A spark left behind slows to a stop at `group.waitBrake` and waits there (DEC-0078).
      const waitBrake = tuning.group.waitBrake;
      for (let i = 0; i < n; i++) {
        if (group[i] !== LONE) continue;
        const svx = state.velX[i] ?? 0;
        const svy = state.velY[i] ?? 0;
        const speed = len(svx, svy);
        if (speed === 0) continue;
        const brake = Math.min(waitBrake, speed / dt);
        steerX[i] = (-svx / speed) * brake;
        steerY[i] = (-svy / speed) * brake;
      }

      for (let i = 0; i < n; i++) {
        if (lead && i === leader) continue;
        const ax = avoidX[i] ?? 0;
        const ay = avoidY[i] ?? 0;
        if (ax === 0 && ay === 0) continue;
        const room = steeringBudget(agility, ax, ay);
        const sx = steerX[i] ?? 0;
        const sy = steerY[i] ?? 0;
        const a = len(sx, sy);
        if (a > room) {
          steerX[i] = (sx * room) / a;
          steerY[i] = (sy * room) / a;
        }
      }
    },
  };
}

export const steering: SimSystem = createSteering();
