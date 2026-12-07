import { describe, expect, it } from 'vitest';
import { CommandQueue } from '../../src/app/command-queue';
import { createTuning } from '../../src/config/tuning';
import { setTuningValue } from '../../src/config/tuning-paths';
import { createSwipeReading, readSwipe, swipeStrength } from '../../src/input/swipe';
import { followCamera, screenToWorldX, worldToScreenX } from '../../src/render/camera';
import { createFlockSummary, createPreviewPath, createSim, type Command } from '../../src/sim';
import { EventType } from '../../src/sim/events';
import { swipeGravity } from '../../src/sim/motion';
import { createState } from '../../src/sim/state';

const HZ = 120;
const DOWN = Math.PI / 2;
const RIGHT = 0;

function setGravity(tick: number, angle: number, strength: number): Command {
  return { t: 'setGravity', tick, angle, strength, x: 0, y: 0, reach: 0 };
}

function newSim() {
  const tuning = createTuning();
  const sim = createSim({ tuning, checks: true });
  /** Steps `n` times; `first` commands go to the first step. */
  const run = (n: number, first: (tick: number) => Command[] = () => []) => {
    for (let i = 0; i < n; i++) {
      const tick = sim.queries.getTick();
      sim.step(i === 0 ? first(tick) : []);
    }
  };
  const flock = () => sim.queries.getFlockSummary(createFlockSummary());
  return { tuning, sim, run, flock };
}

