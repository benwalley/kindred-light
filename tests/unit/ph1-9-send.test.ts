import { describe, expect, it } from 'vitest';
import { emptySpace, instantEngine } from '../support/space';
import { createTuning } from '../../src/config/tuning';
import { setTuningValue } from '../../src/config/tuning-paths';
import { createTapSorter } from '../../src/input/taps';
import { createCamera, pan, screenToWorldX, screenToWorldY, zoomAt } from '../../src/render/camera';
import {
  createHeadingPath,
  createLeaderSummary,
  createOrderSummary,
  createSim,
  type Command,
  type PlayMode,
} from '../../src/sim';

const HZ = 120;

/**
 * In empty space: planets have their own tests (PH1.10). The engine spends pushes at once, so
 * a push sets a speed straight away (DEC-0046).
 */
function newSim() {
  const tuning = instantEngine(emptySpace(createTuning()));
  const sim = createSim({ tuning, checks: true });
  const tick = () => sim.queries.getTick();
  /** Steps `n` times; `first` commands go to the first step. */
  const run = (n: number, first: Command[] = []) => {
    for (let i = 0; i < n; i++) sim.step(i === 0 ? first.map((c) => ({ ...c, tick: tick() })) : []);
  };
  const leader = () => sim.queries.getLeader(createLeaderSummary());
  const order = () => sim.queries.getOrder(createOrderSummary());
  const send = (x: number, y: number): Command => ({ t: 'send', tick: 0, x, y });
  const mode = (m: PlayMode): Command => ({ t: 'mode', tick: 0, mode: m });
  const push = (angle: number, strength = 1): Command => ({
    t: 'thrust',
    tick: 0,
    angle,
    strength,
  });
  return { tuning, sim, run, leader, order, send, mode, push };
}

describe('PH1.9 CTL-15, FLK-81: sending the group', () => {
  it('flies to the point at the safe speed, never faster, and settles there', () => {
    const { tuning, run, leader, order, send } = newSim();
    run(1, [send(400, -300)]);
    expect(order()).toMatchObject({ kind: 'goto', x: 400, y: -300, arrived: false });
    let fastest = 0;
    for (let i = 0; i < 15 * HZ; i++) {
      run(1);
      fastest = Math.max(fastest, leader().speed);
    }
    const safe = tuning.send.safeSpeed;
    // Cruises at the safe speed (500 px away, so it gets there)...
    expect(fastest).toBeGreaterThan(safe * 0.97);
    expect(fastest).toBeLessThanOrEqual(safe * 1.0001);
    // ...and mills on the point (FLK-81).
    const l = leader();
    expect(Math.hypot(l.x - 400, l.y + 300)).toBeLessThan(1);
    expect(l.speed).toBeLessThan(1);
    expect(order()).toMatchObject({ kind: 'goto', arrived: true });
  });

  it('slows as it arrives', () => {
    const { run, leader, send } = newSim();
    run(1, [send(300, 0)]);
    const speedAt = (x: number) => {
      while (leader().x < x) run(1);
      return leader().speed;
    };
    const cruising = speedAt(150);
    const near = speedAt(285);
    const close = speedAt(297);
    expect(near).toBeLessThan(cruising * 0.6);
    expect(close).toBeLessThan(near);
  });

  it('a new send changes where it goes', () => {
    const { run, leader, order, send } = newSim();
    run(2 * HZ, [send(300, 0)]);
    run(10 * HZ, [send(0, 300)]);
    expect(order()).toMatchObject({ x: 0, y: 300, arrived: true });
    expect(leader().y).toBeCloseTo(300, 0);
  });

  it('ignores a send to a point that is not a number', () => {
    const { run, order, send } = newSim();
    run(1, [send(Number.NaN, 4)]);
    run(1, [send(4, Number.POSITIVE_INFINITY)]);
    expect(order().kind).toBe('lead');
  });

  it('reads the safe speed live', () => {
    const { tuning, run, leader, send } = newSim();
    setTuningValue(tuning, 'send.safeSpeed', 40);
    run(4 * HZ, [send(1000, 0)]);
    expect(leader().speed).toBeCloseTo(40, 0);
  });
});

