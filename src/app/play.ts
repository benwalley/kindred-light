import type { Tuning } from '../config/tuning';
import { attachGesture } from '../input/gesture';
import { createTapSorter } from '../input/taps';
import { createFlingTracker } from '../input/fling';
import type { Display } from '../render/display';
import { FlockView } from '../render/flock-view';
import { createPlayScene } from '../render/play-scene';
import type { Tier } from '../render/quality/tiers';
import { createGroupUi, type ChooserRow } from '../render/group-ui';
import { holdProgress, holdStage } from '../input/hold';
import type { MarkerPlace, SceneSkyDraws } from '../render/play-scene';
import {
  createGroupList,
  createLeaderSummary,
  EventType,
  GroupKind,
  MAX_GROUPS,
  type GroupList,
  type PlayMode,
  type Sim,
} from '../sim';
import { CommandQueue, type PendingCommand } from './command-queue';
import type { Loop } from './loop';
import { splitPlace } from './split-place';

/**
 * Play (PH1.7, PH1.9, PH1.12): Lead and Send, as approved in UI-003 rev 2 (DEC-0038, DEC-0039,
 * DEC-0043), with groups you manage as approved in UI-007 rev 5 (DEC-0072). You start in Lead.
 *
 * - **Double tap** anywhere switches mode (CTL-13): a `mode` command, so the group brakes to a
 *   stop in Send and coasts on in Lead, and the screen shows the switch (CTL-18). In Send a
 *   double tap on a moving group stops it instead (`stop`).
 * - **Lead:** finger down eases time to `time.slowFactor` (CTL-19). Lift past the dead zone: a
 *   `thrust` command with the swipe's angle and strength (CTL-14), applied at the very next
 *   step (CTL-05): a small kick to the leader's speed (DEC-0080). A finger held still for
 *   `input.brakeHold` brakes (`brake` on) until it lifts or moves off (`brake` off), with a
 *   cool toast (CTL-21, DEC-0082). Pinch zooms; the camera stays on the leader (CTL-17),
 *   starting close in (`camera.zoomStart`).
 * - **Send:** time never slows. A drag moves the camera and a pinch zooms about the fingers.
 *   - A **tap** acts at once: on a group or its marker it selects it (or takes it off); on
 *     space it deselects everything (or closes the info popup, the split card or the chooser
 *     first); on the edge arrow it glides the camera back to you. The second tap of a double
 *     tap undoes the first's selection before it stops a group or switches mode.
 *   - A **hold** on one spot, from `send.holdSend`: the toast says who would go, with lines
 *     from them to the finger; let go and the selected groups go there (`send`, one each), or
 *     on your spark come back to you (`join`). From `send.holdChoose` the chooser opens.
 *   - The **floating buttons**: Split (one group), Merge (several), Info (one).
 *   Switching to Lead closes everything and selects your group again. Which groups are
 *   selected is view state, never a command (DEC-0068).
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
  /**
   * The sky's nebula cache draws, all at once and a few strips a frame, and the most strips a
   * frame (PH3.2, PH3.3): for the quality controller, debug tools and tests.
   */
  readonly skyDraws: SceneSkyDraws;
  /** The selected groups (0 yours), and which popups are open, for debug tools and tests. */
  readonly selected: readonly number[];
  readonly panels: { split: boolean; info: boolean; chooser: boolean; toast: boolean };
  /** The screen point over world point `x`, `y`, for debug tools and tests. */
  toScreen(x: number, y: number): { x: number; y: number };
  /** Queues a command for the next step, for debug tools (the panel's Hit and Heal, PH2.1). */
  queue(command: PendingCommand): void;
  destroy(): void;
}

/** A press on one spot in Send, that may become a hold (DEC-0072). */
interface Press {
  x: number;
  y: number;
  /** Page time it started, ms (the event's own time, as `performance.now()` counts). */
  t0: number;
  /** The chooser opened from it: lifting does nothing more. */
  choosing: boolean;
}

