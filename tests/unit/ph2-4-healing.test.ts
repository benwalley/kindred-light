import { describe, expect, it } from 'vitest';
import { createTuning, type Tuning } from '../../src/config/tuning';
import { setTuningValue } from '../../src/config/tuning-paths';
import { createSim, EventType, type Command } from '../../src/sim';
import { HEAL_EVERY } from '../../src/sim/healing/system';
import {
  createState,
  GONE,
  HELD,
  HomePhase,
  ledLeader,
  LIGHT_START,
  SPARK_ROOM,
} from '../../src/sim/state';
import { emptySpace } from '../support/space';

/**
 * PH2.4 (DEC-0094, DEC-0095), changed by PH4.4 (DEC-0122): home's light heals the flock once home
 * is settled (LGT-10, WLD-11, WLD-20), in place of the lit zone and the hearth. The flock rests
 * where it starts, at the world's origin, about 550 px from home: well inside its light.
 */

/** A command without its tick, kind by kind. */
type Untimed<C = Command> = C extends unknown ? Omit<C, 'tick'> : never;
const SPARKS = 60;

function world(setup: (t: Tuning) => void = () => undefined, settled = true) {
  const tuning = emptySpace(createTuning());
  // Home, your first planet, where the game has it: empty space has no planets of its own.
  setTuningValue(tuning, 'field.startPlanetRadius', 52);
  setup(tuning);
  const state = createState({ sparks: SPARKS, capacity: SPARKS + SPARK_ROOM, seed: 4 });
  if (settled) {
    state.home.phase = HomePhase.home;
    state.home.settledAt = 0;
    state.home.next = 1e9;
  }
  const sim = createSim({ tuning, state, checks: true });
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

/** Each spark gained what `rate` gives in `seconds`, give or take one healing turn. */
function expectHealed(before: number[], after: number[], rate: number, seconds: number): void {
  after.forEach((light, i) => {
    expect(light - (before[i] ?? 0)).toBeGreaterThanOrEqual(rate * (seconds - HEAL_EVERY) - 1e-3);
    expect(light - (before[i] ?? 0)).toBeLessThanOrEqual(rate * (seconds + HEAL_EVERY) + 1e-3);
  });
}

describe('PH2.4, PH4.4 LGT-10: healing in home’s light', () => {
  it('WLD-11, WLD-20: in home’s light every spark, yours too, heals heal.homeRate a second', () => {
    const { tuning, run, hurt, lights } = world();
    hurt(60);
    const before = lights();
    run(5);
    expectHealed(before, lights(), tuning.heal.homeRate, 5);
  });

  it('DEC-0122: nothing heals there before home is settled', () => {
    const { run, hurt, lights } = world(undefined, false);
    hurt(40);
    const before = lights();
    run(3);
    expect(lights()).toEqual(before);
  });

  it('LGT-10: never faster than heal.cap', () => {
    const { run, hurt, lights } = world((t) => setTuningValue(t, 'heal.cap', 1));
    hurt(60);
    const before = lights();
    run(3);
    expectHealed(before, lights(), 1, 3);
  });

  it('nothing heals outside home’s light', () => {
    const { run, hurt, lights } = world((t) => setTuningValue(t, 'sight.homeLight', 100));
    hurt(40);
    const before = lights();
    run(3);
    expect(lights()).toEqual(before);
  });

  it('healing stops at full light, and never touches a spark that went out or is on a planet', () => {
    const { tuning, state, run, hurt, lights, sim } = world();
    hurt(30);
    const out = ledLeader(state) === 3 ? 4 : 3;
    state.group[out] = GONE;
    state.light[out] = 0;
    const held = out + 1;
    state.group[held] = HELD;
    const heldLight = state.light[held] ?? 0;
    const events = sim.createEventReader([EventType.LightDelta]);
    run(30 / tuning.heal.homeRate + 2);
    lights().forEach((light, i) =>
      expect(light).toBe(i === out ? 0 : i === held ? heldLight : LIGHT_START),
    );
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
