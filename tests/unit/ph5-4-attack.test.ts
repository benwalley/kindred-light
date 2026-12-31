import { describe, expect, it } from 'vitest';
import { createTuning, type Tuning } from '../../src/config/tuning';
import { setTuningValue } from '../../src/config/tuning-paths';
import { restoreSave, saveFromJson, saveToJson, wholeSave } from '../../src/save';
import {
  createPlanetGloom,
  createRockList,
  createSim,
  createWorldState,
  EventType,
  GloomStatus,
  holdsOf,
  ROCK_LOOK,
  START_PLANET_ID,
  type Command,
} from '../../src/sim';
import { HeldChoice, HomePhase, SwarmKind } from '../../src/sim/state';

/**
 * PH5.4 (GLM-10, GLM-16, GLM-33, GLM-41, GLM-42, GLM-44, DEC-0152, DEC-0153): any planet nobody
 * holds can be settled like home; a Gloom planet is attacked from its card, its shades come out to
 * meet the attackers, and with its last shade gone it is freed; a freed planet's Held are taken,
 * left or given light.
 */

type Untimed<C = Command> = C extends unknown ? Omit<C, 'tick'> : never;
const ON = (_name: string): boolean => true;
const TAKE = { isEnabled: ON, now: 1_000, created: 0, hz: 120 };

interface Planet {
  id: number;
  x: number;
  y: number;
  r: number;
  look: number;
}

function world(options: { setup?: (t: Tuning) => void; isEnabled?: (n: string) => boolean } = {}) {
  const tuning = createTuning();
  // No swarms of the Gloom's own: a test places what it needs.
  setTuningValue(tuning, 'gloom.swarmChance', 0);
  setTuningValue(tuning, 'gloom.stayGrow', 0);
  options.setup?.(tuning);
  const state = createWorldState(tuning, { seed: 7 });
  const isEnabled = options.isEnabled ?? ((name: string) => name !== 'healing');
  const sim = createSim({ tuning, state, checks: true, isEnabled });
  const reader = sim.createEventReader([
    EventType.HomeSettled,
    EventType.Budded,
    EventType.TakeOff,
    EventType.GloomFreed,
    EventType.ShadeOut,
  ]);
  const seen: { type: number; spark: number; rock: number; value: number }[] = [];
  const step = (commands: Untimed[] = []) => {
    sim.step(commands.map((c) => ({ ...c, tick: sim.queries.getTick() }) as Command));
    reader.open();
    while (reader.next())
      seen.push({
        type: reader.type,
        spark: reader.sparkId,
        rock: reader.rockId,
        value: reader.value,
      });
  };
  const run = (seconds: number) => {
    for (let k = 0; k < Math.round(seconds * tuning.sim.hz); k++) step();
  };
  const of = (type: number) => seen.filter((e) => e.type === type);
  step();
  /** The nearest planet to home whose Gloom status is `status` (and with Held, if `held`). */
  const find = (status: number, held?: boolean): Planet => {
    const rocks = createRockList(256);
    const info = createPlanetGloom();
    for (let half = 3_000; half <= 200_000; half *= 2) {
      sim.queries.getRocks(-half, -half, half, half, 0, rocks);
      let best: Planet | undefined;
      let bestD = Infinity;
      for (let k = 0; k < rocks.count; k++) {
        const p = {
          id: rocks.id[k] ?? 0,
          x: rocks.x[k] ?? 0,
          y: rocks.y[k] ?? 0,
          r: rocks.r[k] ?? 0,
          look: rocks.look[k] ?? 0,
        };
        if (p.id === START_PLANET_ID || p.look === ROCK_LOOK) continue;
        sim.queries.getPlanetGloom(p.id, p.x, p.y, p.r, p.look, info);
        if (info.status !== status) continue;
        if (held !== undefined && held !== info.held > 0) continue;
        const d = Math.hypot(p.x, p.y);
        if (d < bestD) {
          bestD = d;
          best = p;
        }
      }
      if (best) return best;
    }
    throw new Error('no such planet');
  };
  return { tuning, state, sim, step, run, of, find };
}

