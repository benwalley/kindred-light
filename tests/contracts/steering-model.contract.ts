import { at } from '../support/arrays';
import { expect, it } from 'vitest';
import { createTuning, type Tuning } from '../../src/config/tuning';
import { setTuningValue } from '../../src/config/tuning-paths';
import { createLeaderSummary, createSim, type Command } from '../../src/sim';
import { EventBuffer, EventReader } from '../../src/sim/events';
import { createRng } from '../../src/sim/rng';
import { createState } from '../../src/sim/state';
import type { StepContext } from '../../src/sim/system';
import { gameSystems } from '../../src/sim/pipeline';
import type { SteeringModel } from '../../src/sim/steering/model';
import { createSteering, STEERING_MODELS } from '../../src/sim/steering/system';
import { emptySpace, instantEngine } from '../support/space';
import { contractSuite } from './harness';

/**
 * Every steering model keeps FLK-80 and FLK-81 (MOD-04): in Lead the sparks steer towards the
 * leader, settle around and behind it, and keep up with it, up to its top speed; sent, they go
 * with it at the safe speed and mill where it stops (CTL-15). Adding a model to
 * `STEERING_MODELS` runs it through these checks.
 */
const implementations = Object.fromEntries(
  Object.values(STEERING_MODELS).map((m): [string, () => SteeringModel] => [m.id, () => m]),
);

function makeSim(model: SteeringModel) {
  // In empty space: avoiding planets is the avoidance contract's (PH1.10).
  // The engine spends pushes at once: the leader jumps to top speed (DEC-0046).
  const tuning = instantEngine(emptySpace(createTuning()));
  // Each steering model with the flocking it goes with (DEC-0056): `orbit` with `drift`, `follow` with `blend`.
  setTuningValue(tuning, 'flock.model', model.id === 'orbit' ? 2 : 1);
  // A hundred sparks, as PH1.8 set the rule: the old stream's trail holds about 300 (TRAIL_LENGTH).
  // (`flock.count` is read only when a world is made, so the panel can't set it: set it directly.)
  (tuning.flock as { count: number }).count = 100;
  const sim = createSim({
    tuning,
    checks: true,
    systems: gameSystems({ steering: createSteering(model) }),
  });
  const step = (commands: Command[] = []) => sim.step(commands);
  return { sim, tuning, step };
}

function flight(model: SteeringModel, pushes: number) {
  const { sim, tuning, step } = makeSim(model);
  // Pushes to the right, one per step, then coast at that speed (no friction, DEC-0040).
  for (let k = 0; k < pushes; k++) {
    step([{ t: 'thrust', tick: sim.queries.getTick(), angle: 0, strength: 1 }]);
  }
  // Long enough for followers, limited by their agility, to catch a leader that jumped from
  // rest to top speed in one step.
  for (let i = 0; i < 12 * tuning.sim.hz; i++) step();
  return { sim, tuning, ...measure(sim, tuning) };
}

/** The followers' centre and mean velocity, and the farthest follower, against the leader. */
function measure(sim: ReturnType<typeof createSim>, tuning: Tuning) {
  const leader = sim.queries.getLeader(createLeaderSummary());
  const { posX, posY, velX, velY } = sim.queries.getSparkArrays();
  const n = sim.queries.getSparkCount();
  let cx = 0;
  let cy = 0;
  let vx = 0;
  let vy = 0;
  let farthest = 0;
  for (let i = 0; i < n; i++) {
    if (i === leader.index) continue;
    cx += at(posX, i);
    cy += at(posY, i);
    vx += at(velX, i);
    vy += at(velY, i);
    farthest = Math.max(farthest, Math.hypot(at(posX, i) - leader.x, at(posY, i) - leader.y));
  }
  const followers = n - 1;
  const f = tuning.follow;
  return {
    leader,
    centre: { x: cx / followers - leader.x, y: cy / followers - leader.y },
    meanVel: { x: vx / followers, y: vy / followers },
    farthest,
    swarmRadius: f.radius + f.radiusPerSpark * Math.sqrt(followers + 1),
  };
}

