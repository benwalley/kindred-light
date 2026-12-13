import { describe, expect, it } from 'vitest';
import { emptySpace, instantEngine } from '../support/space';
import { CommandQueue } from '../../src/app/command-queue';
import { createTuning } from '../../src/config/tuning';
import { setTuningValue } from '../../src/config/tuning-paths';
import { createSwipeReading, readSwipe, swipeStrength } from '../../src/input/swipe';
import {
  clampZoom,
  createCamera,
  screenToWorldX,
  screenToWorldY,
  worldToScreenX,
  worldToScreenY,
  zoomBy,
} from '../../src/render/camera';
import {
  createHeadingPath,
  createLeaderSummary,
  createSim,
  headedSpeed,
  type Command,
} from '../../src/sim';
import { EventType, NO_ID } from '../../src/sim/events';
import { createState } from '../../src/sim/state';

const HZ = 120;
const RIGHT = 0;
const DOWN = Math.PI / 2;
const LEFT = Math.PI;
/** What one step of coasting keeps: 1 - lead.drag / 120, and lead.drag is 0 (DEC-0040). */
const KEEP = 1;
/** A full push, px/s (`lead.thrust`). */
const PUSH = createTuning().lead.thrust;

function thrust(tick: number, angle: number, strength: number): Command {
  return { t: 'thrust', tick, angle, strength };
}

/**
 * In empty space: planets have their own tests (PH1.10). With `instant`, the engine spends a
 * push in one step, so the push sums can be checked step by step (DEC-0046).
 */
function newSim(instant = true) {
  const tuning = emptySpace(createTuning());
  if (instant) instantEngine(tuning);
  const sim = createSim({ tuning, checks: true });
  /** Steps `n` times; `first` commands go to the first step. */
  const run = (n: number, first: (tick: number) => Command[] = () => []) => {
    for (let i = 0; i < n; i++) {
      const tick = sim.queries.getTick();
      sim.step(i === 0 ? first(tick) : []);
    }
  };
  const leader = () => sim.queries.getLeader(createLeaderSummary());
  return { tuning, sim, run, leader };
}

describe('PH1.7 CTL-02, CTL-14: reading a swipe', () => {
  const input = createTuning().input;

  it('CTL-02: shorter than the dead zone is a tap', () => {
    const r = readSwipe(10, 0, input, createSwipeReading());
    expect(r).toMatchObject({ isTap: true, strength: 0 });
    expect(swipeStrength(15.9, input)).toBe(0);
  });

  it('CTL-14: strength grows linearly from the dead zone to full at 150 px', () => {
    // Half way between 16 and 150 px.
    expect(swipeStrength(83, input)).toBeCloseTo(0.5, 6);
    expect(swipeStrength(150, input)).toBe(1);
    expect(swipeStrength(400, input)).toBe(1);
  });

  it('CTL-14: snaps to full above 90% and never drops below 8% (DEC-0038)', () => {
    expect(swipeStrength(16, input)).toBe(0.08);
    expect(swipeStrength(16 + 0.91 * 134, input)).toBe(1);
    expect(swipeStrength(16 + 0.89 * 134, input)).toBeCloseTo(0.89, 6);
  });

  it('reads direction in screen convention: right is 0, down is π/2', () => {
    expect(readSwipe(100, 0, input, createSwipeReading()).angle).toBe(0);
    expect(readSwipe(0, 100, input, createSwipeReading()).angle).toBeCloseTo(DOWN, 12);
  });

  it('follows the tuning values live', () => {
    const tuning = createTuning();
    setTuningValue(tuning, 'input.swipeDeadZone', 30);
    expect(swipeStrength(20, tuning.input)).toBe(0);
  });
});