describe('PH5.4 any planet nobody holds can be settled like home (OUT-01, DEC-0152)', () => {
  it('sparks put on an empty planet settle it; it is yours and buds up to its limit', () => {
    const w = world();
    const p = w.find(GloomStatus.free);
    w.step([{ t: 'putOn', rockId: p.id, group: 0, count: 2, x: p.x, y: p.y }]);
    const hold = w.state.holds.get(p.id);
    expect(hold).toBeDefined();
    w.run(18);
    expect(w.state.holds.get(p.id)?.phase).toBe(HomePhase.home);
    expect(w.of(EventType.HomeSettled).some((e) => e.rock === p.id)).toBe(true);
    // Home was not touched.
    expect(w.state.home.phase).toBe(HomePhase.empty);
    const limit = holdsOf(w.tuning.home, w.tuning.field, p.r);
    w.run(w.tuning.home.every * (limit + 2));
    const h = w.state.holds.get(p.id);
    expect((h?.ring.length ?? 0) + (h?.buds.length ?? 0)).toBe(limit);
  });

  it('sparks taken off another planet set off from its ring', () => {
    const w = world();
    const p = w.find(GloomStatus.free);
    w.step([{ t: 'putOn', rockId: p.id, group: 0, count: 3, x: p.x, y: p.y }]);
    w.run(16);
    w.step([{ t: 'takeOff', rockId: p.id, count: 2, into: 0, x: 0, y: 0 }]);
    const offs = w.of(EventType.TakeOff);
    expect(offs).toHaveLength(2);
    for (const e of offs) {
      const d = Math.hypot((w.state.posX[e.spark] ?? 0) - p.x, (w.state.posY[e.spark] ?? 0) - p.y);
      expect(d).toBeLessThan(p.r + 40);
    }
  });

  it('a planet left empty and unsettled is no longer kept', () => {
    const w = world({ setup: (t) => setTuningValue(t, 'home.need', 5) });
    const p = w.find(GloomStatus.free);
    w.step([{ t: 'putOn', rockId: p.id, group: 0, count: 1, x: p.x, y: p.y }]);
    w.run(16);
    expect(w.state.holds.get(p.id)?.phase).toBe(HomePhase.empty);
    expect(w.state.holds.get(p.id)?.ring.length).toBe(1);
    w.step([{ t: 'takeOff', rockId: p.id, count: 1, into: 0, x: 0, y: 0 }]);
    expect(w.state.holds.has(p.id)).toBe(false);
  });

  it('never a Gloom planet, nor a rock, nor one at the wrong place; with the Gloom off, a Gloom planet is free', () => {
    const w = world();
    const g = w.find(GloomStatus.gloom);
    w.step([{ t: 'putOn', rockId: g.id, group: 0, count: 2, x: g.x, y: g.y }]);
    expect(w.state.holds.size).toBe(0);
    const p = w.find(GloomStatus.free);
    w.step([{ t: 'putOn', rockId: p.id, group: 0, count: 2, x: p.x + 5_000, y: p.y }]);
    expect(w.state.holds.size).toBe(0);
    const off = world({ isEnabled: (n) => n !== 'gloom' && n !== 'healing' });
    off.step([{ t: 'putOn', rockId: g.id, group: 0, count: 2, x: g.x, y: g.y }]);
    expect(off.state.holds.has(g.id)).toBe(true);
  });

  it('a world saved while another planet settles carries on exactly as one that never stopped', () => {
    const a = world();
    const p = a.find(GloomStatus.free);
    a.step([{ t: 'putOn', rockId: p.id, group: 0, count: 3, x: p.x, y: p.y }]);
    a.run(1);
    const { state: restored, problems } = restoreSave(
      saveFromJson(saveToJson(wholeSave(a.state, TAKE))),
      ON,
    );
    expect(problems).toEqual([]);
    const sim = createSim({
      tuning: a.tuning,
      state: restored,
      checks: true,
      isEnabled: (n) => n !== 'healing',
    });
    for (let k = 0; k < 120 * 20; k++) {
      a.step();
      sim.step([]);
    }
    expect(restored.holds.get(p.id)).toEqual(a.state.holds.get(p.id));
    expect(Array.from(restored.posX.subarray(0, restored.sparkCount))).toEqual(
      Array.from(a.state.posX.subarray(0, a.state.sparkCount)),
    );
  });
});

/** Without beacons, so a beacon beside a Gloom planet takes no light from the attackers. */
const FIGHT = (n: string): boolean => n !== 'healing' && n !== 'beacons';

/** Jumps group 0 to 400 px off planet `p` and lets it settle. */
function beside(w: ReturnType<typeof world>, p: Planet): void {
  w.step([{ t: 'debugJump', x: p.x, y: p.y + p.r + 400 }]);
  w.run(0.5);
}

const defenders = (w: ReturnType<typeof world>): number =>
  Array.from(w.state.gloom.swarms.kind).filter((k) => k === SwarmKind.defend).length;

