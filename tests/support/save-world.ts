import { createTuning, type Tuning } from '../../src/config/tuning';
import { createSim, type Command } from '../../src/sim';
import { START_PLANET_ID } from '../../src/sim/rocks';
import { createState, SPARK_ROOM, type SimState } from '../../src/sim/state';

/**
 * A world played for a while with the real tuning (PH4.5): flown round with swipes so it
 * gathers motes and sees new ground, one spark put on home, Send and back. For the save's
 * round trip and the golden saves.
 */
type Untimed<C = Command> = C extends unknown ? Omit<C, 'tick'> : never;

/** The commands for step `k` of the script: the same for every run. */
export function scripted(k: number, hz: number): Untimed[] {
  const out: Untimed[] = [];
  const t = k / hz;
  if (k % Math.round(hz / 4) === 0) {
    out.push({ t: 'thrust', angle: 2.4 + Math.sin(t * 0.7) * 1.2, strength: 1 });
  }
  if (k === Math.round(hz * 1.5))
    out.push({ t: 'putOn', rockId: START_PLANET_ID, group: 0, count: 1 });
  if (k === Math.round(hz * 9)) out.push({ t: 'mode', mode: 'send' });
  if (k === Math.round(hz * 10)) out.push({ t: 'mode', mode: 'lead' });
  return out;
}

export interface PlayedWorld {
  readonly tuning: Tuning;
  readonly state: SimState;
  readonly sim: ReturnType<typeof createSim>;
  /** Steps run so far by `run`. */
  steps: number;
  run(steps: number): void;
}

export function playedWorld(seed = 7, tuning: Tuning = createTuning()): PlayedWorld {
  const sparks = tuning.flock.count;
  const state = createState({
    sparks,
    capacity: sparks + SPARK_ROOM,
    seed,
    startRadius: tuning.flock.startRadius,
    startX: tuning.flock.startX,
  });
  const sim = createSim({ tuning, state, checks: true });
  const world: PlayedWorld = {
    tuning,
    state,
    sim,
    steps: 0,
    run(steps) {
      for (let k = 0; k < steps; k++) {
        const tick = sim.queries.getTick();
        sim.step(scripted(world.steps, tuning.sim.hz).map((c) => ({ ...c, tick }) as Command));
        world.steps++;
      }
    },
  };
  return world;
}