/** The last tap in Send, so a second can undo it and stop a group or switch mode. */
interface LastTap {
  time: number;
  x: number;
  y: number;
  /** The group it was on, or -1. */
  group: number;
  selected: number[];
  info: number;
}

export function startPlay(
  host: HTMLElement,
  display: Display,
  sim: Sim,
  loop: Loop,
  tuning: Tuning,
  /** The quality tier to draw at (PH3.3, DEC-0104); T3 if not given. */
  tier?: () => Tier,
): Play {
  const queue = new CommandQueue();
  const flock = new FlockView(sim.queries);
  const thrusts = sim.createEventReader([EventType.Thrust]);
  const contacts = sim.createEventReader([EventType.Contact]);
  const outs = sim.createEventReader([EventType.SparkOut]);
  const gathered = sim.createEventReader([EventType.Gathered]);
  const motesTaken = sim.createEventReader([EventType.MoteTaken]);
  const beaconEvents = sim.createEventReader([EventType.BeaconFed, EventType.BeaconLit]);
  const taps = createTapSorter(tuning.input);
  const point = { x: 0, y: 0 };
  const place = { x: 0, y: 0 };
  const markerPlace: MarkerPlace = { x: 0, y: 0, gx: 0, gy: 0, r: 0 };
  const groups: GroupList = createGroupList();
  /** The selected groups (CTL-16, DEC-0072): 0 is yours. */
  let selected = new Set<number>([0]);
  /** The group whose info is open, or -1. */
  let infoGroup = -1;
  /** The split card: the group, the share splitting off and the new group's colour. */
  let splitting: { group: number; share: number; colour: number } | undefined;
  /** The chooser: the world point it sends to, and whether it calls groups back instead. */
  let chooser: { x: number; y: number; back: boolean } | undefined;
  let press: Press | undefined;
  /**
   * Lead (CTL-21, DEC-0082): when the finger touched, page time ms, while it may still become a
   * hold that brakes; and whether a `brake` is on.
   */
  let leadPress: number | undefined;
  let braking = false;
  /** The speed when braking began, for the toast's bar. */
  let brakeFrom = 0;
  const leaderNow = createLeaderSummary();
  /** Ends braking, if it is on. */
  const stopBraking = (): void => {
    if (!braking) return;
    braking = false;
    queue.push({ t: 'brake', on: false });
  };
  let lastTap: LastTap | undefined;
  /** A split sent and not yet seen: the groups before it, so the new one can be selected. */
  let splitBefore: Set<number> | undefined;
  /** Which group each group was joining last frame, so a selection follows it there. */
  const lastInto = new Int8Array(MAX_GROUPS).fill(-1);
  /** Which sparks the split card would take, for its preview glow (UI-007). */
  let chosen = new Uint8Array(0);

  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const applyMotion = (): void => {
    loop.reducedMotion = motionQuery.matches;
  };
  applyMotion();
  motionQuery.addEventListener('change', applyMotion);

  /** Where group `id` is in this frame's list, or -1. */
  const indexOf = (id: number): number => {
    for (let k = 0; k < groups.count; k++) if (groups.id[k] === id) return k;
    return -1;
  };
  const sizeOf = (id: number): number => groups.size[indexOf(id)] ?? 0;
  const nameOf = (id: number): string => (id === 0 ? 'your flock' : sim.queries.getGroupName(id));
  /** The selected groups still in use, in the order they were selected. */
  const selectedList = (): number[] => [...selected].filter((id) => indexOf(id) >= 0);
  /** "Vega", "Vega and Lyra", "3 groups". */
  const who = (list: readonly number[]): string =>
    list.length === 1
      ? nameOf(list[0] ?? 0)
      : list.length === 2
        ? `${nameOf(list[0] ?? 0)} and ${nameOf(list[1] ?? 0)}`
        : `${list.length} groups`;
  const moving = (id: number): boolean => {
    const k = indexOf(id);
    return k >= 0 && groups.moving[k] === 1;
  };

  const ui = createGroupUi(host, {
    split() {
      const list = selectedList();
      const id = list[0];
      if (list.length !== 1 || id === undefined || sizeOf(id) < 2) return;
      closeInfo();
      splitting = { group: id, share: 0.5, colour: sim.queries.getNextGroupColour() };
    },
    merge() {
      const list = selectedList();
      if (list.length < 2) return;
      queue.push({ t: 'merge', groups: list });
      // As the sim chooses: yours if among them, else the biggest (the first of equals).
      let into = list.includes(0) ? 0 : (list[0] ?? 0);
      if (into !== 0) for (const id of list) if (sizeOf(id) > sizeOf(into)) into = id;
      selected = new Set([into]);
      infoGroup = into;
    },
    info() {
      const list = selectedList();
      if (list.length !== 1) return;
      infoGroup = infoGroup === list[0] ? -1 : (list[0] ?? -1);
      if (infoGroup < 0) ui.hideInfo();
    },
    splitGo(share) {
      if (!splitting) return;
      const plan = splitPlan(splitting.group, share);
      if (plan) {
        queue.push({
          t: 'split',
          group: splitting.group,
          count: plan.count,
          x: place.x,
          y: place.y,
        });
        splitBefore = new Set(Array.from(groups.id.subarray(0, groups.count)));
      }
      closeSplit();
    },
    splitCancel: () => closeSplit(),
    splitShare(share) {
      if (splitting) splitting.share = share;
    },
    rename(name) {
      if (infoGroup >= 0) queue.push({ t: 'name', group: infoGroup, name });
    },
    recolour(colour) {
      if (infoGroup > 0) queue.push({ t: 'colour', group: infoGroup, colour });
    },
    infoClose: () => closeInfo(),
    chooseGo(list) {
      if (!chooser) return;
      selected = new Set(list);
      go(list, chooser.back, chooser.x, chooser.y);
      closeChooser();
    },
    chooseCancel: () => closeChooser(),
  });
  const closeInfo = (): void => {
    infoGroup = -1;
    ui.hideInfo();
  };
  const closeSplit = (): void => {
    splitting = undefined;
    ui.hideSplit();
    scene.setSplit(undefined);
  };
  const closeChooser = (): void => {
    chooser = undefined;
    ui.hideChooser();
  };

  /**
   * How many a split of `share` takes from group `id`, never its leader (for yours, never you),
   * and where the new group goes, into `place` (DEC-0072, UI-007).
   */
  const splitPlan = (id: number, share: number): { count: number; size: number } | undefined => {
    const k = indexOf(id);
    const size = groups.size[k] ?? 0;
    if (k < 0 || size < 2) return undefined;
    const base = id === 0 ? size - 1 : size;
    const count = Math.min(size - 1, Math.max(1, Math.round(share * base)));
    const { cssWidth: w, cssHeight: h } = display.size;
    scene.toScreen(groups.cx[k] ?? 0, groups.cy[k] ?? 0, point);
    splitPlace(
      {
        group: id,
        x: groups.cx[k] ?? 0,
        y: groups.cy[k] ?? 0,
        stayRadius: groupRadius(size - count - 1),
        newRadius: groupRadius(count - 1),
        gap: tuning.group.splitGap,
        groups,
        onLeft: point.x < w / 2,
        onScreen: (x, y) => {
          scene.toScreen(x, y, point);
          return point.x > 40 && point.x < w - 40 && point.y > 100 && point.y < h - 110;
        },
      },
      place,
    );
    return { count, size };
  };
  /** How wide a group with this many followers is (sim/groups/system.ts). */
  const groupRadius = (followers: number): number =>
    sim.queries.getGroupRadius(Math.max(0, followers));

  /** Sends groups `list` to world point `x`, `y`, or calls them back to you (DEC-0072). */
  const go = (list: readonly number[], back: boolean, x: number, y: number): void => {
    if (back) {
      for (const id of list) if (id !== 0) queue.push({ t: 'join', group: id });
      scene.touched(0, false);
    } else {
      for (const id of list) queue.push({ t: 'send', x, y, group: id });
      scene.sent(x, y);
    }
    closeInfo();
  };

  /** A hold let go before the chooser opened: the selected groups go (UI-007). */
  const releaseHold = (x: number, y: number): void => {
    const back = scene.onLeader(x, y);
    const list = selectedList().filter((id) => !back || id !== 0);
    if (list.length === 0) return;
    scene.toWorld(x, y, point);
    go(list, back, point.x, point.y);
  };

  /** The hold reached `send.holdChoose`: the chooser opens beside its point (UI-007). */
  const openChooser = (at: Press): void => {
    at.choosing = true;
    const back = scene.onLeader(at.x, at.y);
    scene.toWorld(at.x, at.y, point);
    chooser = { x: point.x, y: point.y, back };
    closeInfo();
    closeSplit();
    ui.hideToast();
    const rows: ChooserRow[] = [];
    for (let k = 0; k < groups.count; k++) {
      const id = groups.id[k] ?? 0;
      if (back && id === 0) continue;
      rows.push({
        id,
        name: id === 0 ? sim.queries.getGroupName(0) : sim.queries.getGroupName(id),
        colour: groups.colour[k] ?? 0,
        size: groups.size[k] ?? 0,
      });
    }
    const ticked = selectedList().filter((id) => !back || id !== 0);
    ui.showChooser(
      back ? 'Who comes back to you?' : 'Who goes here?',
      back ? 'Call back' : 'Send',
      rows,
      ticked,
    );
  };

  /** Switches mode at screen `x`, `y` (CTL-13). */
  const switchMode = (x: number, y: number): void => {
    const next: PlayMode = scene.mode === 'lead' ? 'send' : 'lead';
    // The switch ends braking in the sim too (DEC-0082).
    braking = false;
    leadPress = undefined;
    queue.push({ t: 'mode', mode: next });
    scene.setMode(next, x, y);
    taps.clear();
    lastTap = undefined;
    press = undefined;
    selected = new Set([0]);
    closeInfo();
    closeSplit();
    closeChooser();
    ui.hideToast();
  };

  /** A tap in Send, lifted at page time `time` ms (DEC-0072, UI-007). */
  const tapSend = (time: number, x: number, y: number): void => {
    if (chooser) {
      closeChooser();
      return;
    }
    if (splitting) {
      closeSplit();
      return;
    }
    const marked = scene.markerAt(x, y);
    const hit = marked >= 0 ? marked : scene.groupAt(x, y);
    const last = lastTap;
    if (last) {
      const gap = time - last.time;
      const stop =
        hit >= 0 && hit === last.group && gap < tuning.send.stopTapGap * 1000 && moving(hit);
      const near = Math.hypot(x - last.x, y - last.y) < tuning.input.doubleTapReach;
      if (stop || (gap < tuning.input.doubleTapWindow && near)) {
        // The second tap: undo the first's change, then stop the group or switch mode.
        selected = new Set(last.selected);
        infoGroup = last.info;
        lastTap = undefined;
        if (stop) {
          queue.push({ t: 'stop', group: hit });
          scene.touched(hit, true);
        } else switchMode(x, y);
        return;
      }
    }
    lastTap = { time, x, y, group: hit, selected: [...selected], info: infoGroup };
    if (scene.onArrow(x, y)) {
      scene.recentre();
      return;
    }
    if (hit >= 0) {
      if (selected.has(hit)) selected.delete(hit);
      else selected.add(hit);
      scene.touched(hit, false);
      return;
    }
    if (infoGroup >= 0) {
      closeInfo();
      return;
    }
    selected.clear();
  };

  /** The finger's last position, so a drag in Send moves the camera by each step of it. */
  let lastX = 0;
  let lastY = 0;
  /** The pan finger's recent places, so a pan lifted while moving slides on (CTL-22). */
  const flingTrack = createFlingTracker();
  const flingOut = { x: 0, y: 0 };

  const gesture = attachGesture(host, tuning, {
    start(x, y) {
      lastX = x;
      lastY = y;
      // A touch catches a sliding camera (CTL-22) and ends a beacon moment's zoom out (WLD-13).
      scene.fling(0, 0);
      scene.interrupt();
      flingTrack.reset();
      flingTrack.add(x, y, gesture.pressTime);
      loop.slowTime = scene.mode === 'lead';
      press = scene.mode === 'send' ? { x, y, t0: gesture.pressTime, choosing: false } : undefined;
      leadPress = scene.mode === 'lead' ? gesture.pressTime : undefined;
    },
    move(x, y, dragging, time) {
      flingTrack.add(x, y, time);
      // In Send a drag past the dead zone moves the camera (a shorter one may still be a tap or
      // a hold); once the chooser is open the finger moves nothing.
      if (scene.mode === 'send' && dragging && !press?.choosing) {
        press = undefined;
        scene.pan(x - lastX, y - lastY);
      }
      // In Lead a finger that moves off is a swipe, not a hold: braking ends (DEC-0082).
      if (dragging) {
        leadPress = undefined;
        stopBraking();
      }
      lastX = x;
      lastY = y;
    },
    end(reading, tap) {
      loop.slowTime = false;
      const held = press;
      press = undefined;
      leadPress = undefined;
      if (scene.mode === 'lead') {
        // A hold that braked ends on lifting; it is not a tap (DEC-0082).
        if (braking) {
          stopBraking();
          return;
        }
        if (tap) tapped(gesture.liftTime, gesture.x, gesture.y);
        else if (!reading.isTap) {
          queue.push({ t: 'thrust', angle: reading.angle, strength: reading.strength });
        }
        return;
      }
      if (!tap && !held) {
        // A pan (Send): lifted while still moving, the camera slides on (CTL-22, DEC-0117).
        flingTrack.release(gesture.x, gesture.y, gesture.liftTime, tuning.camera, flingOut);
        scene.fling(flingOut.x, flingOut.y);
        return;
      }
      if (!tap || !held || held.choosing) return;
      const seconds = (gesture.liftTime - held.t0) / 1000;
      if (holdStage(seconds, tuning.send) === 'tap') tapSend(gesture.liftTime, held.x, held.y);
      else releaseHold(held.x, held.y);
    },
    cancel() {
      loop.slowTime = false;
      leadPress = undefined;
      stopBraking();
      if (!press?.choosing) press = undefined;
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
    ...(tier ? { tier } : {}),
  });

  /**
   * A tap in Lead, lifted at page time `time`: the second of a double tap switches mode at once
   * (CTL-13). A single tap does nothing: the tap that cut the engine (DEC-0069) went with
   * DEC-0080, as a swipe leaves no thrust on.
   */
  const tapped = (time: number, x: number, y: number): void => {
    if (taps.tap(time, x, y)) switchMode(x, y);
  };

  /** Keeps the selection and info on groups that still exist: a group that joined another hands them on. */
  const followGroups = (): void => {
    for (const id of [...selected]) {
      if (indexOf(id) >= 0) continue;
      selected.delete(id);
      const into = lastInto[id] ?? -1;
      if (into >= 0 && indexOf(into) >= 0) selected.add(into);
    }
    if (infoGroup >= 0 && indexOf(infoGroup) < 0) {
      const into = lastInto[infoGroup] ?? -1;
      infoGroup = into >= 0 && indexOf(into) >= 0 ? into : -1;
    }
    lastInto.fill(-1);
    for (let k = 0; k < groups.count; k++) lastInto[groups.id[k] ?? 0] = groups.into[k] ?? -1;
  };

  /** What a group is doing, for its info (UI-007). */
  const statusOf = (id: number): string => {
    const k = indexOf(id);
    const safe = Math.max(1, tuning.send.safeSpeed);
    const seconds = (d: number): number => Math.max(1, Math.ceil(d / safe));
    let incoming = 0;
    let first = -1;
    let farthest = 0;
    for (let j = 0; j < groups.count; j++) {
      if (groups.into[j] !== id || groups.moving[j] !== 1) continue;
      if (first < 0) first = groups.id[j] ?? -1;
      incoming++;
      farthest = Math.max(
        farthest,
        Math.hypot(
          (groups.x[j] ?? 0) - (groups.x[k] ?? 0),
          (groups.y[j] ?? 0) - (groups.y[k] ?? 0),
        ),
      );
    }
    if (incoming > 0) {
      const names = incoming > 1 ? `${incoming} groups` : sim.queries.getGroupName(first);
      return `${names} joining · about ${seconds(farthest)} s`;
    }
    const d = Math.hypot(
      (groups.toX[k] ?? 0) - (groups.x[k] ?? 0),
      (groups.toY[k] ?? 0) - (groups.y[k] ?? 0),
    );
    const into = groups.into[k] ?? -1;
    if (groups.moving[k] === 1 && into >= 0) {
      return `Joining ${into === 0 ? 'you' : sim.queries.getGroupName(into)} · about ${seconds(d)} s · double tap it to stop`;
    }
    if (groups.moving[k] === 1) return `On the way · about ${seconds(d)} s · double tap it to stop`;
    if (id === 0) return groups.kind[k] === GroupKind.yours ? 'You lead them · resting' : 'Resting';
    return 'Resting';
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
      outs.open();
      while (outs.next()) scene.wentOut(outs.sparkId);
      // A spark that was waiting on its own is found again: a glint (UI-012, DEC-0093).
      gathered.open();
      while (gathered.next()) scene.found(gathered.sparkId);
      // A loose light mote gathered: drawn into the spark that touched it (Absorb, UI-014).
      motesTaken.open();
      while (motesTaken.next()) scene.gathered(motesTaken.sparkId, motesTaken.rockId);
      // Light poured into a beacon flies to it; a beacon lit flares and the moment begins (UI-017).
      beaconEvents.open();
      while (beaconEvents.next()) {
        if (beaconEvents.type === EventType.BeaconLit) scene.beaconLit(beaconEvents.rockId);
        else scene.beaconFed(beaconEvents.rockId);
      }
      // A split just made: its new group is selected (UI-007).
      if (splitBefore) {
        sim.queries.getGroups(groups);
        for (let k = 0; k < groups.count; k++) {
          const id = groups.id[k] ?? 0;
          if (!splitBefore.has(id)) selected = new Set([id]);
        }
        splitBefore = undefined;
      }
    },
    render(alpha) {
      const now = performance.now();
      // Real time since the last frame, capped so a stall doesn't skip effects.
      const seconds = lastRender === undefined ? 0 : Math.min(0.1, (now - lastRender) / 1000);
      const lastFrame = lastRender;
      lastRender = now;
      sim.queries.getGroups(groups);
      followGroups();
      const send = scene.mode === 'send';
      const list = selectedList();

      // A hold (UI-007): the toast and the lines from the groups to the finger, then the chooser.
      let holding: number[] | undefined;
      if (send && press && !press.choosing && gesture.active && !gesture.dragging) {
        const held = (now - press.t0) / 1000;
        const stage = holdStage(held, tuning.send);
        if (stage === 'choose') openChooser(press);
        else if (stage === 'send') {
          const back = scene.onLeader(press.x, press.y);
          holding = list.filter((id) => !back || id !== 0);
          const none = holding.length === 0;
          ui.toast(
            none ? 'Nothing selected' : `${back ? 'Call back' : 'Send'} ${who(holding)}`,
            none ? 'keep holding to choose who goes' : 'let go to send · hold on to choose',
            holdProgress(held, tuning.send),
            none,
          );
        }
      }
      // Lead: a finger held still brakes until it lifts or moves (CTL-21, DEC-0082, UI-010).
      let brakeToast = false;
      // It must have been held past input.brakeHold already at the last frame: after a long frame
      // the finger's moves are handled only now, so a swipe must not brake first (DEC-0087).
      if (!send && leadPress !== undefined && gesture.active && !gesture.dragging && !braking) {
        if (lastFrame !== undefined && (lastFrame - leadPress) / 1000 >= tuning.input.brakeHold) {
          braking = true;
          queue.push({ t: 'brake', on: true });
          brakeFrom = Math.max(1, sim.queries.getLeader(leaderNow).speed);
        }
      }
      if (!send && braking) {
        const speed = sim.queries.getLeader(leaderNow).speed;
        const stopped = speed < 0.5;
        ui.toast(
          stopped ? 'Stopped' : 'Braking',
          stopped ? 'lift to let go' : 'lift to coast',
          stopped ? 1 : 1 - Math.min(1, speed / brakeFrom),
          false,
          true,
        );
        brakeToast = true;
      }
      if (!holding && !brakeToast) ui.hideToast();
      if (holding && press)
        scene.setHold({ x: press.x, y: press.y, world: false, groups: holding });
      else if (chooser)
        scene.setHold({ x: chooser.x, y: chooser.y, world: true, groups: ui.chosen });
      else scene.setHold(undefined);

      // The split card and its preview.
      if (splitting && indexOf(splitting.group) < 0) closeSplit();
      if (splitting && send) {
        const plan = splitPlan(splitting.group, splitting.share);
        if (plan) {
          const n = sim.queries.getSparkCount();
          if (chosen.length < n) chosen = new Uint8Array(n);
          sim.queries.chooseSplit(splitting.group, plan.count, chosen);
          const k = indexOf(splitting.group);
          const yours = splitting.group === 0;
          scene.setSplit({
            group: splitting.group,
            chosen,
            newColour: splitting.colour,
            x: place.x,
            y: place.y,
            radius: groupRadius(plan.count - 1),
          });
          ui.showSplit({
            name: sim.queries.getGroupName(splitting.group),
            stay: plan.size - plan.count - (yours ? 1 : 0),
            off: plan.count,
            yours,
            colour: groups.colour[k] ?? 0,
            newColour: splitting.colour,
            share: splitting.share,
          });
        } else closeSplit();
      }

      // The floating buttons, and the info popup, which follows the one group selected.
      const one = list.length === 1;
      if (infoGroup >= 0 && !(one && list[0] === infoGroup)) closeInfo();
      ui.buttons(
        !send || list.length === 0 || splitting || chooser ? 'none' : one ? 'split' : 'merge',
        infoGroup >= 0,
      );
      scene.setSelection(selected);
      scene.draw(alpha, seconds);
      if (infoGroup >= 0 && send) {
        const k = indexOf(infoGroup);
        const size = groups.size[k] ?? 0;
        ui.showInfo({
          name: sim.queries.getGroupName(infoGroup),
          colour: groups.colour[k] ?? 0,
          count: infoGroup === 0 ? `you + ${Math.max(0, size - 1)}` : String(size),
          status: statusOf(infoGroup),
          yours: infoGroup === 0,
        });
        if (scene.markerOf(infoGroup, markerPlace)) {
          ui.placeInfo(markerPlace.x, markerPlace.y, markerPlace.gx, markerPlace.gy, markerPlace.r);
        }
      }
      if (chooser) {
        scene.toScreen(chooser.x, chooser.y, point);
        ui.placeChooser(point.x, point.y);
      }
    },
    get zoom() {
      return scene.camera.zoom;
    },
    get mode() {
      return scene.mode;
    },
    get skyDraws() {
      return scene.skyDraws;
    },
    get selected() {
      return selectedList();
    },
    get panels() {
      return {
        split: ui.splitOpen,
        info: ui.infoOpen,
        chooser: ui.chooserOpen,
        toast: !!press && !press.choosing && gesture.active,
      };
    },
    toScreen(x, y) {
      const out = { x: 0, y: 0 };
      scene.toScreen(x, y, out);
      return out;
    },
    queue: (command) => queue.push(command),
    destroy() {
      ui.destroy();
      gesture.destroy();
      motionQuery.removeEventListener('change', applyMotion);
      scene.destroy();
    },
  };
}
