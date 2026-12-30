import { describe, expect, it } from 'vitest';
import { createTuning, type Tuning } from '../../src/config/tuning';
import { setTuningValue } from '../../src/config/tuning-paths';
import { createBeaconList, createRockList, createSim, EventType } from '../../src/sim';
import { beaconId, BeaconSites, cellPx, litAt } from '../../src/sim/beacons/sites';
import { places } from '../../src/sim/healing/model';
import { IdSet } from '../../src/sim/motes/taken';
import { CHUNK, EDGE, ExploredMap } from '../../src/sim/sight/explored';
import { SIGHT_RAMP } from '../../src/sim/sight/system';
import { RockField } from '../../src/sim/rocks';
import type { createState } from '../../src/sim/state';

/**
 * PH4.3 (WLD-10 to WLD-17, DEC-0114 to DEC-0116, DEC-0118): beacons placed from the seed, fed
 * from a group's sparks while its leader stops beside one (DEC-0132), lit for good at their cost, healing in their light;
 * and the map of where you have been, which only grows.
 */

type State = ReturnType<typeof createState>;
const SEED = 20261228;

function world(setup: (t: Tuning) => void = () => {}, sparks = 1) {
  const tuning = createTuning();
  setup(tuning);
  const sim = createSim({ tuning, sparks, seed: SEED, checks: true });
  const state = sim.queries.getSparkArrays() as unknown as State;
  const reader = sim.createEventReader([EventType.BeaconFed, EventType.BeaconLit]);
  /** Every `BeaconFed` and `BeaconLit` so far: type, beacon and value. */
  const events: [number, number, number][] = [];
  const run = (seconds: number) => {
    for (let k = 0; k < Math.round(seconds * tuning.sim.hz); k++) {
      sim.step();
      reader.open();
      while (reader.next()) events.push([reader.type, reader.rockId, reader.value]);
    }
  };
  const sites = new BeaconSites();
  /** Cell `cx`, `cy`'s beacon. */
  const site = (cx: number, cy: number) => ({
    ...sites.site(SEED, tuning.beacons, tuning.field, cx, cy),
  });
  /** Puts spark 0 (the first group's leader), at rest, at (`x`, `y`): only tests write the state. */
  const park = (x: number, y: number, speed = 0) => {
    state.posX[0] = x;
    state.posY[0] = y;
    state.velX[0] = speed;
    state.velY[0] = 0;
  };
  return { tuning, sim, state, run, site, park, events };
}

describe('PH4.3 WLD-10: where beacons are', () => {
  it('SIM-06: the same seed places the same beacons; another seed moves them', () => {
    const t = createTuning();
    const a = new BeaconSites().site(SEED, t.beacons, t.field, 2, -1);
    const ax = a.x;
    const b = new BeaconSites().site(SEED, t.beacons, t.field, 2, -1);
    expect(b.x).toBe(ax);
    const c = new BeaconSites().site(SEED + 1, t.beacons, t.field, 2, -1);
    expect(c.x).not.toBe(ax);
  });

  it('one a cell, in its middle half, none in home’s cell', () => {
    const t = createTuning();
    const sites = new BeaconSites();
    const size = cellPx(t.beacons, t.field);
    expect(sites.site(SEED, t.beacons, t.field, 0, 0).real).toBe(false);
    for (let cy = -4; cy <= 4; cy++) {
      for (let cx = -4; cx <= 4; cx++) {
        if (cx === 0 && cy === 0) continue;
        const s = sites.site(SEED, t.beacons, t.field, cx, cy);
        expect(s.real).toBe(true);
        expect(s.id).toBe(beaconId(cx, cy));
        expect(Math.abs(s.x / size - cx)).toBeLessThanOrEqual(0.25);
        expect(Math.abs(s.y / size - cy)).toBeLessThanOrEqual(0.25);
      }
    }
  });

  it('clear of planets and rocks by beacons.clear, nearly always', () => {
    const t = createTuning();
    const sites = new BeaconSites();
    const rocks = createRockList();
    const field = new RockField();
    let clear = 0;
    let total = 0;
    for (let cy = -5; cy <= 5; cy++) {
      for (let cx = -5; cx <= 5; cx++) {
        if (cx === 0 && cy === 0) continue;
        const s = sites.site(SEED, t.beacons, t.field, cx, cy);
        const r = t.beacons.clear;
        field.gather(SEED, t.field, s.x - r, s.y - r, s.x + r, s.y + r, r, 0, rocks);
        let ok = true;
        for (let k = 0; k < rocks.count; k++) {
          const d = Math.hypot((rocks.x[k] ?? 0) - s.x, (rocks.y[k] ?? 0) - s.y);
          if (d < (rocks.r[k] ?? 0) + r - 1e-6) ok = false;
        }
        total++;
        if (ok) clear++;
      }
    }
    expect(clear / total).toBeGreaterThan(0.95);
  });

  it('the first beacon, nearest home, starts half full', () => {
    const { sim, tuning } = world();
    const size = cellPx(tuning.beacons, tuning.field);
    const list = sim.queries.getBeacons(
      -size * 1.5,
      -size * 1.5,
      size * 1.5,
      size * 1.5,
      createBeaconList(),
    );
    const fills = Array.from(list.fill.subarray(0, list.count));
    expect(fills.filter((f) => f === tuning.beacons.firstFill)).toHaveLength(1);
    expect(fills.filter((f) => f === 0)).toHaveLength(list.count - 1);
  });
});

