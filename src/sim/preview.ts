import type { Tuning } from '../config/tuning';
import { PH1_1_HELD } from './grab/system';
import { moveSpark, swipeGravity, turnPull, type Vec } from './motion';
import type { SimState } from './state';

/**
 * The honest preview (FLK-50, CTL-04): where the held sparks will go if the finger lifts now.
 *
 * It starts from the held sparks' weighted centre, with their weighted mean velocity and own
 * pull, and steps a private copy forward with the same functions and the same step length the
 * systems use (motion.ts), in the same order: the pull turns toward the swipe, then the spark
 * moves. It never touches the live state. With one spark, the path is exactly where the spark
 * will be after each step (tested).
 *
 * PH1.1 holds every spark fully; the weights come from the grab model from PH1.2b, rock pull
 * joins in PH1.3 and the path ends on a rock.
 */
export interface PreviewPath {
  /** One point per sim step, in world px. */
  readonly x: Float32Array;
  readonly y: Float32Array;
  /** Points in use. */
  count: number;
  /** Sim seconds between points: one step. */
  stepSeconds: number;
}

/** A path with room for `seconds` of sim time at `hz` steps per second. */
export function createPreviewPath(seconds: number, hz: number): PreviewPath {
  const capacity = Math.max(1, Math.ceil(seconds * hz));
  return {
    x: new Float32Array(capacity),
    y: new Float32Array(capacity),
    count: 0,
    stepSeconds: 1 / hz,
  };
}

export interface Previewer {
  /**
   * Fills `path` with where the held sparks go under a swipe of `strength` (0 = a float) along
   * `angle`, for `tuning.preview.horizon` sim seconds or until the path is full.
   */
  predict(angle: number, strength: number, path: PreviewPath): void;
}

export function createPreviewer(state: Readonly<SimState>, tuning: Tuning): Previewer {
  // One-spark copy in the same number format as the spark arrays, so every step rounds the
  // same way the real one does.
  const posX = new Float32Array(1);
  const posY = new Float32Array(1);
  const velX = new Float32Array(1);
  const velY = new Float32Array(1);
  const gravX = new Float32Array(1);
  const gravY = new Float32Array(1);
  const target: Vec = { x: 0, y: 0 };

  return {
    predict(angle, strength, path) {
      path.count = 0;
      const n = state.sparkCount;
      if (n === 0) return;
      let px = 0;
      let py = 0;
      let vx = 0;
      let vy = 0;
      let gx = 0;
      let gy = 0;
      for (let i = 0; i < n; i++) {
        px += state.posX[i] ?? 0;
        py += state.posY[i] ?? 0;
        vx += state.velX[i] ?? 0;
        vy += state.velY[i] ?? 0;
        gx += state.gravX[i] ?? 0;
        gy += state.gravY[i] ?? 0;
      }
      posX[0] = px / n;
      posY[0] = py / n;
      velX[0] = vx / n;
      velY[0] = vy / n;
      gravX[0] = gx / n;
      gravY[0] = gy / n;

      swipeGravity(angle, strength, tuning.gravity.full, target);
      const dt = 1 / tuning.sim.hz;
      const rate = tuning.grab.pullRate * PH1_1_HELD;
      const maxSpeed = tuning.flock.maxSpeed;
      const steps = Math.min(path.x.length, Math.round(tuning.preview.horizon * tuning.sim.hz));
      for (let k = 0; k < steps; k++) {
        turnPull(gravX, gravY, 0, target.x, target.y, rate, dt);
        moveSpark(posX, posY, velX, velY, 0, gravX[0] ?? 0, gravY[0] ?? 0, maxSpeed, dt);
        path.x[k] = posX[0] ?? 0;
        path.y[k] = posY[0] ?? 0;
      }
      path.count = steps;
      path.stepSeconds = dt;
    },
  };
}
