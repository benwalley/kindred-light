import { describe, expect, it } from 'vitest';
import { createTuning, type Tuning } from '../../src/config/tuning';
import { setTuningValue } from '../../src/config/tuning-paths';
import { createSim, EventType, type Command } from '../../src/sim';
import { HEAL_EVERY } from '../../src/sim/healing/system';
import { createRockList, HEARTH_ID, HEARTH_LOOK, RockField } from '../../src/sim/rocks';
import type { createState } from '../../src/sim/state';
import { GONE, LIGHT_MAX } from '../../src/sim/state';
import { emptySpace } from '../support/space';

/**
 * PH2.4 (DEC-0094, DEC-0095): one lit zone and one hearth heal the flock (LGT-10). The flock
 * rests where it starts, at the world's origin: inside the lit zone round the start planet, and,
 * where a test moves it there, within the hearth's reach.
 */

type State = ReturnType<typeof createState>;
/** A command without its tick, kind by kind. */
type Untimed<C = Command> = C extends unknown ? Omit<C, 'tick'> : never;
const SPARKS = 60;

function world(setup: (t: Tuning) => void = () => undefined) {
  const tuning = emptySpace(createTuning());
  setup(tuning);
  const sim = createSim({ tuning, sparks: SPARKS, seed: 4, checks: true });
  const state = sim.queries.getSparkArrays() as unknown as State;
  const step = (commands: Untimed[] = []) =>
    sim.step(commands.map((c) => ({ ...c, tick: sim.queries.getTick() }) as Command));
  const run = (seconds: number) => {
    for (let k = 0; k < Math.round(seconds * tuning.sim.hz); k++) step();
  };
  /** Every spark loses `amount` light at once (the debug hit), so there is room to heal. */
  const hurt = (amount: number) =>
    step([{ t: 'debugLight', x: 0, y: 0, radius: 1e5, amount: -amount, falloff: 0 }]);
  const lights = () => Array.from(state.light.subarray(0, SPARKS));
  return { tuning, sim, state, run, hurt, lights };
}

/** Only the hearth heals: no lit zone, and the hearth's reach covers the origin. */
function hearthOnly(t: Tuning): void {
  setTuningValue(t, 'heal.zoneRadius', 0);
  setTuningValue(t, 'field.hearthX', 400);
  setTuningValue(t, 'field.hearthY', 0);
  setTuningValue(t, 'field.hearthRadius', 20);
  setTuningValue(t, 'heal.hearthReach', 500);
}

/** Each spark gained what `rate` gives in `seconds`, give or take one healing turn. */
function expectHealed(before: number[], after: number[], rate: number, seconds: number): void {
  after.forEach((light, i) => {
    expect(light - (before[i] ?? 0)).toBeGreaterThanOrEqual(rate * (seconds - HEAL_EVERY) - 1e-3);
    expect(light - (before[i] ?? 0)).toBeLessThanOrEqual(rate * (seconds + HEAL_EVERY) + 1e-3);
  });
}

describe('PH2.4 LGT-10: healing in the lit zone and at the hearth', () => {
  it('WLD-11: in the lit zone every spark, yours too, heals heal.zoneRate a second', () => {
    const { tuning, run, hurt, lights } = world();
    hurt(60);
    const before = lights();
    run(5);
    expectHealed(before, lights(), tuning.heal.zoneRate, 5);
  });

  it('SOC-55: within the hearth’s reach every spark heals heal.hearthRate a second', () => {
    const { tuning, run, hurt, lights } = world(hearthOnly);
    hurt(60);
    const before = lights();
    run(3);
    expectHealed(before, lights(), tuning.heal.hearthRate, 3);
  });

  it('LGT-10: where both reach, the rates add up to at most heal.cap', () => {
    const { tuning, run, hurt, lights } = world((t) => {
      hearthOnly(t);
      setTuningValue(t, 'heal.zoneRadius', 700);
      setTuningValue(t, 'heal.cap', 11);
    });
    expect(tuning.heal.zoneRate + tuning.heal.hearthRate).toBeGreaterThan(11);
    hurt(60);
    const before = lights();
    run(3);
    expectHealed(before, lights(), 11, 3);
  });

  it('nothing heals outside every place', () => {
    const { run, hurt, lights } = world((t) => setTuningValue(t, 'heal.zoneRadius', 0));
    hurt(40);
    const before = lights();
    run(3);
    expect(lights()).toEqual(before);
  });

  it('healing stops at full light, and never touches a spark that went out', () => {
    const { tuning, state, run, hurt, lights, sim } = world(hearthOnly);
    hurt(30);
    const out = state.leader === 3 ? 4 : 3;
    state.group[out] = GONE;
    state.light[out] = 0;
    const events = sim.createEventReader([EventType.LightDelta]);
    run(30 / tuning.heal.hearthRate + 2);
    lights().forEach((light, i) => expect(light).toBe(i === out ? 0 : LIGHT_MAX));
    // Once full, no more requests.
    events.open();
    while (events.next());
    run(1);
    events.open();
    let requests = 0;
    while (events.next()) requests++;
    expect(requests).toBe(0);
  });

  it('with Healing switched off nothing heals (MOD-07)', () => {
    const tuning = emptySpace(createTuning());
    const sim = createSim({
      tuning,
      sparks: SPARKS,
      seed: 4,
      checks: true,
      isEnabled: (name) => name !== 'healing',
    });
    const state = sim.queries.getSparkArrays();
    sim.step([{ t: 'debugLight', tick: 0, x: 0, y: 0, radius: 1e5, amount: -50, falloff: 0 }]);
    const before = Array.from(state.light.subarray(0, SPARKS));
    for (let k = 0; k < 3 * tuning.sim.hz; k++) sim.step();
    expect(Array.from(state.light.subarray(0, SPARKS))).toEqual(before);
  });
});

describe('PH2.4: the hearth planet in the test field', () => {
  it('is in the field where tuned, and tile planets keep field.startPlanetGap clear of it', () => {
    const { field } = createTuning();
    const rocks = createRockList();
    new RockField().gather(
      1,
      field,
      field.hearthX - 2000,
      field.hearthY - 2000,
      field.hearthX + 2000,
      field.hearthY + 2000,
      0,
      0,
      rocks,
    );
    let found = -1;
    for (let k = 0; k < rocks.count; k++) if (rocks.id[k] === HEARTH_ID) found = k;
    expect(found).toBeGreaterThanOrEqual(0);
    expect(rocks.look[found]).toBe(HEARTH_LOOK);
    expect(rocks.r[found]).toBe(field.hearthRadius);
    for (let k = 0; k < rocks.count; k++) {
      if (k === found) continue;
      const gap =
        Math.hypot((rocks.x[k] ?? 0) - field.hearthX, (rocks.y[k] ?? 0) - field.hearthY) -
        (rocks.r[k] ?? 0) -
        field.hearthRadius;
      expect(gap).toBeGreaterThanOrEqual(field.startPlanetGap);
    }
  });
});
