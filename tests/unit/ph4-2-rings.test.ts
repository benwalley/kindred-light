import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createTuning, type Tuning } from '../../src/config/tuning';
import { setTuningValue } from '../../src/config/tuning-paths';
import { createSim } from '../../src/sim';
import { gameSystems } from '../../src/sim/pipeline';
import {
  PLANET_RINGS,
  RING_HUES,
  RING_LOOK0,
  RingsField,
  ROCK_LOOK,
} from '../../src/sim/rings-field';
import {
  createRockList,
  HEARTH_ID,
  RockField,
  START_PLANET_ID,
  type RockList,
} from '../../src/sim/rocks';

/** Everything in a square `half` px round (`x`, `y`). */
function gather(
  seed: number,
  field: Tuning['field'],
  x: number,
  y: number,
  half: number,
): RockList {
  return new RockField().gather(
    seed,
    field,
    x - half,
    y - half,
    x + half,
    y + half,
    0,
    0,
    createRockList(),
  );
}

interface Body {
  x: number;
  y: number;
  r: number;
  id: number;
  look: number;
}
function bodies(list: RockList): Body[] {
  const out: Body[] = [];
  for (let k = 0; k < list.count; k++) {
    out.push({
      x: list.x[k] ?? 0,
      y: list.y[k] ?? 0,
      r: list.r[k] ?? 0,
      id: list.id[k] ?? 0,
      look: list.look[k] ?? 0,
    });
  }
  return out;
}
const isPlanet = (b: Body) => b.look >= RING_LOOK0 && b.look < ROCK_LOOK;
const isRock = (b: Body) => b.look === ROCK_LOOK;
const ringOf = (b: Body) => Math.floor((b.look - RING_LOOK0) / RING_HUES);
const dist = (b: Body) => Math.sqrt(b.x * b.x + b.y * b.y);

