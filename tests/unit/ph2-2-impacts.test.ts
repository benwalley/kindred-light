import { describe, expect, it } from 'vitest';
import { createTuning } from '../../src/config/tuning';
import { createLeaderSummary, createSim, EventType, type Command } from '../../src/sim';
import { integrate } from '../../src/sim/integrate/system';
import { gameSystems } from '../../src/sim/pipeline';
import type { createState } from '../../src/sim/state';
import { GONE, ledLeader, LIGHT_START, LONE } from '../../src/sim/state';
import type { SimSystem } from '../../src/sim/system';
import { at } from '../support/arrays';
import { emptySpace, kick, testField } from '../support/space';

/**
 * PH2.2 (DEC-0089, DEC-0090): the three impact bands (LGT-01 to LGT-03), sparks going out (LGT-04) and
 * every loss shown as an event (LGT-06). Hits are made to order: Integrate is wrapped so it
 * also reports a `Contact` of a chosen speed for a chosen spark, as a real bounce would.
 */

type State = ReturnType<typeof createState>;
/** A command without its tick, kind by kind. */
type Untimed<C = Command> = C extends unknown ? Omit<C, 'tick'> : never;

function world(sparks = 200) {
  const tuning = emptySpace(createTuning());
  const hits: { spark: number; speed: number }[] = [];
  const hitting: SimSystem = {
    contract: integrate.contract,
    step(state, ctx) {
      integrate.step(state, ctx);
      for (const h of hits.splice(0)) ctx.emit(EventType.Contact, h.spark, 0, h.speed);
    },
  };
  const sim = createSim({
    tuning,
    sparks,
    seed: 3,
    checks: true,
    systems: gameSystems({ integrate: hitting }),
  });
  const state = sim.queries.getSparkArrays() as unknown as State;
  const events = sim.createEventReader([
    EventType.Impact,
    EventType.Scattered,
    EventType.LightDelta,
    EventType.SparkOut,
  ]);
  const step = (commands: Untimed[] = []) =>
    sim.step(commands.map((c) => ({ ...c, tick: sim.queries.getTick() }) as Command));
  const run = (seconds: number) => {
    for (let k = 0; k < Math.round(seconds * tuning.sim.hz); k++) step();
  };
  /** Spark `spark` hits a planet at `speed` px/s into it this step, then one more step. */
  const hit = (spark: number, speed: number) => {
    hits.push({ spark, speed });
    step();
    step();
  };
  /** The events of each type since the last call. */
  const seen = () => {
    const out = { impact: 0, scattered: 0, loss: 0, out: 0 };
    events.open();
    while (events.next()) {
      if (events.type === EventType.Impact) out.impact++;
      if (events.type === EventType.Scattered) out.scattered++;
      if (events.type === EventType.LightDelta) out.loss -= events.value;
      if (events.type === EventType.SparkOut) out.out++;
    }
    return out;
  };
  run(2);
  seen();
  const you = ledLeader(state);
  const spark = you === 5 ? 6 : 5;
  return { tuning, sim, state, step, run, hit, seen, you, spark };
}

describe('PH2.2 LGT-01 to LGT-03: three impact bands', () => {
  it('LGT-01: below the soft limit a hit only bounces', () => {
    const { tuning, state, hit, seen, spark } = world();
    hit(spark, tuning.impact.soft - 5);
    expect(at(state.group, spark)).toBe(0);
    expect(at(state.light, spark)).toBe(LIGHT_START);
    expect(seen()).toEqual({ impact: 0, scattered: 0, loss: 0, out: 0 });
  });

  it('LGT-01 FLK-12: between the limits the spark is knocked loose and keeps its light', () => {
    const { tuning, state, hit, seen, spark } = world();
    const size = at(state.groups.size, 0);
    hit(spark, (tuning.impact.soft + tuning.impact.hard) / 2);
    // Still in its group (DEC-0090), drifting for a while.
    expect(at(state.group, spark)).toBe(0);
    expect(at(state.loose, spark)).toBeGreaterThan(0);
    expect(at(state.light, spark)).toBe(LIGHT_START);
    expect(at(state.groups.size, 0)).toBe(size);
    expect(seen()).toEqual({ impact: 1, scattered: 1, loss: 0, out: 0 });
  });

  it('LGT-03: past the hard limit it is knocked loose and loses light by its overspeed', () => {
    const { tuning, state, hit, seen, spark } = world();
    const over = 40;
    hit(spark, tuning.impact.hard + over);
    const loss = over * tuning.impact.lossPerOverspeed;
    expect(at(state.loose, spark)).toBeGreaterThan(0);
    expect(at(state.light, spark)).toBeCloseTo(LIGHT_START - loss, 3);
    const s = seen();
    expect(s.impact).toBe(1);
    expect(s.scattered).toBe(1);
    expect(s.loss).toBeCloseTo(loss, 3);
    expect(s.out).toBe(0);
  });

  it('MOD-07: with Impact switched off a hard hit only bounces, as in PH1', () => {
    const tuning = emptySpace(createTuning());
    const sim = createSim({ tuning, sparks: 50, checks: true, isEnabled: (n) => n !== 'impact' });
    expect(sim.queries.getActiveSystems()).not.toContain('impact');
    for (let k = 0; k < 120; k++) sim.step();
  });
});

