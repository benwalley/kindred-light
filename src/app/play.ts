import type { Tuning } from '../config/tuning';
import { attachGesture } from '../input/gesture';
import type { Display } from '../render/display';
import { FlockView } from '../render/flock-view';
import { createPlayScene } from '../render/play-scene';
import { EventType, type Sim } from '../sim';
import { CommandQueue } from './command-queue';
import type { Loop } from './loop';

/**
 * Play (PH1.7): Lead on one spark, you, as approved in UI-003 rev 2 (DEC-0038, DEC-0039).
 *
 * - Finger down: time eases to `time.slowFactor`, about 30%, so you can aim (CTL-19).
 * - Lift past the dead zone: a `thrust` command with the swipe's angle and strength (CTL-14),
 *   applied at the very next step (CTL-05). A tap does nothing yet; double tap switches to
 *   Send from PH1.9 (CTL-13).
 * - Pinch (or the mouse wheel) zooms; the camera stays on the leader (CTL-17). Zoom is view
 *   state, never a command (CTL-08).
 * - A cancelled touch, or one that becomes a pinch, commits nothing.
 */
export interface Play {
  /** Runs one sim step with the commands waiting for it. */
  step(): void;
  /** Draws a frame. */
  render(alpha: number): void;
  /** The camera's zoom, for debug tools and tests. */
  readonly zoom: number;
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
  const thrusts = sim.createEventReader([EventType.Thrust]);
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const applyMotion = (): void => {
    loop.reducedMotion = motionQuery.matches;
  };
  applyMotion();
  motionQuery.addEventListener('change', applyMotion);

  const gesture = attachGesture(host, tuning, {
    start() {
      loop.slowTime = true;
    },
    end(reading) {
      loop.slowTime = false;
      if (!reading.isTap) {
        queue.push({ t: 'thrust', angle: reading.angle, strength: reading.strength });
      }
    },
    cancel() {
      loop.slowTime = false;
    },
    zoom(factor) {
      // In Lead the camera stays on the leader, so the pinch's centre doesn't move it.
      scene.zoomBy(factor);
    },
  });

  const scene = createPlayScene({
    display,
    queries: sim.queries,
    tuning,
    flock,
    aim: gesture,
    reducedMotion: () => motionQuery.matches,
  });

  let lastRender: number | undefined;

  return {
    step() {
      flock.capture();
      sim.step(queue.take(sim.queries.getTick()));
      // Each push leaves a ring where it happened (UI-003).
      thrusts.open();
      while (thrusts.next()) scene.pushed(thrusts.value);
    },
    render(alpha) {
      const now = performance.now();
      // Real time since the last frame, capped so a stall doesn't skip effects.
      const seconds = lastRender === undefined ? 0 : Math.min(0.1, (now - lastRender) / 1000);
      lastRender = now;
      scene.draw(alpha, seconds);
    },
    get zoom() {
      return scene.camera.zoom;
    },
    destroy() {
      gesture.destroy();
      motionQuery.removeEventListener('change', applyMotion);
      scene.destroy();
    },
  };
}
