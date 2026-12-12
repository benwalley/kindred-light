import { describe, expect, it } from 'vitest';
import { createTuning } from '../../src/config/tuning';
import { instantEngine } from '../support/space';
import { setTuningValue } from '../../src/config/tuning-paths';
import {
  createHeadingPath,
  createLeaderSummary,
  createOrderSummary,
  createSim,
  EventType,
  type Command,
} from '../../src/sim';
import {
  clearOfRocks,
  createRockList,
  RockField,
  rockPull,
  routeAround,
  START_PLANET_ID,
  START_PLANET_LOOK,
  timeToContact,
  touchRocks,
  type RockList,
} from '../../src/sim/rocks';
import { createState } from '../../src/sim/state';
import { at } from '../support/arrays';

const HZ = 120;

function rocksNear(seed: number, minX: number, minY: number, maxX: number, maxY: number) {
  const tuning = createTuning();
  return new RockField().gather(seed, tuning.field, minX, minY, maxX, maxY, 0, 0, createRockList());
}

function list(rocks: RockList) {
  return Array.from({ length: rocks.count }, (_, k) => ({
    x: at(rocks.x, k),
    y: at(rocks.y, k),
    r: at(rocks.r, k),
    id: at(rocks.id, k),
    look: at(rocks.look, k),
  }));
}

function onePlanet(x: number, y: number, r: number): RockList {
  const rocks = createRockList();
  rocks.x[0] = x;
  rocks.y[0] = y;
  rocks.r[0] = r;
  rocks.id[0] = 7;
  rocks.count = 1;
  return rocks;
}

describe('PH1.10 SIM-06: the planet field', () => {
  it('is the same for the same seed, and different for another', () => {
    const a = list(rocksNear(1, -3000, -3000, 3000, 3000));
    expect(list(rocksNear(1, -3000, -3000, 3000, 3000))).toEqual(a);
    expect(list(rocksNear(2, -3000, -3000, 3000, 3000))).not.toEqual(a);
    // About 1.1 planets a tile (UI-003): 0.75 + 0.35 a tile, a few turned away.
    expect(a.length).toBeGreaterThan(100);
    expect(a.length).toBeLessThan(160);
  });

  it('gives the same planets whichever box asks, so the sim and the screen agree', () => {
    const big = list(rocksNear(3, -2000, -2000, 2000, 2000));
    const small = list(rocksNear(3, 300, 300, 900, 900));
    for (const rock of small) expect(big).toContainEqual(rock);
  });

  it('keeps planets the field says apart, sized as tuned, and clear of the start', () => {
    const tuning = createTuning();
    const { minRadius, radiusRange, clearStart, gap, tileSize } = tuning.field;
    const rocks = list(rocksNear(4, -4000, -4000, 4000, 4000));
    const tile = (v: number) => Math.floor(v / tileSize);
    for (const rock of rocks) {
      if (rock.id === START_PLANET_ID) continue;
      expect(rock.r).toBeGreaterThanOrEqual(minRadius);
      expect(rock.r).toBeLessThanOrEqual(minRadius + radiusRange);
      expect(Math.hypot(rock.x, rock.y)).toBeGreaterThanOrEqual(clearStart + rock.r);
      for (const other of rocks) {
        if (other === rock || tile(other.x) !== tile(rock.x) || tile(other.y) !== tile(rock.y)) {
          continue;
        }
        expect(Math.hypot(other.x - rock.x, other.y - rock.y)).toBeGreaterThanOrEqual(
          rock.r + other.r + gap,
        );
      }
    }
  });

  it('has the warm start planet where tuned, and none with its radius at 0', () => {
    const start = list(rocksNear(1, -200, 100, -100, 200)).find((r) => r.id === START_PLANET_ID);
    expect(start).toMatchObject({ x: -150, y: 150, r: 52, look: START_PLANET_LOOK });
    const tuning = createTuning();
    setTuningValue(tuning, 'field.startPlanetRadius', 0);
    const none = new RockField().gather(
      1,
      tuning.field,
      -200,
      100,
      -100,
      200,
      0,
      0,
      createRockList(),
    );
    expect(list(none).some((r) => r.id === START_PLANET_ID)).toBe(false);
  });

  it('pads the box by pixels and by radii', () => {
    const tuning = createTuning();
    const field = new RockField();
    // The start planet's surface is about 160 px from (0, 0).
    const at0 = (padPx: number, padRadii: number) =>
      field.gather(1, tuning.field, 0, 0, 0, 0, padPx, padRadii, createRockList()).count;
    expect(at0(0, 0)).toBe(0);
    expect(at0(170, 0)).toBe(1);
    expect(at0(0, 3)).toBe(1);
  });

  it('the sim gathers the planets near the flock each step', () => {
    const tuning = createTuning();
    const sim = createSim({ tuning, checks: true });
    sim.step();
    const near = sim.queries.getRocks(-400, -400, 400, 400, 0, createRockList());
    expect(list(near).some((r) => r.id === START_PLANET_ID)).toBe(true);
  });
});