describe('PH4.3 WLD-10, LGT-15, DEC-0132: a group feeds a beacon from its sparks', () => {
  const LIMIT = 1000;
  /**
   * The first beacon, and a group of `sparks` sparks whose leader is parked beside it, each spark
   * holding `LIMIT` light (`light.limit` raised so a few sparks hold plenty).
   */
  function besideFirst(sparks = 13) {
    const w = world((t) => {
      setTuningValue(t, 'light.limit', LIMIT);
      // No loose motes, so the sparks' light changes only by feeding.
      setTuningValue(t, 'motes.driftChance', 0);
      setTuningValue(t, 'motes.loneChance', 0);
    }, sparks);
    expect(w.state.groups.leader[0]).toBe(0);
    const size = cellPx(w.tuning.beacons, w.tuning.field);
    const list = w.sim.queries.getBeacons(
      -size * 1.5,
      -size * 1.5,
      size * 1.5,
      size * 1.5,
      createBeaconList(),
    );
    let k = 0;
    while ((list.fill[k] ?? 0) === 0) k++;
    const id = list.id[k] ?? 0;
    const bx = list.x[k] ?? 0;
    const by = list.y[k] ?? 0;
    w.park(bx + 100, by);
    // The rest of the group round its leader, so none is left behind (FLK-14).
    for (let i = 1; i < w.state.sparkCount; i++) {
      w.state.posX[i] = bx + 100 + (i % 4) * 6 - 9;
      w.state.posY[i] = by + Math.floor(i / 4) * 6 - 9;
    }
    const keep = w.tuning.light.keep * LIMIT;
    /** What the group could still give: its light above the keep. */
    const spare = () => {
      let sum = 0;
      for (let i = 0; i < w.state.sparkCount; i++)
        sum += Math.max(0, (w.state.light[i] ?? 0) - keep);
      return sum;
    };
    return { ...w, id, bx, by, keep, spare };
  }

  it('stopped within reach, the sparks pour in at beacons.rate; what leaves them goes in', () => {
    const w = besideFirst();
    const before = w.spare();
    w.run(1);
    let gone = 0;
    for (const [type, , value] of w.events) if (type === EventType.BeaconFed) gone += value;
    expect(gone).toBeGreaterThan(w.tuning.beacons.rate * 0.95);
    expect(gone).toBeLessThan(w.tuning.beacons.rate * 1.05);
    expect(before - w.spare()).toBeCloseTo(gone, 1);
    const start = w.tuning.beacons.firstFill * w.tuning.beacons.cost;
    // The last step's light reaches the beacon at the next step's turn.
    const last = w.tuning.beacons.rate / w.tuning.sim.hz;
    expect(w.state.beaconFill.get(w.id)).toBeCloseTo(start + gone - last, 3);
  });

  it('passing by takes nothing (UI-017 Stop), nor does being out of reach', () => {
    const w = besideFirst();
    w.park(w.bx + 100, w.by, w.tuning.beacons.stopSpeed * 2);
    const before = w.spare();
    w.sim.step();
    expect(w.spare()).toBe(before);
    w.park(w.bx + w.tuning.beacons.reach + 50, w.by);
    w.run(0.5);
    expect(w.spare()).toBe(before);
  });

  it('lights for good at beacons.cost, once, and its light stops flowing', () => {
    const w = besideFirst();
    w.run(5);
    const lit = w.events.filter(([type]) => type === EventType.BeaconLit);
    expect(lit).toEqual([[EventType.BeaconLit, w.id, w.tuning.beacons.cost]]);
    expect(w.state.beaconsLit.has(w.id)).toBe(true);
    expect(w.state.beaconFill.has(w.id)).toBe(false);
    // Half full to start: half the cost left the sparks, and no more. (Once lit, its light
    // heals them, WLD-11, so count what was fed.)
    let gone = 0;
    for (const [type, , value] of w.events) if (type === EventType.BeaconFed) gone += value;
    expect(gone).toBeCloseTo(w.tuning.beacons.cost * (1 - w.tuning.beacons.firstFill), 1);
  });

  it('a half-fed beacon keeps its light (WLD-12); a spark never gives below light.keep of its limit', () => {
    const w = besideFirst(1);
    w.state.light[0] = w.keep + 200;
    w.run(2);
    expect(w.state.light[0]).toBeCloseTo(w.keep, 3);
    expect(w.state.light[0]).toBeGreaterThanOrEqual(w.keep - 1e-3);
    const start = w.tuning.beacons.firstFill * w.tuning.beacons.cost;
    expect(w.state.beaconFill.get(w.id)).toBeCloseTo(start + 200, 2);
    expect(w.state.beaconsLit.size).toBe(0);
    // Nothing more to give: nothing flows, and nothing goes out.
    const fed = w.events.length;
    w.run(1);
    expect(w.events.length).toBe(fed);
    expect(w.state.light[0]).toBeGreaterThan(0);
  });

  it('LGT-15: the fullest give most; a spark at or under the keep gives nothing', () => {
    const w = besideFirst(3);
    w.state.light[1] = w.keep / 2;
    w.state.light[2] = w.keep + (LIMIT - w.keep) / 2;
    const a = (w.state.light[0] ?? 0) - w.keep;
    const c = (w.state.light[2] ?? 0) - w.keep;
    w.run(0.2);
    expect(w.state.light[1]).toBe(w.keep / 2);
    const gaveA = a - ((w.state.light[0] ?? 0) - w.keep);
    const gaveC = c - ((w.state.light[2] ?? 0) - w.keep);
    expect(gaveA).toBeGreaterThan(0);
    expect(gaveA / gaveC).toBeCloseTo(a / c, 3);
  });
});

