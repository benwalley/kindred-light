import { describe, expect, it } from 'vitest';
import { createTuning } from '../../src/config/tuning';
import { createLeaderSummary, createSim, type Command } from '../../src/sim';
import { CORE_INVARIANTS } from '../../src/sim/invariants';
import { createState, LIGHT_START, STATE_FIELDS } from '../../src/sim/state';
import { emptySpace } from '../support/space';

/** PH2.1 (DEC-0086): every spark has light from 0 to 100, owned by the Light system. */
function newSim(sparks = 200) {
  const tuning = emptySpace(createTuning());
  const sim = createSim({ tuning, checks: true, sparks });
  const step = (commands: Omit<Command, 'tick'>[] = []) =>
    sim.step(commands.map((c) => ({ ...c, tick: sim.queries.getTick() }) as Command));
  const light = () => sim.queries.getSparkArrays().light;
  const leader = () => sim.queries.getLeader(createLeaderSummary());
  return { tuning, sim, step, light, leader };
}

const hit = (x: number, y: number, radius: number, amount: number, falloff = 0) =>
  ({ t: 'debugLight', x, y, radius, amount, falloff }) as const;

describe('PH2.1: each spark has light from 0 to 100', () => {
  it('every spark starts full, and light is saved (DEC-0085: 100 for all)', () => {
    const state = createState({ sparks: 50, capacity: 80 });
    expect(LIGHT_START).toBe(100);
    expect(Array.from(state.light).every((v) => v === LIGHT_START)).toBe(true);
    expect(STATE_FIELDS.light.saved).toBe(true);
  });

  it('nothing changes light on its own: a minute of flight leaves every spark full', () => {
    const { step, light, sim } = newSim();
    for (let i = 0; i < 60 * 120; i++) step();
    const n = sim.queries.getSparkCount();
    expect(Array.from(light().subarray(0, n)).every((v) => v === LIGHT_START)).toBe(true);
  });
});

describe('PH2.1 DEC-0086: the debug light command', () => {
  it('takes light from the sparks within its radius only', () => {
    const { step, light, sim } = newSim();
    step();
    const a = sim.queries.getSparkArrays();
    const n = sim.queries.getSparkCount();
    step([hit(0, 0, 25, -40)]);
    let inside = 0;
    for (let i = 0; i < n; i++) {
      const d = Math.hypot(a.posX[i] ?? 0, a.posY[i] ?? 0);
      // Positions moved one step after the command was applied; skip the border.
      if (d < 23 && i !== sim.queries.getLeader(createLeaderSummary()).index) {
        expect(light()[i]).toBeCloseTo(60, 4);
        inside++;
      }
      if (d > 27) expect(light()[i]).toBe(LIGHT_START);
    }
    expect(inside).toBeGreaterThan(5);
  });

  it('loses less towards the edge with falloff', () => {
    const { step, light } = newSim(1);
    // The leader alone, at the origin: a hit centred 30 px away with radius 60 reaches it halfway out.
    step([hit(30, 0, 60, -40, 1)]);
    expect(light()[0]).toBeCloseTo(80, 3);
  });

  it('keeps light within 0 to 100 (MOD-09 light range)', () => {
    const { step, light, sim } = newSim();
    step([hit(0, 0, 1e5, -60)]);
    step([hit(0, 0, 1e5, 500)]);
    const n = sim.queries.getSparkCount();
    for (let i = 0; i < n; i++) expect(light()[i]).toBe(LIGHT_START);
    step([hit(0, 0, 1e5, -500)]);
    // At 0 they go out (PH2.2, LGT-04), every one (DEC-0131), and a spark that went out is never
    // lit again.
    for (let i = 0; i < n; i++) expect(light()[i]).toBe(0);
    step([hit(0, 0, 1e5, 500)]);
    for (let i = 0; i < n; i++) expect(light()[i]).toBe(0);
  });

  it('DEC-0131: no spark is you: the leader of the group you fly loses light like any spark', () => {
    const { step, light, leader } = newSim();
    const lead = leader().index;
    step([hit(0, 0, 1e5, -500)]);
    expect(light()[lead]).toBe(0);
  });

  it('heals with a gain', () => {
    const { step, light, sim } = newSim();
    step([hit(0, 0, 1e5, -70)]);
    step([hit(0, 0, 1e5, 100)]);
    const n = sim.queries.getSparkCount();
    for (let i = 0; i < n; i++) expect(light()[i]).toBe(LIGHT_START);
  });
});

describe('MOD-09: the light range invariant', () => {
  const invariant = CORE_INVARIANTS.find((v) => v.id === 'MOD-09 light range');

  it('passes for a new world and catches light below 0 or not a number (no ceiling: DEC-0132)', () => {
    expect(invariant).toBeDefined();
    const state = createState({ sparks: 10 });
    expect(invariant?.check(state)).toBeUndefined();
    // Light crystals raise the limit, so more than 100 is fine.
    state.light[3] = 101;
    expect(invariant?.check(state)).toBeUndefined();
    state.light[3] = Number.POSITIVE_INFINITY;
    expect(invariant?.check(state)).toMatch(/light\[3\]/);
    state.light[3] = Number.NaN;
    expect(invariant?.check(state)).toMatch(/light\[3\]/);
    state.light[3] = -1;
    expect(invariant?.check(state)).toMatch(/light\[3\]/);
  });
});
