import { describe, expect, it } from 'vitest';
import { createTuning, type Tuning } from '../../src/config/tuning';
import { setTuningValue } from '../../src/config/tuning-paths';
import { createSim, EventType } from '../../src/sim';
import { orbitHold, type Vec } from '../../src/sim/motion';
import { gameSystems } from '../../src/sim/pipeline';
import { createRockList } from '../../src/sim/rocks';
import { createState, ledLeader, type SimState } from '../../src/sim/state';
import { kick, nearStart } from '../support/space';

/**
 * CTL-20 (DEC-0061): in Lead the leader never rests on a planet. Kicked at the warm start
 * planet at `strength` × 200 px/s, it ends in orbit `lead.orbitAltitude` above it; a push lets
 * the orbit go for `lead.orbitRelease` (DEC-0080), and a big enough one frees it.
 */
function toStartPlanet(tuning: Tuning, strength: number) {
  nearStart(tuning);
  const f = tuning.field;
  const state = createState({ sparks: 100, seed: 3, startRadius: 60 });
  const sim = createSim({ tuning, state, checks: false, systems: gameSystems() });
  const contacts = sim.createEventReader([EventType.Contact]);
  const angle = Math.atan2(f.startPlanetY, f.startPlanetX);
  kick(sim, tuning, angle, 200 * strength);
  sim.step();
  let hardest = 0;
  const run = (seconds: number) => {
    for (let s = 0; s < seconds * 60; s++) {
      sim.step();
      contacts.open();
      while (contacts.next()) {
        if (contacts.sparkId === ledLeader(state)) hardest = Math.max(hardest, contacts.value);
      }
    }
  };
  return { sim, state, run, hardest: () => hardest };
}

function altitude(state: SimState, tuning: Tuning): number {
  const f = tuning.field;
  const i = ledLeader(state);
  const dx = (state.posX[i] ?? 0) - f.startPlanetX;
  const dy = (state.posY[i] ?? 0) - f.startPlanetY;
  return Math.hypot(dx, dy) - f.startPlanetRadius;
}

function speed(state: SimState): number {
  const i = ledLeader(state);
  return Math.hypot(state.velX[i] ?? 0, state.velY[i] ?? 0);
}

describe('PH1.11 CTL-20, DEC-0061: the leader orbits a planet instead of resting on it', () => {
  it('drifting into a planet, it ends in orbit about lead.orbitAltitude above it, and stays', () => {
    const tuning = createTuning();
    for (const strength of [0.15, 0.5]) {
      const run = toStartPlanet(tuning, strength);
      run.run(20);
      for (let s = 0; s < 10; s++) {
        run.run(1);
        const name = `strength ${strength}, ${20 + s} s`;
        expect(altitude(run.state, tuning), name).toBeGreaterThan(tuning.lead.orbitAltitude - 8);
        expect(altitude(run.state, tuning), name).toBeLessThan(tuning.lead.orbitAltitude + 8);
        expect(speed(run.state), name).toBeGreaterThan(30);
      }
    }
  });

  it('flown in fast it still hits (FLK-83), then orbits instead of resting on the surface', () => {
    const tuning = createTuning();
    const run = toStartPlanet(tuning, 1);
    run.run(20);
    expect(run.hardest()).toBeGreaterThan(tuning.impact.soft);
    expect(altitude(run.state, tuning)).toBeGreaterThan(tuning.lead.orbitAltitude - 8);
    expect(speed(run.state)).toBeGreaterThan(30);
  });

  it('DEC-0080: a push lets the orbit go for lead.orbitRelease; a big enough kick frees it', () => {
    const tuning = createTuning();
    setTuningValue(tuning, 'lead.kick', 100);
    const run = toStartPlanet(tuning, 0.5);
    run.run(20);
    const f = tuning.field;
    const i = ledLeader(run.state);
    const out = Math.atan2(
      (run.state.posY[i] ?? 0) - f.startPlanetY,
      (run.state.posX[i] ?? 0) - f.startPlanetX,
    );
    run.sim.step([{ t: 'thrust', tick: run.sim.queries.getTick(), angle: out, strength: 1 }]);
    expect(run.state.orbitFree).toBe(tuning.lead.orbitRelease);
    run.run(15);
    expect(altitude(run.state, tuning)).toBeGreaterThan(300);
  });

  it('DEC-0080: once lead.orbitRelease has passed with no push, the orbit catches it again', () => {
    const tuning = createTuning();
    const run = toStartPlanet(tuning, 0.5);
    run.run(20);
    run.sim.step([{ t: 'thrust', tick: run.sim.queries.getTick(), angle: 0, strength: 1 }]);
    expect(run.state.orbitFree).toBeGreaterThan(0);
    for (let k = 0; k < (tuning.lead.orbitRelease + 0.1) * tuning.sim.hz; k++) run.sim.step();
    expect(run.state.orbitFree).toBe(0);
    run.run(10);
    expect(altitude(run.state, tuning)).toBeGreaterThan(tuning.lead.orbitAltitude - 8);
    expect(altitude(run.state, tuning)).toBeLessThan(tuning.lead.orbitAltitude + 8);
  });

  it('DEC-0082: braking keeps the orbit from catching the leader, as a push does', () => {
    const tuning = createTuning();
    const run = toStartPlanet(tuning, 0.5);
    run.run(20);
    run.sim.step([{ t: 'brake', tick: run.sim.queries.getTick(), on: true }]);
    expect(run.state.orbitFree).toBe(tuning.lead.orbitRelease);
    run.sim.step();
    expect(run.state.orbitFree).toBe(tuning.lead.orbitRelease);
  });

  it('with lead.orbitThrust at 0 it comes to rest on the surface, as before', () => {
    const tuning = createTuning();
    setTuningValue(tuning, 'lead.orbitThrust', 0);
    const run = toStartPlanet(tuning, 0.5);
    run.run(20);
    expect(altitude(run.state, tuning)).toBeLessThan(tuning.rock.contactMargin + 0.5);
    expect(speed(run.state)).toBeLessThan(1);
  });

  it('leaves a leader faster than lead.orbitCatch × the orbit speed, or out of reach, alone', () => {
    const tuning = createTuning();
    const rocks = createRockList();
    rocks.x[0] = 0;
    rocks.y[0] = 0;
    rocks.r[0] = 60;
    rocks.count = 1;
    const out: Vec = { x: 0, y: 0 };
    // 20 px above the surface, slow: caught.
    orbitHold(80, 0, 0, 0, rocks, tuning.lead, tuning.rock, out);
    expect(Math.hypot(out.x, out.y)).toBeGreaterThan(0);
    // Fast: passes.
    out.x = out.y = 0;
    orbitHold(80, 0, 0, 200, rocks, tuning.lead, tuning.rock, out);
    expect(out).toEqual({ x: 0, y: 0 });
    // Beyond lead.orbitReach: passes.
    orbitHold(60 + tuning.lead.orbitReach + 1, 0, 0, 0, rocks, tuning.lead, tuning.rock, out);
    expect(out).toEqual({ x: 0, y: 0 });
  });
});
