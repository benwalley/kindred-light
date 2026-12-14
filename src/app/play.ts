import type { Tuning } from '../config/tuning';
import { attachGesture } from '../input/gesture';
import { createTapSorter } from '../input/taps';
import type { Display } from '../render/display';
import { FlockView } from '../render/flock-view';
import { createPlayScene } from '../render/play-scene';
import { createSendCard } from '../render/send-card';
import { createGroupList, EventType, type PlayMode, type Sim } from '../sim';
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
 *   the very next step (CTL-05). A tap turns the engine off at once (`cut`, DEC-0069), so the
 *   leader stops speeding up and coasts; it needn't wait out the double-tap window, as a
 *   switch to Send drops the thrust anyway. Pinch zooms; the camera stays on the leader
 *   (CTL-17).
 * - **Send:** time never slows. A drag moves the camera and a pinch zooms about the fingers. A
 *   single tap waits out the double-tap window, then (PH1.12, DEC-0067, UI-006 rev 2):
 *   - on the edge arrow, glides the camera back to your leader;
 *   - on your leader, with a group you sent selected, calls it back (`join`);
 *   - on a group, selects it and opens the how-many card (on the selected group with the card
 *     open, closes the card);
 *   - anywhere else, sends the selected group there (`send`, CTL-15): with the card open, the
 *     card's count of it, and the card closes; without, all of it (yours with you in it).
 *   Switching to Lead closes the card and selects your group again. Which group is selected is
 *   view state, never a command (DEC-0068).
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
  /** The selected group (0 yours) and whether the how-many card is open, for debug tools and tests. */
  readonly selected: number;
  readonly cardOpen: boolean;
  /** The screen point over world point `x`, `y`, for debug tools and tests. */
  toScreen(x: number, y: number): { x: number; y: number };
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
  const card = createSendCard(host, tuning.group.cardStart);
  const groups = createGroupList();
  /** The selected group (CTL-16): 0 is yours. */
  let selected = 0;
  /** Which sparks the card would send, for its preview glow (UI-006). */
  let chosen = new Uint8Array(0);
  /** The selected group's size, or -1 if it no longer exists. */
  const sizeOf = (id: number): number => {
    sim.queries.getGroups(groups);
    for (let k = 0; k < groups.count; k++) if (groups.id[k] === id) return groups.size[k] ?? 0;
    return -1;
  };
  /** How many the card counts from: the sparks that follow you, or all of a sent group. */
  const cardSize = (id: number): number => Math.max(0, sizeOf(id) - (id === 0 ? 1 : 0));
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
   * A tap, lifted at page time `time`: in Lead it cuts the engine (DEC-0069); the second of a
   * double tap switches mode at once (CTL-13).
   */
  const tapped = (time: number, x: number, y: number): void => {
    if (scene.mode === 'lead') queue.push({ t: 'cut' });
    if (!taps.tap(time, x, y)) return;
    const next: PlayMode = scene.mode === 'lead' ? 'send' : 'lead';
    queue.push({ t: 'mode', mode: next });
    scene.setMode(next, x, y);
    if (next === 'lead') {
      card.hide();
      selected = 0;
    }
  };

  /** A single tap, once its double-tap window has passed: in Send it sends (CTL-15). */
  const singleTap = (x: number, y: number): void => {
    if (scene.mode !== 'send') return;
    if (scene.onArrow(x, y)) {
      scene.recentre();
      return;
    }
    const size = cardSize(selected);
    const count = card.open ? card.count(size) : undefined;
    if (selected !== 0 && scene.onLeader(x, y)) {
      // Your spark: the selected group comes back to you (UI-003).
      queue.push(
        count === undefined
          ? { t: 'join', group: selected }
          : { t: 'join', group: selected, count },
      );
      card.hide();
      return;
    }
    const hit = scene.groupAt(x, y);
    if (hit >= 0) {
      if (hit === selected && card.open) card.hide();
      else {
        selected = hit;
        card.show(cardSize(hit));
      }
      return;
    }
    scene.toWorld(x, y, point);
    queue.push(
      count === undefined
        ? { t: 'send', x: point.x, y: point.y, group: selected }
        : { t: 'send', x: point.x, y: point.y, group: selected, count },
    );
    card.hide();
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
      // The selected group may have joined another (FLK-86): then yours is selected again.
      if (sizeOf(selected) < 0) {
        selected = 0;
        card.hide();
      }
      let marks: Uint8Array | undefined;
      if (card.open && scene.mode === 'send') {
        const size = cardSize(selected);
        card.update(size);
        const n = sim.queries.getSparkCount();
        if (chosen.length < n) chosen = new Uint8Array(n);
        const want = card.count(size);
        // A card count of all of a sent group sends it whole, its leader too.
        if (selected !== 0 && want >= size) {
          const { group } = sim.queries.getSparkArrays();
          for (let i = 0; i < n; i++) chosen[i] = group[i] === selected ? 1 : 0;
        } else sim.queries.chooseSent(selected, want, chosen);
        marks = chosen;
      }
      scene.setSelection(selected, marks);
      scene.draw(alpha, seconds);
    },
    get zoom() {
      return scene.camera.zoom;
    },
    get mode() {
      return scene.mode;
    },
    get selected() {
      return selected;
    },
    get cardOpen() {
      return card.open;
    },
    toScreen(x, y) {
      const out = { x: 0, y: 0 };
      scene.toScreen(x, y, out);
      return out;
    },
    destroy() {
      card.destroy();
      gesture.destroy();
      motionQuery.removeEventListener('change', applyMotion);
      scene.destroy();
    },
  };
}