describe('PH4.2 GEN-01: the rings come from the seed (DEC-0111, UI-016 rev 2)', () => {
  const tuning = createTuning();
  const field = tuning.field;
  const screen = field.screen;
  /** Rings 1 to 3 and a little past: 16 screens round home. */
  const world = bodies(gather(11, field, 0, 0, 16 * screen));
  const planets = world.filter(isPlanet);
  const rocks = world.filter(isRock);

  it('is the game default: layout 1', () => {
    expect(field.layout).toBe(1);
  });

  it('is the same for the same seed, in any order of gathering, and different for another', () => {
    // Gathered in four quarters instead of at once, by a fresh field: the same bodies.
    const quarters = new RockField();
    const half = 16 * screen;
    const parts: Body[] = [];
    for (const [x0, y0] of [
      [-half, -half],
      [0, -half],
      [-half, 0],
      [0, 0],
    ] as const) {
      parts.push(
        ...bodies(quarters.gather(11, field, x0, y0, x0 + half, y0 + half, 0, 0, createRockList())),
      );
    }
    const key = (b: Body) => `${b.id}:${b.x}:${b.y}:${b.r}:${b.look}`;
    expect(new Set(parts.map(key))).toEqual(new Set(world.map(key)));
    const other = bodies(gather(12, field, 0, 0, 16 * screen)).filter(isPlanet);
    expect(other.map((b) => b.x)).not.toEqual(planets.map((b) => b.x));
  });

  it('DEC-0110: nothing but the start planet and the hearth lies within homeClear of home', () => {
    const near = world.filter((b) => dist(b) < field.homeClear * screen);
    expect(near.map((b) => b.id).sort()).toEqual([START_PLANET_ID, HEARTH_ID].sort());
    for (const p of [...planets, ...rocks])
      expect(dist(p)).toBeGreaterThan(field.homeClear * screen + p.r - 1e-6);
  });

  it('DEC-0111: planets are few and far apart, with rare small groups', () => {
    // Rings 1 to 3 cover about 700 square screens: about one planet per 3.6² (more in groups).
    const area = Math.PI * 15 ** 2;
    expect(planets.length).toBeGreaterThan((area / field.spacing ** 2) * 0.4);
    expect(planets.length).toBeLessThan((area / field.spacing ** 2) * 1.3);
    // Each planet's nearest neighbour: most are screens away, a few close by (their group).
    const nearest = planets.map((p) =>
      Math.min(...planets.filter((q) => q !== p).map((q) => Math.hypot(p.x - q.x, p.y - q.y))),
    );
    const close = nearest.filter((d) => d < screen).length;
    expect(close).toBeGreaterThan(0);
    expect(close / planets.length).toBeLessThan(0.35);
    const sorted = [...nearest].sort((a, b) => a - b);
    expect(sorted[Math.floor(sorted.length / 2)] ?? 0).toBeGreaterThan(1.5 * screen);
    for (const p of planets) {
      for (const q of planets) {
        if (p === q) continue;
        expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(p.r + q.r);
      }
    }
  });

  it('GEN-03: each ring has its own sizes and colours, growing outward, mixing only over the band', () => {
    const half = (field.band * screen) / 2;
    const sizes = [
      [field.ring1MinRadius, field.ring1RadiusRange],
      [field.ring2MinRadius, field.ring2RadiusRange],
      [field.ring3MinRadius, field.ring3RadiusRange],
    ];
    const seen = new Set<number>();
    for (const p of planets) {
      const ring = ringOf(p);
      seen.add(ring);
      const d = dist(p);
      // Companions may lie a little past their planet's ring; give them their reach.
      const slack = half + 1500;
      if (ring === 0) expect(d).toBeLessThan(3 * screen + slack);
      if (ring === 1) {
        expect(d).toBeGreaterThan(3 * screen - slack);
        expect(d).toBeLessThan(8 * screen + slack);
      }
      if (ring === 2) expect(d).toBeGreaterThan(8 * screen - slack);
      const [minR = 0, rangeR = 0] = sizes[ring] ?? [];
      // Companions are smaller than their planet.
      expect(p.r).toBeLessThanOrEqual(minR + rangeR + 1e-9);
    }
    expect([...seen].sort()).toEqual([0, 1, 2].slice(0, PLANET_RINGS));
    const mean = (ring: number) => {
      const rs = planets.filter((p) => ringOf(p) === ring).map((p) => p.r);
      return rs.reduce((a, b) => a + b, 0) / rs.length;
    };
    expect(mean(0)).toBeLessThan(mean(1));
    expect(mean(1)).toBeLessThan(mean(2));
    expect(RingsField.ringPick(field, 3 * screen - half - 1, 0.99)).toBe(0);
    expect(RingsField.ringPick(field, 3 * screen + half + 1, 0)).toBe(1);
    expect(RingsField.ringPick(field, 3 * screen, 0.2)).toBe(1);
    expect(RingsField.ringPick(field, 3 * screen, 0.8)).toBe(0);
    expect(RingsField.ringPick(field, 1e7, 0)).toBe(PLANET_RINGS - 1);
  });

  it('DEC-0110: rock fields lie between planets, clear of them, rocks bigger farther out', () => {
    expect(rocks.length).toBeGreaterThan(50);
    for (const rock of rocks) {
      for (const p of planets) {
        expect(Math.hypot(rock.x - p.x, rock.y - p.y)).toBeGreaterThan(
          p.r + rock.r + field.rockFieldClear - 1,
        );
      }
    }
    const inner = rocks.filter((r) => dist(r) < 3 * screen);
    const outer = rocks.filter((r) => dist(r) > 9 * screen);
    const most = field.rockMinRadius + field.rockRadiusRange;
    for (const r of inner) expect(r.r).toBeLessThanOrEqual(most + 1e-9);
    if (outer.length > 0) {
      expect(Math.max(...outer.map((r) => r.r))).toBeLessThanOrEqual(
        most * field.rockGrowRing3 + 1e-9,
      );
    }
  });

  it('IDs are unique', () => {
    expect(new Set(world.map((b) => b.id)).size).toBe(world.length);
  });

  it('can be switched back to the test field (layout 0) or emptied', () => {
    const test = createTuning();
    setTuningValue(test, 'field.layout', 0);
    const tiles = bodies(gather(11, test.field, 0, 0, 3000));
    expect(tiles.some((b) => b.look < 3)).toBe(true);
    expect(tiles.some((b) => b.look >= RING_LOOK0)).toBe(false);
    const empty = createTuning();
    setTuningValue(empty, 'field.planetChance', 0);
    setTuningValue(empty, 'field.rockFieldChance', 0);
    expect(
      bodies(gather(11, empty.field, 0, 0, 16 * screen)).filter((b) => b.look >= RING_LOOK0),
    ).toEqual([]);
  });
});

describe('PH4.2 DEC-0079: the rings scale to a huge world', () => {
  it('works the same a million px out, and a small gather there costs about what one at home does', () => {
    const field = createTuning().field;
    const far = bodies(gather(5, field, 1e6, -2e6, 20000));
    expect(far.filter(isPlanet).every((b) => ringOf(b) === PLANET_RINGS - 1)).toBe(true);
    expect(far.filter(isPlanet).length).toBeGreaterThan(5);
    const rocks = new RockField();
    const out = createRockList(256);
    const time = (x: number, y: number) => {
      rocks.gather(5, field, x - 900, y - 900, x + 900, y + 900, 0, 0, out); // warm the cells
      const t0 = performance.now();
      for (let i = 0; i < 2000; i++)
        rocks.gather(5, field, x - 900, y - 900, x + 900, y + 900, 0, 0, out);
      return performance.now() - t0;
    };
    const home = time(4000, 0);
    const away = time(3e6, 1e6);
    expect(away).toBeLessThan(home * 4 + 20);
  });

  it('SIM-03: generation uses no trigonometry, so every engine makes the same world', () => {
    const source = readFileSync('src/sim/rings-field.ts', 'utf8');
    expect(source).not.toMatch(/Math\.(sin|cos|tan|atan2?|exp|log|pow|hypot)\b/);
  });

  it('MOD-11: the systems that gather planets list the ring content they read', () => {
    const tuning = createTuning();
    const sim = createSim({ tuning, sparks: 20, seed: 3, checks: true });
    for (let i = 0; i < 60; i++) sim.step();
    for (const name of ['field', 'groups', 'inputApply', 'motes']) {
      const system = gameSystems().find((s) => s.contract.name === name);
      expect(system?.contract.content).toEqual(['rings.order', 'rings.toScreens']);
    }
  });
});