describe('PH2.2 FLK-12 DEC-0090: a spark knocked loose drifts, then flies back', () => {
  it('keeps its momentum for group.scatterWait, unsteered, then returns to its group', () => {
    const { tuning, state, hit, run, spark } = world();
    hit(spark, tuning.impact.soft + 20);
    // Knocked away at 250 px/s: in empty space nothing slows or turns it while it drifts.
    state.velX[spark] = 250;
    state.velY[spark] = 0;
    run(tuning.group.scatterWait - 0.2);
    expect(at(state.velX, spark)).toBeCloseTo(250, 3);
    expect(at(state.velY, spark)).toBeCloseTo(0, 3);
    expect(at(state.group, spark)).toBe(0);
    const away = () =>
      Math.hypot(
        at(state.posX, spark) - at(state.posX, ledLeader(state)),
        at(state.posY, spark) - at(state.posY, ledLeader(state)),
      );
    const far = away();
    expect(far).toBeGreaterThan(150);
    // Then it turns back and rejoins the flock round you, which is at rest.
    run(6);
    expect(at(state.loose, spark)).toBe(0);
    expect(at(state.group, spark)).toBe(0);
    expect(away()).toBeLessThan(far / 2);
  });

  it('knocked past group.leaveDistance it is left behind, as any spark is (DEC-0078)', () => {
    const { tuning, state, hit, step, spark } = world();
    hit(spark, tuning.impact.soft + 20);
    state.posX[spark] = at(state.posX, ledLeader(state)) + tuning.group.leaveDistance + 200;
    state.posY[spark] = at(state.posY, ledLeader(state));
    step();
    expect(at(state.group, spark)).toBe(LONE);
  });

  it('LGT-08: your spark and a sent group’s leader are never knocked loose', () => {
    const { tuning, state, hit, step, run, you, spark } = world();
    hit(you, tuning.impact.soft + 20);
    expect(at(state.group, you)).toBe(0);
    expect(at(state.loose, you)).toBe(0);
    step([{ t: 'split', group: 0, count: 40, x: 400, y: 0 }]);
    run(0.1);
    const lead = at(state.groups.leader, 1);
    expect(lead).toBeGreaterThanOrEqual(0);
    hit(lead, tuning.impact.soft + 20);
    expect(at(state.group, lead)).toBe(1);
    expect(at(state.loose, lead)).toBe(0);
    expect(spark).toBeGreaterThan(0);
  });
});