describe('PH1.10 WLD-40, WLD-41: rock pull', () => {
  const rock = createTuning().rock;
  const out = { x: 0, y: 0 };

  it('pulls towards the centre, as UI-003: pull × 180 × (r / 60) × (r / d)², fading to 4 radii', () => {
    const rocks = onePlanet(0, 0, 60);
    rockPull(120, 0, rocks, rock, out);
    // d = 2r: 0.45 × 180 × 1 × 1/4 × (1 - 60 / 180).
    expect(out.x).toBeCloseTo(-0.45 * 180 * 0.25 * (2 / 3), 9);
    expect(out.y).toBeCloseTo(0, 12);
  });

  it('is none inside the planet or from 4 radii out', () => {
    const rocks = onePlanet(0, 0, 60);
    rockPull(30, 0, rocks, rock, out);
    expect(out).toEqual({ x: 0, y: 0 });
    rockPull(240, 0, rocks, rock, out);
    expect(out).toEqual({ x: 0, y: 0 });
  });

  it('is stronger for a bigger planet at the same surface distance', () => {
    rockPull(50, 0, onePlanet(0, 0, 40), rock, out);
    const small = Math.abs(out.x);
    rockPull(100, 0, onePlanet(0, 0, 90), rock, out);
    expect(Math.abs(out.x)).toBeGreaterThan(small);
  });

  it('WLD-41: even the largest planet pulls less than a spark can turn', () => {
    const tuning = createTuning();
    const largest = tuning.field.minRadius + tuning.field.radiusRange;
    rockPull(largest + 0.01, 0, onePlanet(0, 0, largest), rock, out);
    expect(Math.abs(out.x)).toBeLessThan(tuning.avoid.agility);
  });

  it('reads rock.pull live: 0 is no pull', () => {
    const tuning = createTuning();
    setTuningValue(tuning, 'rock.pull', 0);
    rockPull(120, 0, onePlanet(0, 0, 60), tuning.rock, out);
    expect(out).toEqual({ x: 0, y: 0 });
  });
});

