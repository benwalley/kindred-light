import type { Tuning } from '../config/tuning';
import { attachGesture } from '../input/gesture';
import type { Display } from '../render/display';
import { FlockView } from '../render/flock-view';
import { createPlayScene } from '../render/play-scene';
import type { Sim } from '../sim';
import { CommandQueue } from './command-queue';
import type { Loop } from './loop';

/**
 * Play (PH1.1): the Fall controls at the game's speeds (CTL-01 to CTL-05).
 *
 * - Finger down: time eases to `time.slowFactor` and the preview starts (CTL-04).
 * - Lift past the dead zone: a `setGravity` command with the swipe's angle and strength
 *   (CTL-03); inside it: a `float` (CTL-02). Either applies at the very next step (CTL-05).
 * - A cancelled touch commits nothing.
 *
 * The grab point is where the finger first touched, in world px. PH1.1 holds every spark, so
 * the reach is 0 until the touch grab (PH1.2b, CTL-10).
 */
export interface Play {
  /** Runs one sim step with the commands waiting for it. */
  step(): void;
  /** Draws a frame. */
  render(alpha: number): void;
  destroy(): void;
}

export function startPlay(
  host: HTMLElement,
  display: Display,
  sim: Sim,
  loop: Loop,
  tuning: Tuning,
): Play {
  const queue = new CommandQueue();
  const flock = new FlockView(sim.queries);
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const applyMotion = (): void => {
    loop.reducedMotion = motionQuery.matches;
  };
  applyMotion();
  motionQuery.addEventListener('change', applyMotion);

  const grabPoint = { x: 0, y: 0 };
  const gesture = attachGesture(host, tuning, {
    start(x, y) {
      scene.screenToWorld(x, y, grabPoint);
      loop.slowTime = true;
    },
    end(reading) {
      loop.slowTime = false;
      if (reading.isTap) {
        queue.push({ t: 'float', x: grabPoint.x, y: grabPoint.y, reach: 0 });
      } else {
        queue.push({
          t: 'setGravity',
          angle: reading.angle,
          strength: reading.strength,
          x: grabPoint.x,
          y: grabPoint.y,
          reach: 0,
        });
      }
      scene.committed(reading);
    },
    cancel() {
      loop.slowTime = false;
    },
  });

  const scene = createPlayScene({
    display,
    queries: sim.queries,
    tuning,
    flock,
    aim: gesture,
    timeScale: () => loop.timeScale,
    reducedMotion: () => motionQuery.matches,
  });

  let lastRender: number | undefined;

  return {
    step() {
      flock.capture();
      sim.step(queue.take(sim.queries.getTick()));
    },
    render(alpha) {
      const now = performance.now();
      // Real time since the last frame, capped so a stall doesn't fling the camera.
      const seconds = lastRender === undefined ? 0 : Math.min(0.1, (now - lastRender) / 1000);
      lastRender = now;
      scene.draw(alpha, seconds);
    },
    destroy() {
      gesture.destroy();
      motionQuery.removeEventListener('change', applyMotion);
      scene.destroy();
    },
  };
}