describe('PH1.1 CTL-02, CTL-03: reading a swipe', () => {
  const input = createTuning().input;

  it('CTL-02: shorter than the dead zone is a tap', () => {
    const r = readSwipe(10, 0, input, createSwipeReading());
    expect(r).toMatchObject({ isTap: true, strength: 0 });
    expect(swipeStrength(15.9, input)).toBe(0);
  });

  it('CTL-03: strength grows linearly from the dead zone to full at 150 px', () => {
    // Half way between 16 and 150 px.
    expect(swipeStrength(83, input)).toBeCloseTo(0.5, 6);
    expect(swipeStrength(150, input)).toBe(1);
    expect(swipeStrength(400, input)).toBe(1);
  });

  it('CTL-03: snaps to full above 90% and never drops below 8% (Fall prototype)', () => {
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

describe('PH1.1 CTL-08: commands become gravity (Input apply)', () => {
  it('CTL-03: setGravity asks for strength × gravity.full along the swipe', () => {
    const { sim, run } = newSim();
    const reader = sim.createEventReader([EventType.GravityChanged]);
    run(1, (tick) => [setGravity(tick, DOWN, 0.5)]);
    reader.open();
    expect(reader.next()).toBe(true);
    expect(reader.value).toBe(0.5);
    // The spark's own pull has started turning toward 90 px/s² down.
    const pull = sim.queries.getFlockSummary(createFlockSummary());
    expect(pull.pullX).toBeCloseTo(0, 6);
    expect(pull.pullY).toBeGreaterThan(0);
    expect(swipeGravity(DOWN, 0.5, 180, { x: 0, y: 0 }).y).toBeCloseTo(90, 9);
  });

  it('CTL-02: float asks for no gravity; the spark keeps its momentum (FLK-46)', () => {
    const { run, flock, sim } = newSim();
    run(240, (tick) => [setGravity(tick, RIGHT, 1)]);
    const before = flock();
    expect(before.velX).toBeGreaterThan(100);
    run(600, (tick) => [{ t: 'float', tick, x: 0, y: 0, reach: 0 }]);
    const after = flock();
    expect(Math.hypot(after.pullX, after.pullY)).toBeLessThan(1e-3);
    // Gravity off, not brakes: still moving right, a little faster from the fading pull.
    expect(after.velX).toBeGreaterThanOrEqual(before.velX);
    expect(sim.halted).toBeUndefined();
  });

  it('the last command in a tick wins', () => {
    const { run, flock } = newSim();
    run(120, (tick) => [setGravity(tick, RIGHT, 1), setGravity(tick, DOWN, 1)]);
    const f = flock();
    expect(f.pullY).toBeGreaterThan(170);
    expect(Math.abs(f.pullX)).toBeLessThan(1e-3);
  });
});

describe('PH1.1 FLK-43: the pull turns at grab.pullRate', () => {
  it('turns 6 per second of the way: 5% in the first step, about 63% after 1/6 s', () => {
    const { run, flock } = newSim();
    run(1, (tick) => [setGravity(tick, DOWN, 1)]);
    expect(flock().pullY).toBeCloseTo(180 * (6 / HZ), 3);
    run(19); // 20 steps = 1/6 s
    expect(flock().pullY / 180).toBeCloseTo(1 - (1 - 6 / HZ) ** 20, 4);
  });
});

describe('PH1.1 DEC-0032: movement at the game speeds (Integrate)', () => {
  it('never exceeds flock.maxSpeed', () => {
    const { run, flock, tuning } = newSim();
    let peak = 0;
    run(1, (tick) => [setGravity(tick, DOWN, 1)]);
    for (let i = 0; i < 1200; i++) {
      run(1);
      const f = flock();
      peak = Math.max(peak, Math.hypot(f.velX, f.velY));
    }
    expect(peak).toBeLessThanOrEqual(tuning.flock.maxSpeed + 1e-3);
    expect(peak).toBeGreaterThan(tuning.flock.maxSpeed - 1);
  });

  it('starts at rest and floating', () => {
    const { run, flock } = newSim();
    run(120);
    expect(flock()).toMatchObject({ x: 0, y: 0, velX: 0, velY: 0, pullX: 0, pullY: 0 });
  });

  it('SIM-02: the same commands give the same flock', () => {
    const play = () => {
      const { run, flock } = newSim();
      run(90, (tick) => [setGravity(tick, 1.1, 0.7)]);
      run(200, (tick) => [{ t: 'float', tick, x: 3, y: 4, reach: 0 }]);
      run(300, (tick) => [setGravity(tick, -2.5, 0.3)]);
      return flock();
    };
    expect(play()).toEqual(play());
  });
});

describe('PH1.1 FLK-50, CTL-04: the honest preview', () => {
  it.each([
    ['a full swipe down from rest', [], DOWN, 1],
    ['a weak swipe across a moving spark', [RIGHT, 1, 200] as const, 2.2, 0.3],
    ['a float of a moving spark', [DOWN, 1, 150] as const, 0, 0],
  ] as const)('%s: the path is exactly where the spark goes', (_name, lead, angle, strength) => {
    const { sim, run, tuning } = newSim();
    if (lead.length === 3) run(lead[2], (tick) => [setGravity(tick, lead[0], lead[1])]);
    const path = createPreviewPath(4, HZ);
    sim.queries.previewPath(angle, strength, path);
    expect(path.count).toBe(Math.round(tuning.preview.horizon * HZ));

    const command = (tick: number): Command[] =>
      strength === 0
        ? [{ t: 'float', tick, x: 0, y: 0, reach: 0 }]
        : [setGravity(tick, angle, strength)];
    const { posX, posY } = sim.queries.getSparkArrays();
    for (let k = 0; k < path.count; k++) {
      run(1, k === 0 ? command : undefined);
      expect([posX[0], posY[0]]).toEqual([path.x[k], path.y[k]]);
    }
  });

  it('never changes the live state', () => {
    const { sim, run, flock } = newSim();
    run(100, (tick) => [setGravity(tick, 0.4, 0.8)]);
    const before = flock();
    sim.queries.previewPath(DOWN, 1, createPreviewPath(4, HZ));
    expect(flock()).toEqual(before);
  });

  it('follows preview.horizon, up to the room in the path', () => {
    const { sim, tuning } = newSim();
    setTuningValue(tuning, 'preview.horizon', 1);
    const path = createPreviewPath(4, HZ);
    sim.queries.previewPath(DOWN, 1, path);
    expect(path.count).toBe(HZ);
    const small = createPreviewPath(0.5, HZ);
    sim.queries.previewPath(DOWN, 1, small);
    expect(small.count).toBe(HZ / 2);
  });
});

describe('PH1.1 CTL-05: the command queue', () => {
  it('stamps waiting commands with the next tick, in order, then empties', () => {
    const queue = new CommandQueue();
    queue.push({ t: 'float', x: 1, y: 2, reach: 0 });
    queue.push({ t: 'setGravity', angle: 1, strength: 0.5, x: 1, y: 2, reach: 0 });
    expect(queue.take(42)).toEqual([
      { t: 'float', tick: 42, x: 1, y: 2, reach: 0 },
      { t: 'setGravity', tick: 42, angle: 1, strength: 0.5, x: 1, y: 2, reach: 0 },
    ]);
    expect(queue.size).toBe(0);
    expect(queue.take(43)).toEqual([]);
  });
});

describe('PH1.1 FLK-03: the camera', () => {
  it('eases toward a point ahead of the flock, by real time', () => {
    const camera = { x: 0, y: 0 };
    const settings = { lookAhead: 0.35, follow: 2.2 };
    followCamera(camera, 100, 0, 100, 0, settings, 0.5);
    expect(camera.x).toBeCloseTo(135 * (1 - Math.exp(-1.1)), 9);
    for (let i = 0; i < 100; i++) followCamera(camera, 100, 0, 100, 0, settings, 0.1);
    expect(camera.x).toBeCloseTo(135, 3);
  });

  it('converts between screen and world around the screen centre', () => {
    const camera = { x: 500, y: 0 };
    expect(screenToWorldX(camera, 195, 390)).toBe(500);
    expect(worldToScreenX(camera, screenToWorldX(camera, 12, 390), 390)).toBe(12);
  });
});

describe('PH1.1 state', () => {
  it('MOD-09: a spark with a non-finite value halts the debug sim, naming the system', () => {
    const tuning = createTuning();
    const state = createState();
    state.velX[0] = Number.NaN;
    expect(() => createSim({ tuning, checks: true, state })).toThrow(
      /MOD-09 finite sparks broken after load/,
    );
  });
});