describe('PH1.7 CTL-14: a push (Input apply, Steering, Integrate), with an instant engine', () => {
  it('a full push adds lead.thrust along the swipe, then the leader coasts', () => {
    const { run, leader } = newSim();
    run(1, (tick) => [thrust(tick, RIGHT, 1)]);
    const l = leader();
    expect(l.velX).toBeCloseTo(PUSH * KEEP, 3);
    expect(l.velY).toBeCloseTo(0, 6);
    expect(l.x).toBeCloseTo((PUSH * KEEP) / HZ, 4);
  });

  it('strength scales the push', () => {
    const { run, leader } = newSim();
    run(1, (tick) => [thrust(tick, DOWN, 0.5)]);
    expect(leader().velY).toBeCloseTo((PUSH / 2) * KEEP, 3);
  });

  it('pushes add up: along your travel faster, against it slower, across it turns', () => {
    const along = newSim();
    along.run(1, (tick) => [thrust(tick, RIGHT, 1)]);
    along.run(1, (tick) => [thrust(tick, RIGHT, 1)]);
    expect(along.leader().velX).toBeCloseTo((PUSH * KEEP + PUSH) * KEEP, 3);

    const against = newSim();
    against.run(1, (tick) => [thrust(tick, RIGHT, 1)]);
    against.run(1, (tick) => [thrust(tick, LEFT, 0.5)]);
    expect(against.leader().velX).toBeCloseTo((PUSH * KEEP - PUSH / 2) * KEEP, 3);

    const across = newSim();
    across.run(1, (tick) => [thrust(tick, RIGHT, 1)]);
    across.run(1, (tick) => [thrust(tick, DOWN, 1)]);
    const l = across.leader();
    // Equal pushes right and down: heading 45°, speed √2 × one push.
    expect(Math.atan2(l.velY, l.velX)).toBeCloseTo(Math.PI / 4, 2);
    expect(l.speed).toBeCloseTo(Math.SQRT2 * PUSH, -1);
  });

  it('pushes in the same step add up too', () => {
    const { run, leader } = newSim();
    run(1, (tick) => [thrust(tick, RIGHT, 1), thrust(tick, RIGHT, 1)]);
    expect(leader().velX).toBeCloseTo(2 * PUSH * KEEP, 3);
  });

  it('never goes past lead.topSpeed, however many pushes (about five full ones reach it)', () => {
    const { run, leader, tuning } = newSim();
    for (let i = 0; i < 4; i++) run(1, (tick) => [thrust(tick, RIGHT, 1)]);
    expect(leader().speed).toBeCloseTo(4 * PUSH * KEEP, 3);
    for (let i = 0; i < 5; i++) run(1, (tick) => [thrust(tick, RIGHT, 1)]);
    expect(leader().speed).toBeCloseTo(tuning.lead.topSpeed, 3);
  });

  it('DEC-0040: no friction in space: the leader keeps its speed between pushes', () => {
    const { run, leader } = newSim();
    run(1, (tick) => [thrust(tick, 0.7, 1)]);
    const before = leader();
    run(HZ * 10);
    const after = leader();
    expect(after.velX).toBe(before.velX);
    expect(after.velY).toBe(before.velY);
  });

  it('lead.drag, if tuned above 0, slows a coasting leader', () => {
    const { run, leader, tuning } = newSim();
    setTuningValue(tuning, 'lead.drag', 0.12);
    run(1, (tick) => [thrust(tick, RIGHT, 1)]);
    run(HZ * 5);
    // 5 seconds at 0.12 per s: about 55% of the push is left (UI-003's old value).
    expect(leader().velX).toBeCloseTo(PUSH * (1 - 0.12 / HZ) ** (HZ * 5 + 1), 1);
  });

  it('starts at rest and stays there without pushes', () => {
    const { run, leader } = newSim();
    run(HZ);
    expect(leader()).toMatchObject({ index: 0, x: 0, y: 0, velX: 0, velY: 0, speed: 0 });
  });

  it('reads lead.thrust live', () => {
    const { run, leader, tuning } = newSim();
    setTuningValue(tuning, 'lead.thrust', 200);
    run(1, (tick) => [thrust(tick, RIGHT, 1)]);
    expect(leader().velX).toBeCloseTo(200 * KEEP, 3);
  });

  it('flock.maxSpeed holds every spark, the leader included', () => {
    const { run, leader, tuning } = newSim();
    setTuningValue(tuning, 'flock.maxSpeed', 300);
    for (let i = 0; i < 5; i++) run(1, (tick) => [thrust(tick, RIGHT, 1)]);
    expect(leader().speed).toBeLessThanOrEqual(300 + 1e-3);
  });

  it('says so with a Thrust event: the leader, and the strength clamped to 0..1', () => {
    const { sim, run } = newSim();
    const reader = sim.createEventReader([EventType.Thrust]);
    run(1, (tick) => [thrust(tick, RIGHT, 0.4), thrust(tick, DOWN, 3)]);
    reader.open();
    const seen: [number, number][] = [];
    while (reader.next()) seen.push([reader.sparkId, reader.value]);
    expect(seen).toEqual([
      [0, expect.closeTo(0.4, 6) as number],
      [0, 1],
    ]);
    expect(seen[0]?.[0]).not.toBe(NO_ID);
  });

  it('ignores a push with no strength or no direction', () => {
    const { sim, run, leader } = newSim();
    const reader = sim.createEventReader([EventType.Thrust]);
    run(1, (tick) => [thrust(tick, RIGHT, 0), thrust(tick, Number.NaN, 1)]);
    reader.open();
    expect(reader.next()).toBe(false);
    expect(leader().speed).toBe(0);
    expect(sim.halted).toBeUndefined();
  });

  it('SIM-02: the same commands give the same flight', () => {
    const play = () => {
      const { run, leader } = newSim();
      run(90, (tick) => [thrust(tick, 1.1, 0.7)]);
      run(200, (tick) => [thrust(tick, -2.5, 0.3)]);
      run(300, (tick) => [thrust(tick, 0.2, 1)]);
      return leader();
    };
    expect(play()).toEqual(play());
  });
});

