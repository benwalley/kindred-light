import type { Tuning } from '../config/tuning';
import { attachGesture } from '../input/gesture';
import { createTapSorter } from '../input/taps';
import type { Display } from '../render/display';
import { FlockView } from '../render/flock-view';
import { createPlayScene } from '../render/play-scene';
import { EventType, type PlayMode, type Sim } from '../sim';
import { CommandQueue } from './command-queue';
import type { Loop } from './loop';

/**
 * Play (PH1.7, PH1.9): Lead and Send, as approved in UI-003 rev 2 (DEC-0038, DEC-0039,
 * DEC-0043). You start in Lead.
 *
 * - **Double tap** anywhere switches mode (CTL-13): a `mode` command, so the group brakes to a
 *   stop in Send and coasts on in Lead, and the screen shows the switch (CTL-18).
 * - **Lead:** finger down eases time to `time.slowFactor`, about 30% (CTL-19). Lift past the
 *   dead zone: a `thrust` command with the swipe's angle and strength (CTL-14), applied at
 *   the very next step (CTL-05). A single tap does nothing. Pinch zooms; the camera stays on
 *   the leader (CTL-17).
 * - **Send:** time never slows. A drag moves the camera and a pinch zooms about the fingers. A
 *   single tap waits out the double-tap window, then sends the group to the point under it
 *   (`send`, CTL-15), or, on the edge arrow, glides the camera back to your leader.
 * - Camera and zoom are view state, never commands (CTL-08). A cancelled touch, or one that
 *   becomes a pinch, commits nothing.
 */
export interface Play {
  /** Runs one sim step with the commands waiting for it. */
  step(): void;
  /** Draws a frame. */
  render(alpha: number): void;
  /** The camera's zoom, for debug tools and tests. */
  readonly zoom: number;
  /** The current mode, for debug tools and tests. */
  readonly mode: PlayMode;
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
  const contacts = sim.createEventReader([EventType.Contact]);
  const taps = createTapSorter(tuning.input);
  const point = { x: 0, y: 0 };
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const applyMotion = (): void => {
    loop.reducedMotion = motionQuery.matches;
  };
  applyMotion();
  motionQuery.addEventListener('change', applyMotion);

  /** The finger's last position, so a drag in Send moves the camera by each step of it. */
  let lastX = 0;
  let lastY = 0;

  const gesture = attachGesture(host, tuning, {
    start(x, y) {
      lastX = x;
      lastY = y;
      loop.slowTime = scene.mode === 'lead';
    },
    move(x, y, dragging) {
      // In Send a drag past the dead zone moves the camera (a shorter one may still be a tap).
      if (scene.mode === 'send' && dragging) scene.pan(x - lastX, y - lastY);
      lastX = x;
      lastY = y;
    },
    end(reading, tap) {
      loop.slowTime = false;
      if (tap) tapped(gesture.liftTime, gesture.x, gesture.y);
      else if (scene.mode === 'lead' && !reading.isTap) {
        queue.push({ t: 'thrust', angle: reading.angle, strength: reading.strength });
      }
    },
    cancel() {
      loop.slowTime = false;
    },
    zoom(factor, x, y) {
      scene.zoomBy(factor, x, y);
    },
  });

  const scene = createPlayScene({
    display,
    host,
    queries: sim.queries,
    tuning,
    flock,
    aim: gesture,
    reducedMotion: () => motionQuery.matches,
  });

  /**
   * A tap, lifted at page time `time`: the second of a double tap switches mode at once
   * (CTL-13).
   */
  const tapped = (time: number, x: number, y: number): void => {
    if (!taps.tap(time, x, y)) return;
    const next: PlayMode = scene.mode === 'lead' ? 'send' : 'lead';
    queue.push({ t: 'mode', mode: next });
    scene.setMode(next, x, y);
  };

  /** A single tap, once its double-tap window has passed: in Send it sends (CTL-15). */
  const singleTap = (x: number, y: number): void => {
    if (scene.mode !== 'send') return;
    if (scene.onArrow(x, y)) {
      scene.recentre();
      return;
    }
    scene.toWorld(x, y, point);
    queue.push({ t: 'send', x: point.x, y: point.y });
    scene.sent(point.x, point.y);
  };

  let lastRender: number | undefined;

  return {
    step() {
      flock.capture();
      sim.step(queue.take(sim.queries.getTick()));
      // Each push leaves a ring where it happened (UI-003).
      thrusts.open();
      while (thrusts.next()) scene.pushed(thrusts.value);
      // A hit that would hurt flashes (PH1.10, FLK-84).
      contacts.open();
      while (contacts.next()) scene.hit(contacts.sparkId, contacts.value);
    },
    render(alpha) {
      const now = performance.now();
      const due = taps.due(now);
      if (due) singleTap(due.x, due.y);
      // Real time since the last frame, capped so a stall doesn't skip effects.
      const seconds = lastRender === undefined ? 0 : Math.min(0.1, (now - lastRender) / 1000);
      lastRender = now;
      scene.draw(alpha, seconds);
    },
    get zoom() {
      return scene.camera.zoom;
    },
    get mode() {
      return scene.mode;
    },
    destroy() {
      gesture.destroy();
      motionQuery.removeEventListener('change', applyMotion);
      scene.destroy();
    },
  };
}
