import type { Tuning } from '../../src/config/tuning';
import { setTuningValue } from '../../src/config/tuning-paths';
import { createLeaderSummary, type Command, type Sim } from '../../src/sim';

/**
 * Empty space (PH1.10): no planets at all, and no loose light motes (PH2.5), for tests of flying, sending and following that
 * planets would only get in the way of. Returns the same tuning.
 */
export function emptySpace(tuning: Tuning): Tuning {
  setTuningValue(tuning, 'field.firstChance', 0);
  setTuningValue(tuning, 'field.secondChance', 0);
  setTuningValue(tuning, 'field.startPlanetRadius', 0);
  // Nor the rings' planets and rock fields (PH4.2).
  setTuningValue(tuning, 'field.planetChance', 0);
  setTuningValue(tuning, 'field.rockFieldChance', 0);
  // No loose light either (PH2.5): gathering it would heal hurt sparks (LGT-15).
  setTuningValue(tuning, 'motes.driftChance', 0);
  setTuningValue(tuning, 'motes.loneChance', 0);
  return tuning;
}

/**
 * The PH1 test field (layout 0, PH1.10): a planet every few hundred px, for tests of flying
 * through planets that the rings, a planet every few screens (PH4.2), would leave in open space,
 * with the start planet where PH1 had it, its surface about 160 px from where you start (your
 * first planet is about 550 px off since PH4.4). Returns the same tuning.
 */
export function testField(tuning: Tuning): Tuning {
  setTuningValue(tuning, 'field.layout', 0);
  return nearStart(tuning);
}

/**
 * The start planet where PH1 had it (UI-003): its surface about 160 px from where you start, for
 * tests that fly to it. Since PH4.4 your first planet is about 550 px off (UI-019 Near). Returns
 * the same tuning.
 */
export function nearStart(tuning: Tuning): Tuning {
  setTuningValue(tuning, 'field.startPlanetX', -150);
  setTuningValue(tuning, 'field.startPlanetY', 150);
  return tuning;
}

/** What one full push gave the leader at once before thrust stayed on (DEC-0058), px/s. */
export const KICK = 100;

/**
 * Adds `speed` px/s along `angle` to the leader's velocity at once, held to `lead.topSpeed` and
 * `flock.maxSpeed`, as a full push did before DEC-0065: for tests that need the leader at a
 * given speed, which a push (a small kick since DEC-0080) no longer gives. It writes the live state
 * between steps, which only tests may do; the leader then coasts if it has no thrust on.
 */
export function kick(sim: Sim, tuning: Tuning, angle: number, speed: number): void {
  const { lead, flock } = tuning;
  const i = sim.queries.getLeader(createLeaderSummary()).index;
  const { velX, velY } = sim.queries.getSparkArrays();
  let vx = (velX[i] ?? 0) + Math.cos(angle) * speed;
  let vy = (velY[i] ?? 0) + Math.sin(angle) * speed;
  const most = Math.min(lead.topSpeed, flock.maxSpeed);
  const size = Math.sqrt(vx * vx + vy * vy);
  if (size > most) {
    vx *= most / size;
    vy *= most / size;
  }
  velX[i] = vx;
  velY[i] = vy;
}

/**
 * For a test's `run` helper: gives each push in `commands` to the leader as a kick of
 * `KICK` × its strength (`kick`), and returns the other commands to step with.
 */
export function kicker(sim: Sim, tuning: Tuning): (commands: Command[]) => Command[] {
  return (commands) => {
    for (const c of commands) {
      if (c.t === 'thrust') kick(sim, tuning, c.angle, KICK * Math.min(1, Math.max(0, c.strength)));
    }
    return commands.filter((c) => c.t !== 'thrust');
  };
}