describe('DEC-0046 CTL-14: the leader is a heavy rocket', () => {
  it('a push comes over time, at lead.acceleration, not at once', () => {
    const { run, leader, tuning } = newSim(false);
    const a = tuning.lead.acceleration;
    run(1, (tick) => [thrust(tick, RIGHT, 1)]);
    expect(leader().velX).toBeCloseTo(a / HZ, 6);
    expect(leader().burnX).toBeCloseTo(PUSH - a / HZ, 4);

    // A full push of 100 px/s at 60 px/s² takes about 1.7 s (DEC-0058; 140 took 2.3 s).
    run(Math.round(HZ * (PUSH / a)) - 2);
    expect(leader().velX).toBeLessThan(PUSH);
    run(3);
    expect(leader().velX).toBeCloseTo(PUSH, 3);
    expect(leader().burnX).toBe(0);
    expect(leader().velY).toBe(0);
  });

  it('pushes add to what is left, and a push across the travel turns the leader slowly', () => {
    const { run, leader, tuning } = newSim(false);
    run(1, (tick) => [thrust(tick, RIGHT, 1)]);
    run(HZ * 3);
    run(1, (tick) => [thrust(tick, DOWN, 1)]);
    run(HZ / 2);
    const half = Math.atan2(leader().velY, leader().velX);
    expect(half).toBeGreaterThan(0.1);
    expect(half).toBeLessThan(Math.PI / 4);
    run(HZ * 3);
    expect(Math.atan2(leader().velY, leader().velX)).toBeCloseTo(Math.PI / 4, 3);
    expect(leader().speed).toBeCloseTo(Math.SQRT2 * PUSH, 2);
    expect(leader().speed).toBeLessThanOrEqual(tuning.lead.topSpeed);
  });

  it('holds no more than twice the top speed in burn', () => {
    const { run, leader, tuning } = newSim(false);
    run(1, (tick) => Array.from({ length: 10 }, () => thrust(tick, RIGHT, 1)));
    expect(leader().burnX).toBeCloseTo(2 * tuning.lead.topSpeed - tuning.lead.acceleration / HZ, 3);
  });

  it('reads lead.acceleration live', () => {
    const { run, leader, tuning } = newSim(false);
    setTuningValue(tuning, 'lead.acceleration', 240);
    run(1, (tick) => [thrust(tick, RIGHT, 1)]);
    expect(leader().velX).toBeCloseTo(240 / HZ, 6);
  });

  it('switching to Send drops the burn left; Lead starts with none', () => {
    const { sim, run, leader } = newSim(false);
    run(1, (tick) => [thrust(tick, RIGHT, 1)]);
    run(1, (tick) => [{ t: 'mode', tick, mode: 'send' }]);
    expect(leader().burnX).toBe(0);
    run(1, (tick) => [{ t: 'mode', tick, mode: 'lead' }]);
    expect(leader().burnX).toBe(0);
    expect(sim.halted).toBeUndefined();
  });

  it('the heading line follows the engine spending the burn, point by point', () => {
    const { sim, run } = newSim(false);
    run(1, (tick) => [thrust(tick, 0.3, 1)]);
    run(20, (tick) => [thrust(tick, 2, 0.6)]);
    const path = createHeadingPath(4, HZ);
    sim.queries.headingPath(path);
    const { posX, posY } = sim.queries.getSparkArrays();
    for (let k = 0; k < path.count; k++) {
      run(1);
      expect([posX[0], posY[0]]).toEqual([path.x[k], path.y[k]]);
    }
  });
});