describe('PH5.4 attacking a Gloom planet frees it (GLM-10, GLM-33, GLM-16)', () => {
  it('its shades come out to meet the attackers; with its last gone it is freed, and empty again', () => {
    const w = world({ isEnabled: FIGHT });
    const p = w.find(GloomStatus.gloom, false);
    beside(w, p);
    w.step([{ t: 'attack', rockId: p.id, x: p.x, y: p.y, group: 0, count: 99 }]);
    expect(w.state.gloom.planets.get(p.id)?.freed).toBeUndefined();
    w.run(5);
    expect(defenders(w)).toBe(1);
    expect(w.of(EventType.ShadeOut).length).toBe(0);
    let freedAt = -1;
    for (let s = 0; s < 90 && freedAt < 0; s++) {
      w.run(1);
      if (w.of(EventType.GloomFreed).some((e) => e.rock === p.id)) freedAt = s;
    }
    expect(freedAt).toBeGreaterThanOrEqual(0);
    expect(w.state.gloom.planets.get(p.id)).toMatchObject({ shades: 0, freed: true });
    expect(defenders(w)).toBe(0);
    // No Held: it is nobody's, so it can be settled.
    const info = w.sim.queries.getPlanetGloom(p.id, p.x, p.y, p.r, p.look, createPlanetGloom());
    expect(info.status).toBe(GloomStatus.free);
    w.step([{ t: 'putOn', rockId: p.id, group: 0, count: 2, x: p.x, y: p.y }]);
    expect(w.state.holds.has(p.id)).toBe(true);
    // A freed planet never fills again.
    w.run(30);
    expect(w.state.gloom.planets.get(p.id)?.shades).toBe(0);
  });

  it('a group beside it that does not attack draws no defenders', () => {
    const w = world({ isEnabled: FIGHT });
    const p = w.find(GloomStatus.gloom, false);
    w.step([{ t: 'debugJump', x: p.x, y: p.y + p.r + 80 }]);
    w.run(10);
    expect(defenders(w)).toBe(0);
  });

  it('only some attack: the brightest split off, the rest wait behind them', () => {
    const w = world({ isEnabled: FIGHT });
    const p = w.find(GloomStatus.gloom, false);
    beside(w, p);
    const before = w.state.groups.size[0] ?? 0;
    w.step([{ t: 'attack', rockId: p.id, x: p.x, y: p.y, group: 0, count: 3 }]);
    const slots = Array.from(w.state.groups.kind)
      .map((k, g) => (k !== 0 ? g : -1))
      .filter((g) => g >= 0);
    expect(slots.length).toBe(2);
    const attackers = slots.find((g) => g !== 0) ?? -1;
    expect(w.state.groups.size[attackers]).toBe(3);
    expect(w.state.groups.size[0]).toBe(before - 3);
  });

  it('pulled back, its defenders go home and it is not freed', () => {
    const w = world({ isEnabled: FIGHT });
    const p = w.find(GloomStatus.gloom, false);
    beside(w, p);
    w.step([{ t: 'attack', rockId: p.id, x: p.x, y: p.y, group: 0, count: 99 }]);
    w.run(4);
    expect(defenders(w)).toBe(1);
    w.step([{ t: 'mode', mode: 'send' }]);
    w.step([{ t: 'send', x: p.x, y: p.y + p.r + 1_200, group: 0 }]);
    w.run(25);
    expect(defenders(w)).toBe(0);
    expect(w.state.gloom.planets.get(p.id)?.freed).toBeUndefined();
  });

  it('with the Gloom off, an attack changes nothing and play goes on', () => {
    const w = world({ isEnabled: (n) => FIGHT(n) && n !== 'gloom' });
    const p = w.find(GloomStatus.free);
    beside(w, p);
    w.step([{ t: 'attack', rockId: p.id, x: p.x, y: p.y, group: 0, count: 99 }]);
    w.run(5);
    expect(w.sim.halted).toBeUndefined();
    expect(w.state.gloom.planets.size).toBe(0);
  });

  it('a world saved mid-fight carries on exactly as one that never stopped', () => {
    const a = world({ isEnabled: FIGHT });
    const p = a.find(GloomStatus.gloom, false);
    beside(a, p);
    a.step([{ t: 'attack', rockId: p.id, x: p.x, y: p.y, group: 0, count: 99 }]);
    a.run(6);
    expect(defenders(a)).toBe(1);
    const { state: restored, problems } = restoreSave(
      saveFromJson(saveToJson(wholeSave(a.state, { ...TAKE, isEnabled: FIGHT }))),
      FIGHT,
    );
    expect(problems).toEqual([]);
    const sim = createSim({ tuning: a.tuning, state: restored, checks: true, isEnabled: FIGHT });
    for (let k = 0; k < 120 * 30; k++) {
      a.step();
      sim.step([]);
    }
    expect(restored.gloom.planets.get(p.id)).toEqual(a.state.gloom.planets.get(p.id));
    expect(Array.from(restored.light.subarray(0, restored.sparkCount))).toEqual(
      Array.from(a.state.light.subarray(0, a.state.sparkCount)),
    );
  });
});