describe('PH1.10 DEC-0044: touching a planet', () => {
  const rock = createTuning().rock;

  it('puts a spark back on the surface and bounces it: 0.35 back, then 0.7 of it all kept', () => {
    const rocks = onePlanet(0, 0, 50);
    const posX = new Float32Array([-51]);
    const posY = new Float32Array([0]);
    const velX = new Float32Array([200]);
    const velY = new Float32Array([30]);
    const touch = touchRocks(posX, posY, velX, velY, 0, rocks, rock, { rock: -1, speed: 0 });
    expect(touch).toEqual({ rock: 0, speed: 200 });
    expect(at(posX, 0)).toBeCloseTo(-52, 5);
    expect(at(velX, 0)).toBeCloseTo(-200 * 0.35 * 0.7, 3);
    expect(at(velY, 0)).toBeCloseTo(30 * 0.7, 3);
  });

  it('a spark on the surface moving away is not a touch', () => {
    const posX = new Float32Array([-51]);
    const posY = new Float32Array([0]);
    const velX = new Float32Array([-10]);
    const velY = new Float32Array([0]);
    const rocks = onePlanet(0, 0, 50);
    const touch = touchRocks(posX, posY, velX, velY, 0, rocks, rock, { rock: -1, speed: 0 });
    expect(touch.rock).toBe(-1);
    expect(at(velX, 0)).toBe(-10);
  });

  it('knows how long until a spark going straight touches one', () => {
    const rocks = onePlanet(100, 0, 40);
    expect(timeToContact(0, 0, 58, 0, rocks, 2)).toBeCloseTo(1, 9);
    expect(timeToContact(0, 0, -58, 0, rocks, 2)).toBe(Infinity);
    expect(timeToContact(0, 0, 0, 58, rocks, 2)).toBe(Infinity);
    expect(timeToContact(60, 0, 1, 0, rocks, 2)).toBe(0);
  });

  it('Integrate says so with a Contact event: spark, planet and speed into it', () => {
    const tuning = instantEngine(createTuning());
    const sim = createSim({ tuning, checks: true });
    const contacts = sim.createEventReader([EventType.Contact]);
    // Straight at the start planet's centre, at the safe speed: the leader in Lead doesn't avoid.
    const angle = Math.atan2(150, -150);
    sim.step([{ t: 'thrust', tick: 0, angle, strength: 75 / tuning.lead.thrust }]);
    let first: { spark: number; rock: number; speed: number } | undefined;
    for (let i = 0; i < 4 * HZ && !first; i++) {
      sim.step();
      contacts.open();
      while (contacts.next()) {
        if (contacts.sparkId === 0) {
          first = { spark: 0, rock: contacts.rockId, speed: contacts.value };
        }
      }
    }
    expect(first?.rock).toBe(START_PLANET_ID);
    // At 75 px/s plus what the planet's pull added on the way in.
    expect(first?.speed).toBeGreaterThan(75);
    expect(first?.speed).toBeLessThan(110);
  });
});

describe('PH1.10 CTL-15, DEC-0044: sending past and to planets', () => {
  it('goes straight when nothing is in the way', () => {
    const out = { x: 0, y: 0 };
    routeAround(0, 0, 500, 0, onePlanet(250, 200, 50), 24, out);
    expect(out).toEqual({ x: 500, y: 0 });
  });

  it('aims past a planet in the way, along its tangent, on the side the line leans to', () => {
    const out = { x: 0, y: 0 };
    // The planet is a little above the line (screen y is down), so it goes round below.
    routeAround(0, 0, 500, 0, onePlanet(250, -10, 50), 24, out);
    expect(Math.hypot(out.x, out.y)).toBeCloseTo(500, 6);
    const angle = Math.atan2(out.y, out.x);
    const tangent = Math.asin(74 / Math.hypot(250, 10)) - Math.atan2(10, 250);
    expect(angle).toBeCloseTo(tangent, 9);
  });

  it('a send to a planet stops beside it, send.planetClearance from its surface', () => {
    const out = { x: 0, y: 0 };
    clearOfRocks(110, 0, onePlanet(100, 0, 40), 80, out);
    expect(out).toEqual({ x: 220, y: 0 });
    const tuning = createTuning();
    const sim = createSim({ tuning, checks: true });
    sim.step([{ t: 'send', tick: 0, x: -150, y: 160 }]);
    const order = sim.queries.getOrder(createOrderSummary());
    expect(Math.hypot(order.x + 150, order.y - 150)).toBeCloseTo(52 + 80, 3);
  });
});

describe('PH1.10 FLK-22: flocking fades near planets', () => {
  it('a spark touching a planet gets no flocking', () => {
    const tuning = createTuning();
    const state = createState({ sparks: 30, seed: 5, startRadius: 30, startX: -150 });
    // Spark 1 sits on the start planet's top, moving into it.
    state.posX[1] = -150;
    state.posY[1] = 150 - 53;
    state.velY[1] = 40;
    const sim = createSim({ tuning, state, checks: true });
    sim.step();
    expect(at(state.flockX, 1)).toBe(0);
    expect(at(state.flockY, 1)).toBe(0);
  });
});

