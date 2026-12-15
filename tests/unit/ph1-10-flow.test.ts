import { describe, expect, it } from 'vitest';
import { createTuning, type Tuning } from '../../src/config/tuning';
import { setTuningValue } from '../../src/config/tuning-paths';
import { createLeaderSummary, createSim, EventType } from '../../src/sim';
import { avoidanceFor } from '../../src/sim/avoidance/system';
import { flowModel } from '../../src/sim/avoidance/flow';
import { lookAheadModel } from '../../src/sim/avoidance/look-ahead';
import { createRockList, flowRound, spreadOffRocks, type RockList } from '../../src/sim/rocks';
import { emptySpace } from '../support/space';

const HZ = 120;

function onePlanet(x: number, y: number, r: number): RockList {
  const rocks = createRockList();
  rocks.x[0] = x;
  rocks.y[0] = y;
  rocks.r[0] = r;
  rocks.count = 1;
  return rocks;
}

describe('FLK-82, DEC-0071: sparks flow round planets like water round a rock', () => {
  it('avoid.model picks the model: 1 flow (the default), 0 look ahead', () => {
    const tuning = createTuning();
    expect(tuning.avoid.model).toBe(1);
    expect(avoidanceFor(tuning.avoid)).toBe(flowModel);
    setTuningValue(tuning, 'avoid.model', 0);
    expect(avoidanceFor(tuning.avoid)).toBe(lookAheadModel);
  });

  it('bends the part going into a planet along it, keeping the speed', () => {
    const { avoid } = createTuning();
    const out = { x: 0, y: 0 };
    // Heading straight down at a planet below, at its clearance: all of it runs along.
    const rocks = onePlanet(0, avoid.clearance + 50, 50);
    expect(flowRound(3, 0, 0, 200, rocks, avoid, out)).toBeGreaterThan(0);
    expect(Math.hypot(out.x, out.y)).toBeCloseTo(200, 6);
    expect(Math.abs(out.y)).toBeLessThan(20);
    // Heading away, or far off, nothing changes.
    expect(flowRound(3, 0, 0, -200, rocks, avoid, out)).toBe(0);
    expect(out).toEqual({ x: 0, y: -200 });
    expect(flowRound(-600, 0, 0, 200, rocks, avoid, out)).toBe(0);
  });

  it('bends from further off the faster it goes (avoid.flowBand + avoid.flowTime of its speed)', () => {
    const { avoid } = createTuning();
    const out = { x: 0, y: 0 };
    const gap = avoid.flowBand + 0.5 * avoid.flowTime * 300;
    const rocks = onePlanet(0, gap + avoid.clearance + 50, 50);
    expect(flowRound(0, 0, 0, 60, rocks, avoid, out)).toBe(0);
    expect(flowRound(0, 0, 0, 300, rocks, avoid, out)).toBeGreaterThan(0);
  });

  it('spreads flock places on a planet over a band beyond it, not onto one circle', () => {
    const out = { x: 0, y: 0 };
    const rocks = onePlanet(0, 0, 50);
    const gap = 24;
    const spread = 40;
    const at = (d: number) => {
      spreadOffRocks(d, 0, rocks, gap, spread, out);
      return out.x;
    };
    expect(at(10)).toBeGreaterThan(50 + gap);
    expect(at(40)).toBeGreaterThan(at(10));
    expect(at(80)).toBeGreaterThan(at(40));
    expect(at(80)).toBeLessThan(50 + gap + spread);
    // Far enough out, a place is left alone.
    expect(at(50 + gap + spread + 1)).toBe(50 + gap + spread + 1);
  });

  it('the flock circling a planet with its leader flows round it instead of piling onto its rim', () => {
    // The leader beside a planet with its pushes spent goes into orbit (CTL-20) and the flock
    // circles with it. Before DEC-0071 about 300 of 400 sparks crowded the rim, a hundred of them
    // nearly stopped, with over 2,000 touches in 8 s.
    const circle = (model: number) => {
      const tuning: Tuning = emptySpace(createTuning());
      setTuningValue(tuning, 'avoid.model', model);
      setTuningValue(tuning, 'field.startPlanetX', 600);
      setTuningValue(tuning, 'field.startPlanetY', 100);
      setTuningValue(tuning, 'field.startPlanetRadius', 70);
      const sim = createSim({ tuning, sparks: 400 });
      const contacts = sim.createEventReader([EventType.Contact]);
      for (let s = 0; s < 2 * HZ; s++) sim.step();
      // Move the settled flock so the leader is 30 px above the planet's surface.
      const { posX, posY, velX, velY } = sim.queries.getSparkArrays();
      for (let i = 0; i < 400; i++) posX[i] = (posX[i] ?? 0) + 600;
      contacts.open();
      while (contacts.next());
      let touches = 0;
      let heldUp = 0;
      let samples = 0;
      for (let s = 0; s < 8 * HZ; s++) {
        sim.step();
        contacts.open();
        while (contacts.next()) touches++;
        if (s % 12 === 0) {
          const leader = sim.queries.getLeader(createLeaderSummary());
          for (let i = 0; i < 400; i++) {
            if (i === leader.index) continue;
            const d = Math.hypot((posX[i] ?? 0) - 600, (posY[i] ?? 0) - 100) - 70;
            const speed = Math.hypot(velX[i] ?? 0, velY[i] ?? 0);
            if (d < 40 && speed < 0.4 * Math.max(30, leader.speed)) heldUp++;
          }
          samples++;
        }
      }
      return { touches, heldUp: heldUp / samples };
    };
    const flow = circle(1);
    const before = circle(0);
    expect(before.touches).toBeGreaterThan(1000);
    expect(before.heldUp).toBeGreaterThan(50);
    expect(flow.touches).toBeLessThan(100);
    expect(flow.heldUp).toBeLessThan(before.heldUp / 5);
  });

  it('flying close past a planet, the flock never touches it, keeps up and leaves no one behind', () => {
    const fly = (model: number, speed: number) => {
      const tuning = emptySpace(createTuning());
      setTuningValue(tuning, 'avoid.model', model);
      setTuningValue(tuning, 'field.startPlanetX', 600);
      setTuningValue(tuning, 'field.startPlanetY', 85);
      setTuningValue(tuning, 'field.startPlanetRadius', 70);
      const sim = createSim({ tuning, sparks: 400 });
      const contacts = sim.createEventReader([EventType.Contact]);
      for (let s = 0; s < 2 * HZ; s++) sim.step();
      contacts.open();
      while (contacts.next());
      let touches = 0;
      let sum = 0;
      let count = 0;
      const { posX, posY, velX, velY } = sim.queries.getSparkArrays();
      const leader = createLeaderSummary();
      // The leader flies straight past 15 px off the planet's surface, at `speed`, until it is
      // 1,200 px past it.
      while (sim.queries.getLeader(leader).x < 1800 + 70) {
        velX[leader.index] = speed;
        velY[leader.index] = 0;
        sim.step();
        contacts.open();
        while (contacts.next()) touches++;
        if (sim.queries.getTick() % 12 === 0) {
          for (let i = 0; i < 400; i++) {
            if (i === leader.index) continue;
            sum += Math.hypot(velX[i] ?? 0, velY[i] ?? 0);
            count++;
          }
        }
      }
      let leftBehind = 0;
      for (let i = 0; i < 400; i++) {
        if (Math.hypot((posX[i] ?? 0) - 600, (posY[i] ?? 0) - 85) - 70 < 150) leftBehind++;
      }
      return { touches, speed: sum / count, leftBehind };
    };
    for (const speed of [120, 250, 400]) {
      const flow = fly(1, speed);
      const before = fly(0, speed);
      expect(flow.touches, `${speed} px/s`).toBe(0);
      expect(flow.leftBehind, `${speed} px/s`).toBe(0);
      expect(flow.speed, `${speed} px/s`).toBeGreaterThanOrEqual(before.speed * 0.98);
    }
  });
});