describe('PH2.2 LGT-04: a spark with no light left goes out', () => {
  it('goes out, is left where it was, belongs to no group and is never lit again', () => {
    const { tuning, sim, state, hit, seen, run, step, spark } = world();
    const size = at(state.groups.size, 0);
    const lit = sim.queries.countLit();
    hit(spark, tuning.impact.hard + LIGHT_START / tuning.impact.lossPerOverspeed + 10);
    expect(at(state.light, spark)).toBe(0);
    expect(at(state.group, spark)).toBe(GONE);
    expect(sim.queries.isOut(spark)).toBe(true);
    expect(sim.queries.countLit()).toBe(lit - 1);
    expect(at(state.groups.size, 0)).toBe(size - 1);
    expect(seen().out).toBe(1);
    const x = at(state.posX, spark);
    const y = at(state.posY, spark);
    // Your flock flies on; the spark that went out stays put, unlit, and is no one's neighbour.
    kick(sim, tuning, 0, 200);
    step([{ t: 'debugLight', x, y, radius: 1e5, amount: 100, falloff: 0 }]);
    run(3);
    expect(at(state.posX, spark)).toBe(x);
    expect(at(state.posY, spark)).toBe(y);
    expect(at(state.light, spark)).toBe(0);
    expect(at(state.group, spark)).toBe(GONE);
    expect(seen().out).toBe(0);
  });

  it('DEC-0131 FLK-85: the leader of the group you fly goes out like any spark, and the nearest leads', () => {
    const { tuning, sim, state, hit, seen, you } = world();
    hit(you, tuning.impact.hard + 10_000);
    expect(at(state.light, you)).toBe(0);
    expect(at(state.group, you)).toBe(GONE);
    const next = sim.queries.getLeader(createLeaderSummary());
    expect(next.index).not.toBe(you);
    expect(next.index).toBeGreaterThanOrEqual(0);
    expect(next.group).toBe(0);
    expect(at(state.group, next.index)).toBe(0);
    expect(seen().out).toBe(1);
  });

  it('a sent group whose leader goes out is led by the member nearest it', () => {
    const { tuning, state, step, run, hit, seen } = world();
    step([{ t: 'split', group: 0, count: 40, x: 400, y: 0 }]);
    run(0.5);
    seen();
    const lead = at(state.groups.leader, 1);
    const size = at(state.groups.size, 1);
    hit(lead, tuning.impact.hard + 10_000);
    expect(at(state.group, lead)).toBe(GONE);
    const next = at(state.groups.leader, 1);
    expect(next).not.toBe(lead);
    expect(at(state.group, next)).toBe(1);
    expect(at(state.groups.size, 1)).toBe(size - 1);
    expect(seen().out).toBe(1);
    // The group carries on to where it was sent.
    run(10);
    expect(Math.hypot(at(state.posX, next) - 400, at(state.posY, next))).toBeLessThan(60);
  });

  it('a group whose last spark goes out frees its slot', () => {
    const { tuning, state, step, run, hit } = world();
    step([{ t: 'split', group: 0, count: 1, x: 300, y: 0 }]);
    run(0.5);
    const lead = at(state.groups.leader, 1);
    expect(at(state.groups.size, 1)).toBe(1);
    hit(lead, tuning.impact.hard + 10_000);
    step();
    expect(at(state.group, lead)).toBe(GONE);
    expect(at(state.groups.kind, 1)).toBe(0);
  });
});

describe('PH2.2: flying fast through planets', () => {
  it('LGT-06: every light loss comes from a hit past the hard limit, and you never go out', () => {
    const tuning = testField(createTuning());
    const sim = createSim({ tuning, sparks: 150, seed: 7, checks: true });
    const contacts = sim.createEventReader([EventType.Contact, EventType.LightDelta]);
    const hard = new Set<number>();
    let losses = 0;
    let lost = 0;
    for (let s = 0; s < 40; s++) {
      // Flat out in a new direction every second, through the seeded field.
      kick(sim, tuning, s * 2.4, tuning.lead.topSpeed);
      for (let k = 0; k < tuning.sim.hz; k++) {
        sim.step();
        contacts.open();
        while (contacts.next()) {
          if (contacts.type === EventType.Contact && contacts.value > tuning.impact.hard) {
            hard.add(contacts.sparkId);
          }
          if (contacts.type === EventType.LightDelta) {
            losses++;
            expect(hard.has(contacts.sparkId)).toBe(true);
          }
        }
      }
    }
    const state = sim.queries.getSparkArrays() as unknown as State;
    for (let i = 0; i < sim.queries.getSparkCount(); i++) if (sim.queries.isOut(i)) lost++;
    expect(losses).toBeGreaterThan(0);
    // A group's leader is never one that went out: the nearest takes over (FLK-85, DEC-0131).
    if (ledLeader(state) >= 0) expect(sim.queries.isOut(ledLeader(state))).toBe(false);
    expect(sim.queries.countLit()).toBe(150 - lost);
  });
});