describe('PH1.7 UI-003: the heading line is exactly where the leader coasts', () => {
  it.each([
    ['after one full push', [[RIGHT, 1]]],
    [
      'after a turn at speed',
      [
        [RIGHT, 1],
        [RIGHT, 1],
        [DOWN, 0.6],
      ],
    ],
    [
      'at top speed',
      [
        [0.3, 1],
        [0.3, 1],
        [0.3, 1],
        [0.3, 1],
      ],
    ],
  ] as const)('%s', (_name, pushes) => {
    const { sim, run, tuning } = newSim();
    for (const [angle, strength] of pushes) run(30, (tick) => [thrust(tick, angle, strength)]);
    const path = createHeadingPath(4, HZ);
    sim.queries.headingPath(path);
    expect(path.count).toBe(Math.round(tuning.lead.headingHorizon * HZ));

    const { posX, posY } = sim.queries.getSparkArrays();
    for (let k = 0; k < path.count; k++) {
      run(1);
      expect([posX[0], posY[0]]).toEqual([path.x[k], path.y[k]]);
    }
  });

  it('never changes the live state', () => {
    const { sim, run, leader } = newSim();
    run(100, (tick) => [thrust(tick, 0.4, 0.8)]);
    const before = leader();
    sim.queries.headingPath(createHeadingPath(4, HZ));
    expect(leader()).toEqual(before);
  });

  it('follows lead.headingHorizon, up to the room in the path', () => {
    const { sim, tuning } = newSim();
    setTuningValue(tuning, 'lead.headingHorizon', 1);
    const path = createHeadingPath(4, HZ);
    sim.queries.headingPath(path);
    expect(path.count).toBe(HZ);
    const small = createHeadingPath(0.5, HZ);
    sim.queries.headingPath(small);
    expect(small.count).toBe(HZ / 2);
  });
});

describe('PH1.7 CTL-05: the command queue', () => {
  it('stamps waiting commands with the next tick, in order, then empties', () => {
    const queue = new CommandQueue();
    queue.push({ t: 'thrust', angle: 1, strength: 0.5 });
    queue.push({ t: 'thrust', angle: 2, strength: 1 });
    expect(queue.take(42)).toEqual([
      { t: 'thrust', tick: 42, angle: 1, strength: 0.5 },
      { t: 'thrust', tick: 42, angle: 2, strength: 1 },
    ]);
    expect(queue.size).toBe(0);
    expect(queue.take(43)).toEqual([]);
  });
});