describe('PH4.3 WLD-11: a lit beacon’s light heals', () => {
  it('litAt is true within beacons.radius of a lit beacon, false elsewhere and when unlit', () => {
    const t = createTuning();
    const sites = new BeaconSites();
    const s = { ...sites.site(SEED, t.beacons, t.field, 1, 0) };
    const lit = new IdSet();
    const w = { seed: SEED, beaconsLit: lit };
    expect(litAt(sites, w, t.beacons, t.field, s.x, s.y)).toBe(false);
    lit.add(s.id);
    expect(litAt(sites, w, t.beacons, t.field, s.x, s.y)).toBe(true);
    expect(litAt(sites, w, t.beacons, t.field, s.x + t.beacons.radius - 10, s.y)).toBe(true);
    expect(litAt(sites, w, t.beacons, t.field, s.x + t.beacons.radius + 10, s.y)).toBe(false);
  });

  it('LGT-10: places heals heal.beaconRate in a lit beacon’s light, within the cap', () => {
    const t = createTuning();
    expect(places.rate(t.heal, { home: false, beacon: true })).toBe(t.heal.beaconRate);
    expect(places.rate(t.heal, { home: false, beacon: false })).toBe(0);
    setTuningValue(t, 'heal.cap', 1);
    expect(places.rate(t.heal, { home: false, beacon: true })).toBe(1);
  });
});

describe('PH4.3 WLD-15 to WLD-17: where you have been', () => {
  it('marks grow cells to how far inside sight they are, and never shrink', () => {
    const map = new ExploredMap(128);
    map.mark(0, 0, 625, SIGHT_RAMP);
    expect(map.at(0, 0)).toBe(255);
    const edge = map.at(Math.floor(625 / 128), 0);
    expect(edge).toBeGreaterThan(EDGE - 40);
    expect(edge).toBeLessThan(EDGE + 80);
    expect(map.at(40, 40)).toBe(0);
    const v = map.version;
    map.mark(0, 0, 100, SIGHT_RAMP);
    expect(map.at(Math.floor(625 / 128), 0)).toBe(edge);
    expect(map.version).toBe(v);
  });

  it('DEC-0079: a mark touches only the cells round it, and the map grows only where marked', () => {
    const map = new ExploredMap(128);
    const looked = map.mark(1e6, -1e6, 625, SIGHT_RAMP);
    expect(looked).toBeLessThanOrEqual(19 * 19);
    expect(map.chunkCount).toBeLessThanOrEqual(4);
    // A long straight trip grows the map with the distance flown, a chunk per chunk crossed.
    for (let x = 0; x < 200000; x += 300) map.mark(x, 0, 625, SIGHT_RAMP);
    expect(map.chunkCount).toBeLessThan(4 + (200000 / (128 * CHUNK)) * 3);
  });

  it('read copies a window, 0 where you have never been', () => {
    const map = new ExploredMap(128);
    map.mark(0, 0, 625, SIGHT_RAMP);
    const out = new Uint8Array(16 * 16 * 4);
    map.read(-8, -8, 16, 16, out, 4);
    expect(out[(8 * 16 + 8) * 4]).toBe(255);
    expect(out[0]).toBe(0);
  });

  it('the Sight system marks your planet and round your flock as it flies', () => {
    const w = world();
    expect(w.sim.queries.getExploredChunks()).toBe(0);
    w.sim.step();
    expect(w.sim.queries.getExploredChunks()).toBeGreaterThan(0);
    const far = 20000;
    w.park(far, 0);
    const out = new Uint8Array(1);
    const cell = w.sim.queries.getExploredCell();
    w.sim.queries.readExplored(Math.floor(far / cell), 0, 1, 1, out);
    expect(out[0]).toBe(0);
    w.run(0.2);
    w.sim.queries.readExplored(Math.floor(far / cell), 0, 1, 1, out);
    expect(out[0]).toBe(255);
  });
});