describe('PH5.4 a freed planet’s Held: take it, leave them or give them light (GLM-41, GLM-42, DEC-0135)', () => {
  /** A world with a Gloom planet with Held, thinned to one shade (debug) and freed by attacking it. */
  function freed() {
    const w = world({ isEnabled: FIGHT });
    const p = w.find(GloomStatus.gloom, true);
    beside(w, p);
    w.step([{ t: 'debugGloom', x: p.x, y: p.y }]);
    w.step([{ t: 'attack', rockId: p.id, x: p.x, y: p.y, group: 0, count: 99 }]);
    for (let s = 0; s < 120 && !w.state.gloom.planets.get(p.id)?.freed; s++) w.run(1);
    const info = () =>
      w.sim.queries.getPlanetGloom(p.id, p.x, p.y, p.r, p.look, createPlanetGloom());
    expect(info().status).toBe(GloomStatus.held);
    expect(info().choice).toBe(HeldChoice.choose);
    return { w, p, info };
  }

  it('the Held never fight, and wait, dim, for a choice', () => {
    const { w, p, info } = freed();
    const freedEvent = w.of(EventType.GloomFreed).find((e) => e.rock === p.id);
    expect(freedEvent?.value).toBe(info().held);
    const dim = w.tuning.gloom.heldDim;
    expect(info().lit).toBeCloseTo(dim);
    w.run(60);
    expect(info().lit).toBeCloseTo(dim);
    // Theirs: it cannot be settled while they live.
    w.step([{ t: 'putOn', rockId: p.id, group: 0, count: 2, x: p.x, y: p.y }]);
    expect(w.state.holds.has(p.id)).toBe(false);
  });

  it('taken: they go, the planet is yours and a third of them join you', () => {
    const { w, p, info } = freed();
    const held = info().held;
    w.step([{ t: 'held', rockId: p.id, x: p.x, y: p.y, choice: 'take' }]);
    expect(info().status).toBe(GloomStatus.free);
    expect(info().held).toBe(0);
    expect(w.state.holds.get(p.id)?.phase).toBe(HomePhase.home);
    expect(w.of(EventType.HomeSettled).some((e) => e.rock === p.id)).toBe(true);
    // A third bud on it at once, Bound later (PH6): plain sparks for now (DEC-0152).
    const joined = Math.max(1, Math.round(held / 3));
    expect(w.state.holds.get(p.id)?.buds.length).toBe(joined);
    w.run(8);
    expect(w.state.holds.get(p.id)?.ring.length).toBeGreaterThanOrEqual(joined);
  });

  it('left: they stay free and brighten slowly; Leave is offered only once', () => {
    const { w, p, info } = freed();
    w.step([{ t: 'held', rockId: p.id, x: p.x, y: p.y, choice: 'leave' }]);
    expect(info().choice).toBe(HeldChoice.left);
    const dim = w.tuning.gloom.heldDim;
    w.run(60);
    expect(info().lit).toBeCloseTo(dim + w.tuning.gloom.heldBrighten, 3);
    expect(info().status).toBe(GloomStatus.held);
  });

  it('given light: your sparks nearby give it, the fullest first, and the Held brighten by it', () => {
    const { w, p, info } = freed();
    let before = 0;
    for (let i = 0; i < w.state.sparkCount; i++)
      if ((w.state.group[i] ?? 255) < 8) before += w.state.light[i] ?? 0;
    const lit = info().lit;
    w.step([{ t: 'give', rockId: p.id, x: p.x, y: p.y, amount: 100 }]);
    w.step();
    let after = 0;
    for (let i = 0; i < w.state.sparkCount; i++)
      if ((w.state.group[i] ?? 255) < 8) after += w.state.light[i] ?? 0;
    expect(before - after).toBeCloseTo(100, 0);
    expect(info().choice).toBe(HeldChoice.given);
    const worth = info().held * w.tuning.gloom.giveWorth;
    expect(info().lit).toBeCloseTo(lit + 100 / worth, 3);
  });

  it('a world saved after a choice carries on exactly as one that never stopped', () => {
    const { w: a, p } = freed();
    a.step([{ t: 'held', rockId: p.id, x: p.x, y: p.y, choice: 'leave' }]);
    a.run(2);
    const { state: restored, problems } = restoreSave(
      saveFromJson(saveToJson(wholeSave(a.state, { ...TAKE, isEnabled: FIGHT }))),
      FIGHT,
    );
    expect(problems).toEqual([]);
    expect(restored.gloom.planets.get(p.id)).toEqual(a.state.gloom.planets.get(p.id));
    expect(restored.gloom.ranAt).toBe(a.state.gloom.ranAt);
  });
});