describe('PH1.10 UI-003: the heading line with planets', () => {
  function flyAt(angle: number, speed: number) {
    // The engine spends pushes at once, so the leader is at `speed` straight away (DEC-0046).
    const tuning = instantEngine(createTuning());
    const sim = createSim({ tuning, checks: true });
    const run = (n: number, commands: Command[] = []) => {
      for (let i = 0; i < n; i++) {
        sim.step(i === 0 ? commands.map((c) => ({ ...c, tick: sim.queries.getTick() })) : []);
      }
    };
    // Full pushes, then what is left: each push adds lead.thrust (CTL-14).
    for (let left = speed; left > 0; left -= tuning.lead.thrust) {
      run(1, [{ t: 'thrust', tick: 0, angle, strength: Math.min(1, left / tuning.lead.thrust) }]);
    }
    return { sim, run, tuning };
  }

  it('bends with the pull and is exactly where the leader goes, to where it hits', () => {
    // Past the start planet's edge, close enough to be pulled.
    const { sim, run } = flyAt(Math.atan2(150 - 60, -150), 140);
    run(10);
    const path = createHeadingPath(4, HZ);
    sim.queries.headingPath(path);
    const { posX, posY } = sim.queries.getSparkArrays();
    for (let k = 0; k < path.count; k++) {
      run(1);
      expect([posX[0], posY[0]]).toEqual([path.x[k], path.y[k]]);
    }
  });

  it('ends on the planet, with how fast it would hit', () => {
    const { sim, run, tuning } = flyAt(Math.atan2(150, -150), 420);
    run(2);
    const path = createHeadingPath(4, HZ);
    sim.queries.headingPath(path);
    expect(path.hit).toBe(true);
    expect(path.count).toBeLessThan(Math.round(tuning.lead.headingHorizon * HZ));
    // Faster than the hard limit: the cross shows red.
    expect(path.hitSpeed).toBeGreaterThan(tuning.impact.hard);
    const end = path.count - 1;
    expect(Math.hypot(at(path.x, end) + 150, at(path.y, end) - 150)).toBeCloseTo(54, 0);
    // And the leader does hit there, then.
    const contacts = sim.createEventReader([EventType.Contact]);
    let hitAt = -1;
    for (let k = 0; k < path.count && hitAt < 0; k++) {
      run(1);
      contacts.open();
      while (contacts.next()) if (contacts.sparkId === 0) hitAt = k;
    }
    expect(hitAt).toBe(end);
  });

  it('in Send it is the sent leader going round planets, step for step', () => {
    const { sim, run } = flyAt(0, 0);
    run(1, [{ t: 'send', tick: 0, x: -300, y: 300 }]);
    run(30);
    const path = createHeadingPath(4, HZ);
    sim.queries.headingPath(path);
    expect(path.hit).toBe(false);
    const { posX, posY } = sim.queries.getSparkArrays();
    for (let k = 0; k < path.count; k++) {
      run(1);
      expect([posX[0], posY[0]]).toEqual([path.x[k], path.y[k]]);
    }
  });
});

describe('PH1.10 SIM-02: determinism with planets', () => {
  it('the same commands give the same flight through the field', () => {
    const trip = () => {
      const sim = createSim({ tuning: createTuning(), checks: true });
      sim.step([{ t: 'thrust', tick: 0, angle: 2.1, strength: 1 }]);
      for (let i = 0; i < 3 * HZ; i++) sim.step();
      sim.step([{ t: 'send', tick: sim.queries.getTick(), x: 400, y: -500 }]);
      for (let i = 0; i < 3 * HZ; i++) sim.step();
      const { posX, posY, velX, velY } = sim.queries.getSparkArrays();
      return [posX, posY, velX, velY].map((a) => Array.from(a));
    };
    expect(trip()).toEqual(trip());
  });

  it('a new world still starts clear: no spark touches anything at rest', () => {
    const sim = createSim({ tuning: createTuning(), checks: true });
    const contacts = sim.createEventReader([EventType.Contact]);
    let touches = 0;
    for (let i = 0; i < 3 * HZ; i++) {
      sim.step();
      contacts.open();
      while (contacts.next()) touches++;
    }
    expect(touches).toBe(0);
    expect(sim.queries.getLeader(createLeaderSummary()).speed).toBe(0);
  });
});
