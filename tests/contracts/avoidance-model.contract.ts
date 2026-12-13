import { expect, it } from 'vitest';
import { createTuning, type Tuning } from '../../src/config/tuning';
import { instantEngine } from '../support/space';
import { setTuningValue } from '../../src/config/tuning-paths';
import type { AvoidanceModel } from '../../src/sim/avoidance/model';
import { AVOIDANCE_MODELS, createAvoidance } from '../../src/sim/avoidance/system';
import { moveSpark, steeringBudget, type Vec } from '../../src/sim/motion';
import { createRockList, rockPull, touchRocks, type RockList } from '../../src/sim/rocks';
import { createSim, EventType, createLeaderSummary, createOrderSummary } from '../../src/sim';
import { gameSystems } from '../../src/sim/pipeline';
import { createState } from '../../src/sim/state';
import { at } from '../support/arrays';
import { contractSuite } from './harness';

/**
 * Every avoidance model keeps FLK-82 and FLK-83 (MOD-04): it turns a spark away from planets
 * ahead, never harder than its agility, and below the safe speed it never fails. Adding a model
 * to `AVOIDANCE_MODELS` runs it through these checks, alone and in the game's pipeline.
 */
const implementations = Object.fromEntries(
  Object.values(AVOIDANCE_MODELS).map((m): [string, () => AvoidanceModel] => [m.id, () => m]),
);

const HZ = 120;
/** A touch slower than this is a brush, not a hit: a tenth of the safe speed or less. */
const CRAWL = 7.5;

function onePlanet(x: number, y: number, r: number): RockList {
  const rocks = createRockList();
  rocks.x[0] = x;
  rocks.y[0] = y;
  rocks.r[0] = r;
  rocks.count = 1;
  return rocks;
}

/**
 * One spark flying right at `speed` towards a planet `offset` px off its line, wanting to keep
 * its course and speed (steering towards that velocity, within what avoidance leaves of its
 * agility), with planet pull on: as a follower or a sent leader passing a planet. Returns the
 * fastest it ever went into the surface (0: it never touched).
 */
function pass(model: AvoidanceModel, tuning: Tuning, r: number, offset: number, speed: number) {
  return fly(model, tuning, onePlanet(300, offset, r), speed).worst;
}

/**
 * As `pass`, through any `rocks`, starting `startY` off the line. Returns the fastest touch,
 * the closest it came to any surface, its slowest speed and where it ended.
 */
function fly(model: AvoidanceModel, tuning: Tuning, rocks: RockList, speed: number, startY = 0) {
  const posX = new Float32Array([0]);
  const posY = new Float32Array([startY]);
  const velX = new Float32Array([speed]);
  const velY = new Float32Array([0]);
  const avoid: Vec = { x: 0, y: 0 };
  const pull: Vec = { x: 0, y: 0 };
  const touch = { rock: -1, speed: 0 };
  const dt = 1 / HZ;
  let worst = 0;
  let closest = Infinity;
  let slowest = Infinity;
  for (let k = 0; k < 12 * HZ; k++) {
    const x = at(posX, 0);
    const y = at(posY, 0);
    const vx = at(velX, 0);
    const vy = at(velY, 0);
    model.steer(x, y, vx, vy, rocks, tuning.avoid, avoid);
    const budget = steeringBudget(tuning.avoid.agility, avoid.x, avoid.y);
    let sx = (speed - vx) * tuning.follow.response;
    let sy = (0 - vy) * tuning.follow.response;
    const s = Math.hypot(sx, sy);
    if (s > budget) {
      sx *= budget / s;
      sy *= budget / s;
    }
    rockPull(x, y, rocks, tuning.rock, pull);
    moveSpark(posX, posY, velX, velY, 0, sx + avoid.x + pull.x, sy + avoid.y + pull.y, 1e9, dt);
    touchRocks(posX, posY, velX, velY, 0, rocks, tuning.rock, touch);
    if (touch.rock >= 0) worst = Math.max(worst, touch.speed);
    for (let j = 0; j < rocks.count; j++) {
      const d = Math.hypot(at(posX, 0) - at(rocks.x, j), at(posY, 0) - at(rocks.y, j));
      closest = Math.min(closest, d - at(rocks.r, j));
    }
    slowest = Math.min(slowest, Math.hypot(at(velX, 0), at(velY, 0)));
  }
  return { worst, closest, slowest, endX: at(posX, 0) };
}

