import type { Tuning } from '../config/tuning';
import { moveSpark, steerLeader, type Vec } from './motion';
import type { SimState } from './state';

/**
 * The heading line (UI-003, DEC-0038): where the leader will go if you give no more commands:
 * in Lead, where it coasts; in Send, its way to where it was sent (drawn only in Lead).
 *
 * It copies the leader's position and velocity and steps the copy forward with the same
 * functions and the same step length the systems use (motion.ts), in the same order: Steering
 * by the group's order with no push, then Integrate. It never touches the live state. The path is exactly where the
 * leader will be after each step (tested). Planet pull joins it and the path ends at a planet
 * with PH1.10.
 */
export interface HeadingPath {
  /** One point per sim step, in world px. */
  readonly x: Float32Array;
  readonly y: Float32Array;
  /** Points in use. */
  count: number;
  /** Sim seconds between points: one step. */
  stepSeconds: number;
}

/** A path with room for `seconds` of sim time at `hz` steps per second. */
export function createHeadingPath(seconds: number, hz: number): HeadingPath {
  const capacity = Math.max(1, Math.ceil(seconds * hz));
  return {
    x: new Float32Array(capacity),
    y: new Float32Array(capacity),
    count: 0,
    stepSeconds: 1 / hz,
  };
}

export interface HeadingPredictor {
  /** Fills `path` for `tuning.lead.headingHorizon` sim seconds or until the path is full. */
  predict(path: HeadingPath): void;
}

export function createHeadingPredictor(
  state: Readonly<SimState>,
  tuning: Tuning,
): HeadingPredictor {
  // A one-spark copy in the same number format as the spark arrays, so every step rounds the
  // same way the real one does.
  const posX = new Float32Array(1);
  const posY = new Float32Array(1);
  const velX = new Float32Array(1);
  const velY = new Float32Array(1);
  const steerX = new Float32Array(1);
  const steerY = new Float32Array(1);
  const steer: Vec = { x: 0, y: 0 };

  return {
    predict(path) {
      path.count = 0;
      const i = state.leader;
      if (i < 0 || i >= state.sparkCount) return;
      posX[0] = state.posX[i] ?? 0;
      posY[0] = state.posY[i] ?? 0;
      velX[0] = state.velX[i] ?? 0;
      velY[0] = state.velY[i] ?? 0;

      const dt = 1 / tuning.sim.hz;
      const maxSpeed = tuning.flock.maxSpeed;
      const steps = Math.min(path.x.length, Math.round(tuning.lead.headingHorizon * tuning.sim.hz));
      for (let k = 0; k < steps; k++) {
        const x = posX[0] ?? 0;
        const y = posY[0] ?? 0;
        steerLeader(x, y, velX[0] ?? 0, velY[0] ?? 0, 0, 0, state.order, tuning, dt, steer);
        steerX[0] = steer.x;
        steerY[0] = steer.y;
        moveSpark(posX, posY, velX, velY, 0, steerX[0] ?? 0, steerY[0] ?? 0, maxSpeed, dt);
        path.x[k] = posX[0] ?? 0;
        path.y[k] = posY[0] ?? 0;
      }
      path.count = steps;
      path.stepSeconds = dt;
    },
  };
}