contractSuite('SteeringModel', implementations, (make) => {
  it('FLK-80: at rest, the followers settle round the leader', () => {
    const { centre, farthest, swarmRadius, meanVel } = flight(make(), 0);
    expect(Math.hypot(centre.x, centre.y)).toBeLessThan(swarmRadius * 0.25);
    expect(farthest).toBeLessThan(swarmRadius * 1.5);
    expect(Math.hypot(meanVel.x, meanVel.y)).toBeLessThan(10);
  });

  // A moderate and a high speed: 200 and 400 px/s at lead.thrust 100 (DEC-0058; it was 1 and 3 pushes of 140).
  it.each([2, 4])(
    'FLK-80: travelling (%i full pushes), they settle behind the leader and keep up',
    (pushes) => {
      const { sim, tuning, leader, centre, meanVel, farthest, swarmRadius } = flight(
        make(),
        pushes,
      );
      // Flying: near what the pushes give (lead.thrust each, held to the top speed).
      expect(leader.speed).toBeGreaterThan(
        0.9 * Math.min(tuning.lead.topSpeed, pushes * tuning.lead.thrust),
      );
      // Behind: the centre lies against the leader's travel, and not far off to the side.
      expect(centre.x).toBeLessThan(-swarmRadius * 0.2);
      expect(Math.abs(centre.y)).toBeLessThan(swarmRadius * 0.5);
      // Keeping up: the flock moves as the leader does.
      expect(Math.abs(meanVel.x - leader.velX) / leader.speed).toBeLessThan(0.05);
      // A swarm, or, flying straight and fast, a stream along the leader's trail (FLK-61): its
      // last spark sits stream.lead + its rank × stream.spacing seconds back.
      const st = tuning.stream;
      const stream = (st.lead + (sim.queries.getSparkCount() - 2) * st.spacing) * leader.speed;
      expect(farthest).toBeLessThan(Math.max(swarmRadius * 3, stream + swarmRadius));
    },
  );

  it('FLK-81, CTL-15: sent, they go with the leader at about the safe speed and mill where it stops', () => {
    const { sim, tuning, step } = makeSim(make());
    // Let the swarm settle round the leader, then send it 600 px down and to the right.
    for (let i = 0; i < 4 * tuning.sim.hz; i++) step();
    const to = { x: 480, y: 360 };
    step([{ t: 'send', tick: sim.queries.getTick(), ...to }]);
    let fastest = 0;
    let halfway = 0;
    for (let i = 0; i < 16 * tuning.sim.hz; i++) {
      step();
      const m = measure(sim, tuning);
      fastest = Math.max(fastest, Math.hypot(m.meanVel.x, m.meanVel.y));
      if (!halfway && m.leader.x > to.x / 2) halfway = Math.hypot(m.centre.x, m.centre.y);
    }
    const { leader, centre, meanVel, farthest, swarmRadius } = measure(sim, tuning);
    // The group travels no faster than a sent group should (CTL-15)...
    const safe = tuning.send.safeSpeed;
    expect(fastest).toBeLessThan(safe * tuning.send.followMargin * 1.02);
    // ...together: halfway there, the followers are with the leader...
    expect(halfway).toBeLessThan(swarmRadius);
    // ...and mill round the leader where it stopped, on the point.
    expect(Math.hypot(leader.x - to.x, leader.y - to.y)).toBeLessThan(tuning.send.arriveRadius);
    expect(Math.hypot(centre.x, centre.y)).toBeLessThan(swarmRadius * 0.25);
    expect(farthest).toBeLessThan(swarmRadius * 1.5);
    expect(Math.hypot(meanVel.x, meanVel.y)).toBeLessThan(10);
  });

  it("FLK-82: never steers a follower harder than its agility, and leaves the leader's entry alone", () => {
    const tuning = createTuning();
    const state = createState({ sparks: 100, seed: 4, startRadius: 200, startX: 0 });
    // Followers scattered and moving every which way, the leader fast and far off.
    const rng = createRng(4, 'contract');
    for (let i = 1; i < 100; i++) {
      state.velX[i] = rng.range(-400, 400);
      state.velY[i] = rng.range(-400, 400);
    }
    const leader = { x: 300, y: -200, vx: -420, vy: 0, maxSpeed: 503 };
    state.steerX.fill(7);
    state.steerY.fill(7);
    make().step(state, leader, state.steerX, state.steerY, stepContext(tuning, 360));
    expect(state.steerX[0]).toBe(7);
    expect(state.steerY[0]).toBe(7);
    for (let i = 1; i < 100; i++) {
      const a = Math.hypot(at(state.steerX, i), at(state.steerY, i));
      expect(Number.isFinite(a)).toBe(true);
      expect(a).toBeLessThanOrEqual(tuning.avoid.agility * 1.0001);
    }
  });
});

/** A step context for calling a model directly. */
function stepContext(tuning: Tuning, tick: number): StepContext {
  return {
    tick,
    dt: 1 / tuning.sim.hz,
    tuning,
    commands: [],
    events: new EventReader(new EventBuffer(), []),
    emit: () => undefined,
  };
}