/** Two planets of radius `r` either side of the line at x = 300, `gap` px apart. */
function twoPlanets(r: number, gap: number): RockList {
  const rocks = createRockList();
  for (const [k, side] of [
    [0, -1],
    [1, 1],
  ] as const) {
    rocks.x[k] = 300;
    rocks.y[k] = side * (r + gap / 2);
    rocks.r[k] = r;
  }
  rocks.count = 2;
  return rocks;
}

/** The planet sizes the field makes, smallest to largest. */
function radii(tuning: Tuning): number[] {
  const { minRadius, radiusRange } = tuning.field;
  return [0, 0.25, 0.5, 0.75, 1].map((share) => minRadius + share * radiusRange);
}

contractSuite('AvoidanceModel', implementations, (make) => {
  it('FLK-82: with nothing ahead it does nothing', () => {
    const tuning = createTuning();
    const out = { x: 1, y: 1 };
    make().steer(0, 0, 75, 0, createRockList(), tuning.avoid, out);
    expect(out).toEqual({ x: 0, y: 0 });
    // A planet behind, or well off to the side, is not ahead.
    make().steer(0, 0, 75, 0, onePlanet(-120, 0, 40), tuning.avoid, out);
    expect(out).toEqual({ x: 0, y: 0 });
    make().steer(0, 0, 75, 0, onePlanet(60, 200, 40), tuning.avoid, out);
    expect(out).toEqual({ x: 0, y: 0 });
  });

  it('FLK-82: turns away from a planet ahead, to the side it is not on', () => {
    const tuning = createTuning();
    const out = { x: 0, y: 0 };
    // Planet ahead and a little below the path (screen y is down): turn up.
    make().steer(0, 0, 75, 0, onePlanet(80, 20, 40), tuning.avoid, out);
    expect(out.y).toBeLessThan(0);
    make().steer(0, 0, 75, 0, onePlanet(80, -20, 40), tuning.avoid, out);
    expect(out.y).toBeGreaterThan(0);
  });

  it('FLK-82: looks farther the faster it goes, up to avoid.lookAhead', () => {
    const tuning = createTuning();
    const out = { x: 0, y: 0 };
    const far = onePlanet(120, 0, 30);
    make().steer(0, 0, 20, 0, far, tuning.avoid, out);
    expect(Math.hypot(out.x, out.y)).toBe(0);
    make().steer(0, 0, 200, 0, far, tuning.avoid, out);
    expect(Math.hypot(out.x, out.y)).toBeGreaterThan(0);
  });

  it('FLK-82: never turns harder than avoid.agility, and not at all below avoid.minSpeed', () => {
    const tuning = createTuning();
    const out = { x: 0, y: 0 };
    for (const speed of [10, 75, 200, 420]) {
      for (const offset of [-50, -10, 0, 10, 50]) {
        make().steer(0, 0, speed, 0, onePlanet(40, offset, 60), tuning.avoid, out);
        expect(Math.hypot(out.x, out.y)).toBeLessThanOrEqual(tuning.avoid.agility * (1 + 1e-9));
      }
    }
    make().steer(0, 0, tuning.avoid.minSpeed * 0.9, 0, onePlanet(40, 0, 60), tuning.avoid, out);
    expect(out).toEqual({ x: 0, y: 0 });
  });

  it('FLK-83: below the safe speed a spark passing any planet never hits it', () => {
    const tuning = createTuning();
    const safe = tuning.send.safeSpeed;
    const still = createTuning();
    setTuningValue(still, 'rock.pull', 0);
    for (const r of radii(tuning)) {
      for (const share of [-0.9, -0.5, -0.1, 0, 0.1, 0.5, 0.9]) {
        for (const speed of [safe * 0.4, safe * 0.7, safe]) {
          const name = `r ${r} offset ${share} speed ${speed}`;
          // Without pull it never touches. With it, a big planet can draw a spark that is
          // turning away onto its surface at a crawl, never faster (DEC-0044).
          expect(pass(make(), still, r, share * r, speed), name).toBe(0);
          expect(pass(make(), tuning, r, share * r, speed), name).toBeLessThan(CRAWL);
        }
      }
    }
  });

  it('FLK-82, DEC-0057: passes a lone planet about avoid.clearance from its surface', () => {
    const tuning = createTuning();
    setTuningValue(tuning, 'rock.pull', 0);
    const { clearance } = tuning.avoid;
    for (const r of radii(tuning)) {
      for (const share of [-0.5, -0.1, 0.1, 0.5]) {
        const { closest } = fly(
          make(),
          tuning,
          onePlanet(300, share * r, r),
          tuning.send.safeSpeed,
        );
        expect(closest, `r ${r} offset ${share}`).toBeGreaterThan(clearance * 0.9);
      }
    }
  });

  it('FLK-83, DEC-0057: threads a gap too narrow for the clearance down the middle, without stalling', () => {
    const tuning = createTuning();
    const safe = tuning.send.safeSpeed;
    // The field keeps planets at least field.gap apart; that and a little more.
    for (const gap of [tuning.field.gap, tuning.avoid.clearance * 2]) {
      for (const startY of [-gap / 4, 0, gap / 4]) {
        const run = fly(make(), tuning, twoPlanets(60, gap), safe, startY);
        const name = `gap ${gap} from ${startY}`;
        expect(run.worst, name).toBe(0);
        expect(run.slowest, name).toBeGreaterThan(safe * 0.5);
        expect(run.endX, name).toBeGreaterThan(600);
      }
    }
  });

  it('FLK-83: well above the safe speed it can fail', () => {
    const tuning = createTuning();
    const largest = tuning.field.minRadius + tuning.field.radiusRange;
    expect(pass(make(), tuning, largest, 0, tuning.lead.topSpeed)).toBeGreaterThan(
      tuning.impact.soft,
    );
  });

  it('FLK-83, CTL-15: a group sent across the field arrives, the leader never touches a planet and no follower hits one', () => {
    const tuning = createTuning();
    let followerTouches = 0;
    let fastest = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const state = createState({ sparks: 100, seed, startRadius: 60, startX: -30 });
      const sim = createSim({
        tuning,
        state,
        checks: false,
        systems: gameSystems({ avoidance: createAvoidance(make()) }),
      });
      const contacts = sim.createEventReader([EventType.Contact]);
      for (let leg = 0; leg < 3; leg++) {
        const from = sim.queries.getLeader(createLeaderSummary());
        const angle = seed * 7 + leg * 2.3;
        const x = from.x + Math.cos(angle) * 1200;
        const y = from.y + Math.sin(angle) * 1200;
        sim.step([{ t: 'send', tick: sim.queries.getTick(), x, y }]);
        for (let i = 0; i < 22 * HZ; i++) {
          sim.step();
          contacts.open();
          while (contacts.next()) {
            expect(contacts.sparkId, `seed ${seed} leg ${leg}: the leader touched`).not.toBe(0);
            followerTouches++;
            fastest = Math.max(fastest, contacts.value);
          }
        }
        expect(sim.queries.getOrder(createOrderSummary()).arrived, `seed ${seed} leg ${leg}`).toBe(
          true,
        );
      }
    }
    // A follower can brush a big planet's surface at a crawl while its pull drags it in; it
    // never hits one: far below the speed where a hit hurts (impact.soft), and rarely.
    expect(fastest).toBeLessThan(tuning.send.safeSpeed / 3);
    expect(followerTouches / (12 * 22 * HZ * 99)).toBeLessThan(0.001);
  });

  it('FLK-83: in Lead at the safe speed the followers never hit hard; rushing, they do', () => {
    const hits = (speed: number) => {
      // The engine spends pushes at once, so the flock flies at `speed` (DEC-0046).
      const tuning = instantEngine(createTuning());
      let hard = 0;
      for (let seed = 1; seed <= 8; seed++) {
        const state = createState({ sparks: 100, seed, startRadius: 60, startX: -30 });
        const sim = createSim({
          tuning,
          state,
          checks: false,
          systems: gameSystems({ avoidance: createAvoidance(make()) }),
        });
        const contacts = sim.createEventReader([EventType.Contact]);
        const angle = seed * 1.7;
        for (let left = speed; left > 0; left -= tuning.lead.thrust) {
          const strength = Math.min(1, left / tuning.lead.thrust);
          sim.step([{ t: 'thrust', tick: sim.queries.getTick(), angle, strength }]);
        }
        for (let i = 0; i < 10 * HZ; i++) {
          sim.step();
          contacts.open();
          while (contacts.next()) {
            if (contacts.sparkId !== 0 && contacts.value > tuning.impact.soft) hard++;
          }
        }
      }
      return hard;
    };
    expect(hits(createTuning().send.safeSpeed)).toBe(0);
    expect(hits(createTuning().lead.topSpeed)).toBeGreaterThan(0);
  });
});