describe('PH1.7 FLK-03, CTL-17: the camera', () => {
  const range = createTuning().camera;

  it('converts between screen and world around the screen centre, at any zoom', () => {
    const camera = { x: 500, y: -40, zoom: 1 };
    expect(screenToWorldX(camera, 195, 390)).toBe(500);
    camera.zoom = 2;
    // 100 screen px right of centre is 50 world px at 2×.
    expect(screenToWorldX(camera, 295, 390)).toBe(550);
    expect(worldToScreenX(camera, 550, 390)).toBe(295);
    expect(worldToScreenY(camera, screenToWorldY(camera, 12, 844), 844)).toBeCloseTo(12, 9);
  });

  it('zooms smoothly within camera.zoomMin and camera.zoomMax', () => {
    const camera = createCamera();
    zoomBy(camera, 1.5, range);
    expect(camera.zoom).toBe(1.5);
    zoomBy(camera, 10, range);
    expect(camera.zoom).toBe(2.2);
    zoomBy(camera, 0.001, range);
    expect(camera.zoom).toBe(0.22);
    zoomBy(camera, Number.NaN, range);
    zoomBy(camera, 0, range);
    expect(camera.zoom).toBe(0.22);
  });

  it('keeps the farthest-out end if the range is edited upside down', () => {
    expect(clampZoom(1, { zoomMin: 0.8, zoomMax: 0.5 })).toBe(0.8);
  });
});

describe('PH1.7 state', () => {
  it('MOD-09: a spark with a non-finite value halts the debug sim, naming the system', () => {
    const tuning = createTuning();
    const state = createState();
    state.velX[0] = Number.NaN;
    expect(() => createSim({ tuning, checks: true, state })).toThrow(
      /MOD-09 finite sparks broken after load/,
    );
  });

  it('MOD-09: the leader must be a spark in use', () => {
    const tuning = createTuning();
    const state = createState();
    state.leader = 1;
    expect(() => createSim({ tuning, checks: true, state })).toThrow(/MOD-09 leader/);
  });
});

describe('DEC-0058 CTL-14: the speed the leader is headed for (the ring and the chip)', () => {
  it('is its speed with no burn left, and its speed once the burn is spent otherwise', () => {
    const lead = createTuning().lead;
    expect(headedSpeed(30, 40, 0, 0, lead)).toBe(50);
    expect(headedSpeed(100, 0, 0, 100, lead)).toBeCloseTo(Math.hypot(100, 100), 9);
    // Never past the top speed.
    expect(headedSpeed(400, 0, 300, 0, lead)).toBe(lead.topSpeed);
  });

  it('a swipe in progress adds its push, as a real push would (the burn held to twice the top speed)', () => {
    const lead = createTuning().lead;
    expect(headedSpeed(0, 0, 0, 0, lead, 0.5, 0)).toBeCloseTo(lead.thrust / 2, 9);
    // Against the travel: slows you.
    expect(headedSpeed(200, 0, 0, 0, lead, -1, 0)).toBeCloseTo(200 - lead.thrust, 9);
    // A burn already at its cap keeps its size: the push only turns it.
    const most = 2 * lead.topSpeed;
    expect(headedSpeed(-most, 0, most, 0, lead, 1, 0)).toBeCloseTo(0, 9);
  });

  it('is where the leader really ends up once the engine has spent the burn', () => {
    const { run, leader, tuning } = newSim(false);
    run(1, (tick) => [thrust(tick, RIGHT, 1)]);
    run(HZ, (tick) => [thrust(tick, DOWN, 0.6)]);
    const l = leader();
    const headed = headedSpeed(l.velX, l.velY, l.burnX, l.burnY, tuning.lead);
    expect(l.speed).toBeLessThan(headed);
    run(HZ * 5);
    // Within float32 velocities' rounding.
    expect(leader().speed).toBeCloseTo(headed, 2);
    expect(headedSpeed(leader().velX, leader().velY, 0, 0, tuning.lead)).toBeCloseTo(headed, 2);
  });
});