describe('PH1.9 CTL-13, DEC-0043: switching mode', () => {
  it('DEC-0046: to Send, the leader stops no faster than its engine speeds it up', () => {
    const { tuning, run, leader, order, push, mode } = newSim();
    // Enough full pushes for the top speed (lead.thrust each, DEC-0058).
    run(1, [push(0), push(0), push(0), push(0), push(0)]);
    expect(leader().speed).toBeCloseTo(tuning.lead.topSpeed, 3);
    // The real engine from here on (newSim's spends pushes at once).
    setTuningValue(tuning, 'lead.acceleration', 60);
    run(1, [mode('send')]);
    expect(order().kind).toBe('hold');
    const hardest = tuning.lead.acceleration / HZ;
    let last = leader().speed;
    let underSafe = 0;
    for (let i = 0; i < 10 * HZ; i++) {
      run(1);
      const now = leader().speed;
      expect(last - now).toBeLessThanOrEqual(hardest * 1.0001);
      if (!underSafe && now <= tuning.send.safeSpeed * tuning.send.leaderMargin) underSafe = i + 1;
      last = now;
    }
    // From 420 px/s at 60 px/s²: about 5.6 s to get under the safe speed, 7 s to stop.
    expect(underSafe / HZ).toBeGreaterThan(5.4);
    expect(underSafe / HZ).toBeLessThan(5.8);
    expect(leader().speed).toBeLessThan(0.5);
  });

  it('DEC-0046: sent while too fast, it slows at its engine too, not faster', () => {
    const { tuning, run, leader, push, send } = newSim();
    run(1, [push(0), push(0), push(0), push(0)]);
    setTuningValue(tuning, 'lead.acceleration', 60);
    run(1, [send(-500, 0)]);
    const hardest = tuning.lead.acceleration / HZ;
    let last = leader().speed;
    for (let i = 0; i < 3 * HZ; i++) {
      run(1);
      const now = leader().speed;
      expect(last - now).toBeLessThanOrEqual(hardest * 1.0001);
      last = now;
    }
  });

  it('to Lead, it coasts on as it was going', () => {
    const { run, leader, order, send, mode } = newSim();
    run(3 * HZ, [send(0, 1000)]);
    const before = leader();
    run(1, [mode('lead')]);
    expect(order().kind).toBe('lead');
    run(HZ);
    const after = leader();
    expect(after.velX).toBeCloseTo(before.velX, 3);
    expect(after.velY).toBeCloseTo(before.velY, 3);
  });

  it('a push puts the group back in Lead, so it never steers two ways at once', () => {
    const { run, order, send, push } = newSim();
    run(HZ, [send(500, 0)]);
    run(1, [push(Math.PI / 2, 0.5)]);
    expect(order().kind).toBe('lead');
  });

  it('a new world starts in Lead', () => {
    expect(newSim().order()).toMatchObject({ kind: 'lead', arrived: false });
  });

  it('SIM-02: the same commands give the same trip', () => {
    const trip = () => {
      const { sim, run, send, mode, push } = newSim();
      run(HZ, [push(0.3), push(0.3)]);
      run(2 * HZ, [mode('send')]);
      run(5 * HZ, [send(-200, 150)]);
      run(HZ, [mode('lead')]);
      const { posX, posY, velX, velY } = sim.queries.getSparkArrays();
      return [posX, posY, velX, velY].map((a) => Array.from(a));
    };
    expect(trip()).toEqual(trip());
  });
});

describe('PH1.9 UI-003: the heading line follows the order', () => {
  it.each([
    ['sent somewhere', 'send'],
    ['braking after a switch to Send', 'mode'],
  ] as const)('is exactly where the leader goes when %s', (_name, kind) => {
    const { sim, run, send, mode, push } = newSim();
    run(HZ, [push(0.2), push(0.2), push(0.2)]);
    run(20, [kind === 'send' ? send(-100, 250) : mode('send')]);
    const path = createHeadingPath(4, HZ);
    sim.queries.headingPath(path);
    const { posX, posY } = sim.queries.getSparkArrays();
    for (let k = 0; k < path.count; k++) {
      run(1);
      expect([posX[0], posY[0]]).toEqual([path.x[k], path.y[k]]);
    }
  });
});

describe('PH1.9 CTL-13: telling a double tap from a single tap', () => {
  const input = createTuning().input;

  it('a second tap soon and close is a double tap, and the first never fires', () => {
    const taps = createTapSorter(input);
    expect(taps.tap(1000, 100, 100)).toBe(false);
    expect(taps.due(1100)).toBeUndefined();
    expect(taps.tap(1200, 110, 95)).toBe(true);
    expect(taps.due(5000)).toBeUndefined();
  });

  it('a single tap fires once its window has passed, once', () => {
    const taps = createTapSorter(input);
    taps.tap(1000, 40, 60);
    expect(taps.due(1000 + input.doubleTapWindow - 1)).toBeUndefined();
    expect(taps.due(1000 + input.doubleTapWindow)).toMatchObject({ x: 40, y: 60, time: 1000 });
    expect(taps.due(9000)).toBeUndefined();
  });

  it('too slow or too far apart, the taps are two single taps', () => {
    const slow = createTapSorter(input);
    slow.tap(0, 50, 50);
    expect(slow.tap(input.doubleTapWindow + 1, 50, 50)).toBe(false);
    const far = createTapSorter(input);
    far.tap(0, 50, 50);
    expect(far.tap(100, 50 + input.doubleTapReach + 1, 50)).toBe(false);
    expect(far.due(100 + input.doubleTapWindow)).toMatchObject({
      x: 50 + input.doubleTapReach + 1,
    });
  });

  it('three quick taps are a double tap and then a waiting tap', () => {
    const taps = createTapSorter(input);
    taps.tap(0, 10, 10);
    expect(taps.tap(100, 10, 10)).toBe(true);
    expect(taps.tap(200, 10, 10)).toBe(false);
  });

  it('follows the tuning values live', () => {
    const tuning = createTuning();
    const taps = createTapSorter(tuning.input);
    setTuningValue(tuning, 'input.doubleTapWindow', 400);
    taps.tap(0, 0, 0);
    expect(taps.tap(350, 0, 0)).toBe(true);
  });
});

describe('PH1.9 CTL-17: the free camera in Send', () => {
  const range = { zoomMin: 0.22, zoomMax: 2.2 };

  it('a pinch zooms about the fingers: the world point under them stays put', () => {
    const camera = createCamera();
    camera.x = 120;
    camera.y = -40;
    const [w, h, x, y] = [390, 844, 300, 200];
    const before = [screenToWorldX(camera, x, w), screenToWorldY(camera, y, h)];
    zoomAt(camera, 1.7, x, y, w, h, range);
    expect(camera.zoom).toBeCloseTo(1.7, 9);
    expect(screenToWorldX(camera, x, w)).toBeCloseTo(before[0] ?? 0, 9);
    expect(screenToWorldY(camera, y, h)).toBeCloseTo(before[1] ?? 0, 9);
    zoomAt(camera, 100, x, y, w, h, range);
    expect(camera.zoom).toBe(2.2);
  });

  it('a drag moves the world with the finger', () => {
    const camera = createCamera();
    camera.zoom = 2;
    pan(camera, 40, -10);
    expect(camera).toMatchObject({ x: -20, y: 5 });
  });
});
