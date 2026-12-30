import { describe, expect, it } from 'vitest';
import { emptySpace } from '../support/space';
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
import { createHeadingPath, createLeaderSummary, createSim, type Command } from '../../src/sim';
import { EventType, NO_ID } from '../../src/sim/events';
import { createState } from '../../src/sim/state';

const HZ = 120;
const RIGHT = 0;
const DOWN = Math.PI / 2;
const LEFT = Math.PI;
/** The speed a full push adds at once, px/s (`lead.kick`, DEC-0080). */
const KICK = createTuning().lead.kick;

function thrust(tick: number, angle: number, strength: number): Command {
  return { t: 'thrust', tick, angle, strength };
}

/** In empty space: planets have their own tests (PH1.10). */
function newSim() {
  const tuning = emptySpace(createTuning());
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

describe('PH1.7 CTL-14, DEC-0080: a swipe is a small kick to the speed, and nothing more', () => {
  it('a full push adds lead.kick to the speed at once, along the swipe, and no more after', () => {
    const { run, leader } = newSim();
    run(1, (tick) => [thrust(tick, RIGHT, 1)]);
    expect(leader().velX).toBeCloseTo(KICK, 5);
    run(HZ * 5);
    // Five seconds on it has not sped up: no thrust stays on.
    expect(leader().velX).toBeCloseTo(KICK, 5);
    expect(leader().velY).toBe(0);
  });

  it('strength scales the kick', () => {
    const { run, leader } = newSim();
    run(1, (tick) => [thrust(tick, DOWN, 0.5)]);
    expect(leader().velY).toBeCloseTo(KICK / 2, 5);
  });

  it('pushes add up: along it faster, against it slower, across it turns', () => {
    const along = newSim();
    along.run(1, (tick) => [thrust(tick, RIGHT, 1)]);
    along.run(1, (tick) => [thrust(tick, RIGHT, 1)]);
    expect(along.leader().velX).toBeCloseTo(2 * KICK, 5);

    const against = newSim();
    against.run(1, (tick) => [thrust(tick, RIGHT, 1)]);
    against.run(1, (tick) => [thrust(tick, LEFT, 0.5)]);
    expect(against.leader().velX).toBeCloseTo(KICK / 2, 5);

    const across = newSim();
    across.run(1, (tick) => [thrust(tick, RIGHT, 1)]);
    across.run(1, (tick) => [thrust(tick, DOWN, 1)]);
    const l = across.leader();
    expect(Math.atan2(l.velY, l.velX)).toBeCloseTo(Math.PI / 4, 5);
    expect(l.speed).toBeCloseTo(Math.SQRT2 * KICK, 5);
  });

  it('pushes in the same step add up too', () => {
    const { run, leader } = newSim();
    run(1, (tick) => [thrust(tick, RIGHT, 1), thrust(tick, RIGHT, 1)]);
    expect(leader().velX).toBeCloseTo(2 * KICK, 5);
  });

  it('DEC-0113: about 83 full swipes take the leader from rest to lead.topSpeed, which holds', () => {
    const { run, leader, tuning } = newSim();
    const swipes = Math.ceil(tuning.lead.topSpeed / tuning.lead.kick);
    expect(swipes).toBe(83);
    for (let k = 0; k < swipes - 2; k++) run(12, (tick) => [thrust(tick, RIGHT, 1)]);
    expect(leader().speed).toBeLessThan(tuning.lead.topSpeed);
    expect(leader().speed).toBeGreaterThan(tuning.lead.topSpeed * 0.95);
    for (let k = 0; k < 10; k++) run(12, (tick) => [thrust(tick, RIGHT, 1)]);
    expect(leader().speed).toBeCloseTo(tuning.lead.topSpeed, 3);
  });

  it('DEC-0040: no friction in space: between pushes the leader keeps its speed', () => {
    const { run, leader } = newSim();
    run(1, (tick) => [thrust(tick, 0.7, 1)]);
    const before = leader();
    expect(before.speed).toBeCloseTo(KICK, 5);
    run(HZ * 10);
    const after = leader();
    expect(after.velX).toBe(before.velX);
    expect(after.velY).toBe(before.velY);
  });

  it('lead.drag, if tuned above 0, slows a coasting leader', () => {
    const { run, leader, tuning } = newSim();
    run(1, (tick) => [thrust(tick, RIGHT, 1)]);
    const before = leader().velX;
    setTuningValue(tuning, 'lead.drag', 0.12);
    run(HZ * 5);
    expect(leader().velX).toBeCloseTo(before * (1 - 0.12 / HZ) ** (HZ * 5), 3);
  });

  it('starts at rest and stays there without pushes', () => {
    const { run, leader } = newSim();
    run(HZ);
    expect(leader()).toMatchObject({ index: 0, x: 0, y: 0, velX: 0, velY: 0, speed: 0 });
  });

  it('reads lead.kick live', () => {
    const { run, leader, tuning } = newSim();
    setTuningValue(tuning, 'lead.kick', 40);
    run(1, (tick) => [thrust(tick, RIGHT, 1)]);
    expect(leader().velX).toBeCloseTo(40, 4);
  });

  it('flock.maxSpeed holds every spark, the leader included', () => {
    const { run, leader, tuning } = newSim();
    setTuningValue(tuning, 'flock.maxSpeed', 300);
    setTuningValue(tuning, 'lead.kick', 100);
    run(1, (tick) => Array.from({ length: 5 }, () => thrust(tick, RIGHT, 1)));
    run(HZ);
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

  it('a push in Send puts the group back in Lead and kicks it', () => {
    const { sim, run, leader } = newSim();
    run(1, (tick) => [{ t: 'mode', tick, mode: 'send' }]);
    run(1, (tick) => [thrust(tick, RIGHT, 1)]);
    expect(sim.queries.getOrder({ kind: 'hold', x: 0, y: 0, arrived: false }).kind).toBe('lead');
    expect(leader().velX).toBeCloseTo(KICK, 5);
  });

  it('the heading line follows the coasting leader, point by point', () => {
    const { sim, run } = newSim();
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

describe('PH1.15 CTL-21, DEC-0082: hold a finger still to brake', () => {
  const brake = (tick: number, on: boolean): Command => ({ t: 'brake', tick, on });
  /** A sim with the leader coasting right at `speed` px/s (full pushes of lead.kick). */
  const moving = (speed: number) => {
    const t = newSim();
    setTuningValue(t.tuning, 'lead.kick', speed);
    t.run(1, (tick) => [thrust(tick, RIGHT, 1)]);
    return t;
  };

  it('braking slows the leader by lead.brake a second, along its way, to a stop, and holds it', () => {
    const { run, leader, tuning } = moving(90);
    run(1, (tick) => [brake(tick, true)]);
    expect(leader().braking).toBe(true);
    run(HZ - 1);
    // A second of braking at 60 px/s², from 90 px/s (the first step brakes too).
    expect(leader().velX).toBeCloseTo(90 - tuning.lead.brake, 2);
    expect(leader().velY).toBe(0);
    run(HZ);
    expect(leader().speed).toBe(0);
    run(HZ);
    expect(leader().speed).toBe(0);
  });

  it('ending it leaves the leader coasting at the speed it has (DEC-0040)', () => {
    const { run, leader } = moving(90);
    run(1, (tick) => [brake(tick, true)]);
    run(HZ / 2);
    run(1, (tick) => [brake(tick, false)]);
    const before = leader();
    expect(before.braking).toBe(false);
    expect(before.speed).toBeGreaterThan(40);
    run(HZ);
    expect(leader().velX).toBe(before.velX);
  });

  it('a swipe while braking still kicks; braking goes on until it is ended', () => {
    const { run, leader, tuning } = moving(90);
    run(1, (tick) => [brake(tick, true), thrust(tick, RIGHT, 1)]);
    // Kicked by 90, braked by one step's worth.
    expect(leader().velX).toBeCloseTo(180 - tuning.lead.brake / HZ, 2);
    expect(leader().braking).toBe(true);
  });

  it('is ignored in Send, and switching mode ends it', () => {
    const send = moving(90);
    send.run(1, (tick) => [{ t: 'mode', tick, mode: 'send' }]);
    send.run(1, (tick) => [brake(tick, true)]);
    expect(send.leader().braking).toBe(false);

    const lead = moving(90);
    lead.run(1, (tick) => [brake(tick, true)]);
    lead.run(1, (tick) => [{ t: 'mode', tick, mode: 'send' }]);
    lead.run(1, (tick) => [{ t: 'mode', tick, mode: 'lead' }]);
    expect(lead.leader().braking).toBe(false);
    expect(lead.sim.halted).toBeUndefined();
  });

  it('reads lead.brake live', () => {
    const { run, leader, tuning } = moving(90);
    setTuningValue(tuning, 'lead.brake', 300);
    run(1, (tick) => [brake(tick, true)]);
    run(HZ / 4 - 1);
    expect(leader().velX).toBeCloseTo(15, 1);
  });

  it('the heading line shows the braking, point by point, to where the leader stops', () => {
    const { sim, run } = moving(60);
    run(1, (tick) => [brake(tick, true)]);
    const path = createHeadingPath(4, HZ);
    sim.queries.headingPath(path);
    const { posX, posY } = sim.queries.getSparkArrays();
    for (let k = 0; k < path.count; k++) {
      run(1);
      expect([posX[0], posY[0]]).toEqual([path.x[k], path.y[k]]);
    }
    // 60 px/s at 60 px/s² stops in a second: the line's last points stand still.
    const last = path.count - 1;
    expect(path.x[last]).toBe(path.x[last - 1]);
  });

  it('SIM-02: the same holds give the same flight', () => {
    const play = () => {
      const { run, leader } = moving(50);
      run(30, (tick) => [brake(tick, true)]);
      run(20, (tick) => [thrust(tick, 1, 0.5)]);
      run(40, (tick) => [brake(tick, false)]);
      return leader();
    };
    expect(play()).toEqual(play());
  });
});

describe('PH1.7 UI-003: the heading line is exactly where the leader flies', () => {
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
    expect(camera.zoom).toBe(4.4);
    zoomBy(camera, 0.001, range);
    expect(camera.zoom).toBe(0.22);
    zoomBy(camera, Number.NaN, range);
    zoomBy(camera, 0, range);
    expect(camera.zoom).toBe(0.22);
  });

  it('DEC-0080: play starts close in, at camera.zoomStart, twice the old closest zoom', () => {
    expect(range.zoomMax).toBe(4.4);
    expect(range.zoomStart).toBe(4.4);
    expect(createCamera(range.zoomStart).zoom).toBe(4.4);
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

  it('MOD-09 DEC-0131: the group you fly must be none (-1) or a group in use', () => {
    const tuning = createTuning();
    const state = createState();
    state.led = 5;
    expect(() => createSim({ tuning, checks: true, state })).toThrow(/MOD-09 led/);
    state.led = -1;
    expect(() => createSim({ tuning, checks: true, state })).not.toThrow();
  });
});
