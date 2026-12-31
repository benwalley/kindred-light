import type { Tuning } from '../config/tuning';
import { attachGesture } from '../input/gesture';
import { createTapSorter } from '../input/taps';
import { createFlingTracker } from '../input/fling';
import type { Display } from '../render/display';
import { FlockView } from '../render/flock-view';
import { createPlayScene } from '../render/play-scene';
import type { Tier } from '../render/quality/tiers';
import { createGroupUi, type ChooserRow } from '../render/group-ui';
import { createPlanetCard, type PlanetCardChoice } from '../render/planet-card';
import { createNotice, createRockCard, type RockCardChoice } from '../render/rock-card';
import { crystalLook, fmt } from '../render/crystal-look';
import { createMapCard } from '../render/map-card';
import type { MapMark } from '../render/map/map-marks';
import { groupCss } from '../render/group-colours';
import { RING_PLANET_HUES } from '../render/textures';
import { mapCardView } from './map-cards';
import { createJournal, readMotion } from './journal';
import type { MotionChoice } from '../render/journal-ui';
import type { DevicePrefs } from '../platform/device-prefs';
import type { Quality } from './quality/quality';
import type { World } from './world';
import { holdProgress, holdStage } from '../input/hold';
import type { MarkerPlace, PlanetHit, SceneSkyDraws } from '../render/play-scene';
import { createHome as emptyHome, type Home } from '../sim/state';
import {
  createGroupList,
  createLeaderSummary,
  createOrderSummary,
  createPlanetGloom,
  createRockSite,
  EventType,
  GloomStatus,
  GroupKind,
  HeldChoice,
  holdsOf,
  HomePhase,
  MAX_GROUPS,
  roomOn,
  START_PLANET_ID,
  START_PLANET_LOOK,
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
 *     first); on the edge arrow it glides the camera back to the group you flew last. The second tap of a double
 *     tap undoes the first's selection before it stops a group or switches mode.
 *   - A **hold** on one spot, from `send.holdSend`: the toast says who would go, with lines
 *     from them to the finger; let go and the selected groups go there (`send`, one each), or
 *     on a group they join it (`join`, DEC-0131). From `send.holdChoose` the chooser opens.
 *   - The **floating buttons**: Split (one group), Merge (several), Info (one).
 *   Switching to Lead flies the selected group (the biggest of several; with none, the one you
 *   flew last; DEC-0131), closes everything and selects it. If the group you fly is gone, play
 *   switches to Send; if everything is lost before home is settled, a new world begins. Which groups are
 *   selected is view state, never a command (DEC-0068).
 * - **The planet card** (CTL-23, DEC-0119, DEC-0121, PH4.4): in Lead, a single tap on home while
 *   the leader of the group you fly orbits it (within `home.orbitReach` of its surface); in Send, a tap on home from
 *   anywhere. Both wait out a double tap, so switching mode never opens it. Put sparks on (the group
 *   you fly's, or in Send a chosen group's: `putOn`) or take its sparks off into a group orbiting there or a new
 *   group beside it (`takeOff`). Switching mode closes it, and so in Lead does leaving orbit.
 *   On home, its crystal row sets a crystal from your stores into it for good (`setCrystal`, PH4.7).
 * - **The glowing rocks' card** (PH4.7, DEC-0127, DEC-0128, UI-021 rev 2): in Lead, a single tap on
 *   a group of glowing rocks the group you fly is near (within `crystals.leadReach`); in Send, a tap on one
 *   from anywhere, waiting out a double tap. Pick who goes and "Mine": the groups are sent there
 *   (`send`; in Lead, the group you fly is already there) and set to mine it (`mine`). A crystal found
 *   flies to the Journal glyph, which glows, with a short notice.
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
  /** The selected groups, and which popups are open, for debug tools and tests. */
  readonly selected: readonly number[];
  readonly panels: {
    split: boolean;
    info: boolean;
    chooser: boolean;
    toast: boolean;
    card: boolean;
    /** The map's card (PH4.6). */
    mapCard: boolean;
    /** The glowing rocks' card (PH4.7). */
    rocks: boolean;
  };
  /** How far into the map the camera is, 0 play to 1 map (PH4.6), for debug tools and tests. */
  readonly mapness: number;
  /** The map's mark under screen point `x`, `y`, for debug tools and tests. */
  mapMarkAt(x: number, y: number): MapMark | undefined;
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

/** A freed planet's Held card opens itself this long after it is freed, s (UI-026 rev 3). */
const HELD_CARD_AFTER = 1.6;
/** In Lead, the planet card closes this long after the group you fly leaves orbit round home, s. */
const CARD_AWAY = 1.2;
/** Everything lost: the notice shows this long before the new world begins, ms (DEC-0131). */
const LOST_WAIT = 3500;
/** A tap finds glowing rocks this close to one, screen px (PH4.7). */
const ROCK_HIT = 22;
/** A found crystal reaches the Journal glyph this long after its rock is mined, ms (Rise). */
const CRYSTAL_ARRIVES = 2900;
const NUMBER_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
/** "five", or "12" past nine. */
const numberWord = (n: number): string => NUMBER_WORDS[n] ?? String(n);
const capital = (w: string): string => w.charAt(0).toUpperCase() + w.slice(1);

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
  /** For the Journal's Settings and World page (PH4.6): the quality, the world and its save, this device's preferences. */
  extras: { quality?: Quality; world?: World; prefs?: DevicePrefs } = {},
): Play {
  const queue = new CommandQueue();
  // Play always opens in Lead, on the group you flew last: a world saved in Send (PH4.5) is put
  // back to Lead (DEC-0131). With no group left, it switches to Send on the first frame.
  if (sim.queries.getOrder(createOrderSummary()).kind !== 'lead') {
    queue.push({ t: 'mode', mode: 'lead' });
  }
  const startLed = sim.queries.getLeader(createLeaderSummary()).group;
  const flock = new FlockView(sim.queries);
  const thrusts = sim.createEventReader([EventType.Thrust]);
  const contacts = sim.createEventReader([EventType.Contact]);
  const outs = sim.createEventReader([EventType.SparkOut]);
  // Shades that go out in a fight burst where they were (PH5.3, UI-024).
  const shadeOuts = sim.createEventReader([EventType.ShadeOut]);
  const gathered = sim.createEventReader([EventType.Gathered]);
  const motesTaken = sim.createEventReader([EventType.MoteTaken]);
  const beaconEvents = sim.createEventReader([EventType.BeaconFed, EventType.BeaconLit]);
  const homeEvents = sim.createEventReader([
    EventType.TakeOff,
    EventType.Landed,
    EventType.HomeSettled,
  ]);
  const rockEvents = sim.createEventReader([EventType.RockMined, EventType.CrystalSet]);
  // A Gloom planet freed, and light given to its Held (PH5.4, GLM-33, GLM-41).
  const gloomEvents = sim.createEventReader([EventType.GloomFreed, EventType.HeldGiven]);
  const raidEvents = sim.createEventReader([
    EventType.RaidWarned,
    EventType.RaidOver,
    EventType.PlanetTaken,
  ]);
  const taps = createTapSorter(tuning.input);
  const point = { x: 0, y: 0 };
  const place = { x: 0, y: 0 };
  const markerPlace: MarkerPlace = { x: 0, y: 0, gx: 0, gy: 0, r: 0 };
  const groups: GroupList = createGroupList();
  /** The selected groups (CTL-16, DEC-0072); no group is yours (DEC-0131). */
  let selected = new Set<number>(startLed >= 0 ? [startLed] : []);
  /** The group whose info is open, or -1. */
  let infoGroup = -1;
  /** The split card: the group, the share splitting off and the new group's colour. */
  let splitting: { group: number; share: number; colour: number } | undefined;
  /** The chooser: the world point it sends to, or the group it calls groups to (-1 for none). */
  let chooser: { x: number; y: number; into: number } | undefined;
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
  /** The group you fly, or flew last (`led`, DEC-0131), or -1 with none. */
  const ledId = (): number => sim.queries.getLeader(leaderNow).group;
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
  /**
   * The planet card (CTL-23): open or not, where it was opened (Lead while orbiting, Send from
   * anywhere), which way, how many (remembered each way), whose sparks go on in Send, where
   * sparks taken off go (a group, or -1 for a new one), and how long it has been out of orbit.
   */
  const card = {
    open: false,
    /** The planet it is about (PH5.4): home, another you hold, an empty one or the Gloom's. */
    planet: { id: START_PLANET_ID, x: 0, y: 0, r: 0, look: START_PLANET_LOOK } as PlanetHit,
    mode: 'lead' as PlayMode,
    dir: 'on' as 'on' | 'off',
    n: 1,
    lastN: { on: 1, off: 1 },
    from: 0,
    dest: -1,
    away: 0,
    /** Attacking a Gloom planet (PH5.4): whose sparks, and how many (0: all that can). */
    attackFrom: 0,
    attackN: 0,
    /** The Held (PH5.4): Give them light open, and how much. */
    giving: false,
    give: 0,
  };
  /** The map's card (PH4.6, UI-020): the mark it is about, while open. */
  let mapCardMark: MapMark | undefined;
  /** The finger touched down on the map: a drag moves the camera, in Lead too (DEC-0126). */
  let mapDrag = false;
  /** A tap on a planet in Send, waiting out a double tap: when, the selection before it, where. */
  let planetTap: { time: number; selected: number[]; tap: LastTap; planet: PlanetHit } | undefined;
  /** The planet a tap found (PH5.4). */
  const hitPlanet: PlanetHit = { id: 0, x: 0, y: 0, r: 0, look: 0 };
  /** The card planet's Gloom (PH5.4). */
  const cardGloom = createPlanetGloom();
  /**
   * Planets you have attacked, by ID, so a freed one's card can open on its Held (PH5.4, UI-026
   * rev 3); each forgotten once freed. At most a few: one per attack pressed.
   */
  const attacked = new Map<number, PlanetHit>();
  /** A freed planet's Held card, to open at `at` (page ms), as in UI-026 rev 3. */
  let heldCard: { at: number; planet: PlanetHit } | undefined;
  /** A planet nobody holds yet, as the card reads it. */
  const noHold = emptyHome();
  /**
   * The glowing rocks' card (PH4.7): open or not, on which group of rocks, where it was opened,
   * who is picked to go, and how long the group you fly has been away from them (Lead).
   */
  const rocksCard = {
    open: false,
    site: -1,
    mode: 'lead' as PlayMode,
    picked: new Set<number>(),
    away: 0,
  };
  /** A tap on glowing rocks in Send, waiting out a double tap. */
  let rockTap: { time: number; selected: number[]; tap: LastTap; site: number } | undefined;
  const rockSite = createRockSite();
  /** The planet card's crystal row (PH4.7): your stores open in it, and the crystal picked. */
  const crystalRow = { choosing: false, chosen: -1 };
  /** Found crystals on their way to the glyph: when each arrives, page ms, and its kind. */
  const arriving: { at: number; kind: number }[] = [];
  const notice = createNotice(host);
  /** The Journal glyph's middle, which found crystals fly to (set once the Journal exists). */
  const glyph: { at?: () => { x: number; y: number } | undefined } = {};

  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  /** Motion as chosen in the Journal's Settings (PH4.6): as the phone says, less or full. */
  let motion: MotionChoice = readMotion(extras.prefs);
  const reduced = (): boolean => motion === 'less' || (motion === 'phone' && motionQuery.matches);
  const applyMotion = (): void => {
    if (motion === 'phone') delete document.documentElement.dataset['motion'];
    else document.documentElement.dataset['motion'] = motion;
    loop.reducedMotion = reduced();
  };
  applyMotion();
  motionQuery.addEventListener('change', applyMotion);

  /** Where group `id` is in this frame's list, or -1. */
  const indexOf = (id: number): number => {
    for (let k = 0; k < groups.count; k++) if (groups.id[k] === id) return k;
    return -1;
  };
  const sizeOf = (id: number): number => groups.size[indexOf(id)] ?? 0;
  const nameOf = (id: number): string => sim.queries.getGroupName(id);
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
      closeCard();
      splitting = { group: id, share: 0.5, colour: sim.queries.getNextGroupColour() };
    },
    merge() {
      const list = selectedList();
      if (list.length < 2) return;
      queue.push({ t: 'merge', groups: list });
      // As the sim chooses: the biggest (the first of equals; DEC-0131).
      let into = list[0] ?? 0;
      for (const id of list) if (sizeOf(id) > sizeOf(into)) into = id;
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
      if (infoGroup >= 0) queue.push({ t: 'colour', group: infoGroup, colour });
    },
    infoClose: () => closeInfo(),
    chooseGo(list) {
      if (!chooser) return;
      selected = new Set(list);
      go(list, chooser.into, chooser.x, chooser.y);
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

  /* ---------- The planet card (CTL-23, DEC-0119, DEC-0121) ---------- */
  const planetCard = createPlanetCard(host, {
    dir(dir) {
      card.dir = dir;
      card.n = card.lastN[dir];
    },
    from(id) {
      card.from = id;
    },
    count(n) {
      card.n = n;
      card.lastN[card.dir] = n;
    },
    quick(share) {
      card.n = Math.max(1, Math.round(cardMost() * share));
      card.lastN[card.dir] = card.n;
    },
    dest(id) {
      card.dest = id;
    },
    go: () => cardGo(),
    close: () => closeCard(),
    choose() {
      crystalRow.choosing = !crystalRow.choosing;
      crystalRow.chosen = -1;
    },
    pickCrystal(index) {
      crystalRow.chosen = crystalRow.chosen === index ? -1 : index;
    },
    setCrystal() {
      if (crystalRow.chosen < 0) return;
      queue.push({ t: 'setCrystal', index: crystalRow.chosen, rockId: START_PLANET_ID });
      crystalRow.chosen = -1;
      crystalRow.choosing = false;
    },
    attackFrom(id) {
      card.attackFrom = id;
      card.attackN = 0;
    },
    attackCount(n) {
      card.attackN = n;
    },
    attackQuick(share) {
      card.attackN = Math.max(1, Math.round(attackMost() * share));
    },
    attack() {
      const n = Math.min(card.attackN, attackMost());
      if (n < 1) return;
      const g = attackSource();
      const p = card.planet;
      queue.push({ t: 'attack', rockId: p.id, x: p.x, y: p.y, group: g, count: n });
      attacked.set(p.id, { ...p });
      notice.show(`${nameOf(g)}: ${n} ${n === 1 ? 'spark attacks' : 'sparks attack'}`);
      closeCard();
    },
    pullBack(id) {
      // Back out of the fight, on the side it came from, clear of the planet's alarm.
      const k = indexOf(id);
      if (k < 0) return;
      const p = card.planet;
      const gx = groups.cx[k] ?? p.x;
      const gy = groups.cy[k] ?? p.y + 1;
      const d = Math.hypot(gx - p.x, gy - p.y) || 1;
      const out = p.r + tuning.gloom.alert * 1.25;
      go([id], -1, p.x + ((gx - p.x) / d) * out, p.y + ((gy - p.y) / d) * out);
    },
    take() {
      const p = card.planet;
      queue.push({ t: 'held', rockId: p.id, x: p.x, y: p.y, choice: 'take' });
      closeCard();
    },
    leave() {
      const p = card.planet;
      queue.push({ t: 'held', rockId: p.id, x: p.x, y: p.y, choice: 'leave' });
    },
    giving(open) {
      card.giving = open;
      card.give = 0;
    },
    giveCount(n) {
      card.give = n;
    },
    giveQuick(share) {
      card.give = Math.max(10, Math.round((giveable() * share) / 10) * 10);
    },
    give() {
      const amount = Math.min(card.give, giveable());
      if (amount < 10) return;
      const p = card.planet;
      queue.push({ t: 'give', rockId: p.id, x: p.x, y: p.y, amount });
      card.giving = false;
      closeCard();
    },
  });
  /** Whether the glowing rocks and crystals are on (an optional system, MOD-07). */
  const crystalsOn = (): boolean => sim.queries.getActiveSystems().includes('crystals');
  /** How far a point is from planet `p`'s surface, px (Infinity with no planet). */
  const fromPlanet = (p: PlanetHit, x: number, y: number): number =>
    p.r > 0 ? Math.hypot(x - p.x, y - p.y) - p.r : Infinity;
  /** In Lead, the leader of the group you fly orbits planet `p`: close to its surface (CTL-20). */
  const orbiting = (p: PlanetHit): boolean => {
    sim.queries.getLeader(leaderNow);
    return (
      scene.mode === 'lead' &&
      leaderNow.index >= 0 &&
      fromPlanet(p, leaderNow.x, leaderNow.y) < tuning.home.orbitReach
    );
  };
  /**
   * In Lead, whether planet `p`'s card can open or stay open: orbiting it, or for a Gloom planet or
   * a freed one's Held within `gloom.alert` of it, so you can attack without flying into its ring
   * and choose where you won (PH5.4).
   */
  const nearCard = (p: PlanetHit): boolean => {
    if (orbiting(p)) return true;
    if (scene.mode !== 'lead' || leaderNow.index < 0) return false;
    sim.queries.getPlanetGloom(p.id, p.x, p.y, p.r, p.look, cardGloom);
    return (
      cardGloom.status !== GloomStatus.free &&
      fromPlanet(p, leaderNow.x, leaderNow.y) < Math.max(tuning.home.orbitReach, tuning.gloom.alert)
    );
  };
  /** Whether planet `p` has a card: home (once there is one) or any other (PH5.4). */
  const cardFor = (p: PlanetHit): boolean =>
    p.id !== START_PLANET_ID || tuning.field.startPlanetRadius > 0;
  /** Group slot `k` (in `groups`) is fighting at the card's planet: it stands where attackers do. */
  const fightingHere = (k: number): boolean => {
    const { post, duel } = tuning.gloom;
    const goingThere = groups.kind[k] === GroupKind.goto;
    const x = goingThere ? (groups.toX[k] ?? 0) : (groups.cx[k] ?? 0);
    const y = goingThere ? (groups.toY[k] ?? 0) : (groups.cy[k] ?? 0);
    return fromPlanet(card.planet, x, y) < post + duel + (groups.radius[k] ?? 0) * 0.6 + 24;
  };
  /** The group whose sparks attack: the one you fly in Lead, the one chosen in Send. */
  const attackSource = (): number => (card.mode === 'send' ? card.attackFrom : ledId());
  /** How many of it can attack: none if it is already fighting here (every spark is). */
  const attackMost = (): number => {
    const k = indexOf(attackSource());
    return k < 0 || fightingHere(k) ? 0 : (groups.size[k] ?? 0);
  };
  /**
   * Light your sparks near the card's planet can give its Held, as Gloom gives it (held.ts): each
   * spark in play within `gloom.giveReach` of the surface, what it has above `gloom.giveKeep`.
   * Rounded down to tens, as the slider goes. One pass over the sparks, only while giving is open.
   */
  const giveable = (): number => {
    const { posX, posY, group, light } = sim.queries.getSparkArrays();
    const { giveReach, giveKeep } = tuning.gloom;
    const p = card.planet;
    let total = 0;
    for (let i = 0; i < sim.queries.getSparkCount(); i++) {
      if ((group[i] ?? MAX_GROUPS) >= MAX_GROUPS) continue;
      if (fromPlanet(p, posX[i] ?? 0, posY[i] ?? 0) > giveReach) continue;
      total += Math.max(0, (light[i] ?? 0) - giveKeep);
    }
    return Math.floor(total / 10) * 10;
  };
  /** The card's planet as a planet you hold or might: home, another you hold, or none yet. */
  const cardRec = (): Readonly<Home> =>
    card.planet.id === START_PLANET_ID
      ? sim.queries.getHome()
      : (sim.queries.getHolds().get(card.planet.id) ?? noHold);
  /** How many the card's planet holds (Holds more crystals count, PH4.7). */
  const cardLimit = (): number => {
    const boosted = sim.queries.getTuning();
    return card.planet.id === START_PLANET_ID
      ? Math.round(boosted.home.holds)
      : holdsOf(boosted.home, boosted.field, card.planet.r);
  };
  /** Sparks of group `id` that can go onto a planet or mine: all of them, its leader too (DEC-0133). */
  const free = (id: number): number => Math.max(0, sizeOf(id));
  /** In Send, your groups with sparks that can go on, by slot. */
  const sources = (): PlanetCardChoice[] => {
    const out: PlanetCardChoice[] = [];
    for (let k = 0; k < groups.count; k++) {
      const id = groups.id[k] ?? 0;
      const n = free(id);
      if (n > 0) out.push({ id, label: `${nameOf(id)} · ${n}` });
    }
    return out.sort((a, b) => a.id - b.id);
  };
  /** Your groups orbiting the card's planet (their middle near it), which sparks taken off can join. */
  const groupsHere = (): PlanetCardChoice[] => {
    const out: PlanetCardChoice[] = [];
    for (let k = 0; k < groups.count; k++) {
      const id = groups.id[k] ?? 0;
      if (fromPlanet(card.planet, groups.cx[k] ?? 0, groups.cy[k] ?? 0) > tuning.home.joinReach)
        continue;
      out.push({ id, label: `Join ${nameOf(id)}` });
    }
    return out.sort((a, b) => a.id - b.id);
  };
  /** The group whose sparks go on: the one you fly in Lead, the one chosen in Send. */
  const cardSource = (): number => (card.mode === 'send' ? card.from : ledId());
  /** How many can go on or come off now. */
  const cardMost = (): number => {
    const rec = cardRec();
    return card.dir === 'on'
      ? Math.min(free(cardSource()), roomOn(rec, cardLimit()))
      : rec.ring.length;
  };
  const openCard = (mode: PlayMode, selectedBefore: readonly number[], planet: PlanetHit): void => {
    card.planet = { ...planet };
    const home = cardRec();
    card.open = true;
    card.mode = mode;
    card.away = 0;
    if (mode === 'send') {
      const have = sources();
      const pick = have.find((g) => selectedBefore.includes(g.id)) ?? have[0];
      card.from = pick?.id ?? 0;
      closeInfo();
      closeSplit();
      closeChooser();
    }
    card.dir = home.ring.length > 0 && home.phase === HomePhase.home ? 'off' : 'on';
    card.n = card.lastN[card.dir];
    card.dest = -2;
    card.attackN = 0;
    card.giving = false;
    card.give = 0;
    if (mode === 'send') {
      const pick = selectedBefore.find((id) => indexOf(id) >= 0) ?? groups.id[0] ?? 0;
      card.attackFrom = pick;
    }
    crystalRow.choosing = false;
    crystalRow.chosen = -1;
    closeRocks();
  };
  const closeCard = (): void => {
    card.open = false;
    planetCard.hide();
  };
  /** The card on a Gloom planet: attacking it (PH5.4, GLM-10, UI-026 rev 3). */
  const paintAttack = (): void => {
    const held = cardGloom.held;
    const from: PlanetCardChoice[] = [];
    const back: PlanetCardChoice[] = [];
    for (let k = 0; k < groups.count; k++) {
      const id = groups.id[k] ?? 0;
      const here = fightingHere(k);
      if (here) back.push({ id, label: `Pull ${nameOf(id)} back` });
      if (card.mode !== 'send') continue;
      const n = here ? 0 : (groups.size[k] ?? 0);
      from.push({
        id,
        label: `${nameOf(id)} · ${n}`,
        colour: groupCss(groups.colour[k] ?? 0),
        disabled: n === 0,
      });
    }
    from.sort((a, b) => a.id - b.id);
    back.sort((a, b) => a.id - b.id);
    if (card.mode === 'send' && !from.some((g) => g.id === card.attackFrom && !g.disabled)) {
      card.attackFrom = from.find((g) => !g.disabled)?.id ?? card.attackFrom;
    }
    const max = attackMost();
    if (card.attackN < 1 || card.attackN > max) card.attackN = max;
    const n = card.attackN;
    const k = indexOf(attackSource());
    const there =
      k >= 0 && fromPlanet(card.planet, groups.cx[k] ?? 0, groups.cy[k] ?? 0) < tuning.gloom.alert;
    const note =
      max < 1
        ? 'Every spark of theirs is already fighting here.'
        : `${n < max ? 'The rest stay in orbit and fight what comes out at them. ' : ''}${there ? '' : 'They fly there first.'}`.trim();
    planetCard.show({
      title: card.planet.id === START_PLANET_ID ? 'Home, taken' : 'Gloom planet',
      sub:
        held > 0
          ? `The Gloom holds it · ${held} Held ${held === 1 ? 'spark lives' : 'sparks live'} under it`
          : 'The Gloom holds it',
      need: undefined,
      dir: 'on',
      offDisabled: true,
      from: [],
      fromId: 0,
      max: 1,
      n: 1,
      dest: [],
      destId: -1,
      go: '',
      goDisabled: true,
      note: '',
      attack: { from, fromId: card.attackFrom, max, n, note, back },
    });
  };
  /** The card on a freed planet whose Held live: their choices (PH5.4, GLM-41, UI-026 rev 3). */
  const paintHeld = (): void => {
    const { held, choice, lit } = cardGloom;
    const state =
      choice === HeldChoice.choose
        ? 'The Gloom is gone. What now?'
        : choice === HeldChoice.given
          ? 'Brighter with your light'
          : 'Free, and slowly brightening';
    let giving: { max: number; n: number } | undefined;
    if (card.giving) {
      const max = giveable();
      if (card.give < 10 || card.give > max) card.give = Math.max(10, Math.round(max / 20) * 10);
      giving = { max, n: Math.min(card.give, Math.max(10, max)) };
    }
    planetCard.show({
      title: 'The Held',
      sub: `${held} ${held === 1 ? 'spark' : 'sparks'}${lit < 0.4 ? ', dim' : ''} · ${state}`,
      need: undefined,
      dir: 'on',
      offDisabled: true,
      from: [],
      fromId: 0,
      max: 1,
      n: 1,
      dest: [],
      destId: -1,
      go: '',
      goDisabled: true,
      note: '',
      held: { leave: choice === HeldChoice.choose, giving },
    });
  };
  const paintCard = (): void => {
    const home = cardRec();
    const isHome = card.planet.id === START_PLANET_ID;
    const { x: px, y: py, r: pr, look } = card.planet;
    sim.queries.getPlanetGloom(card.planet.id, px, py, pr, look, cardGloom);
    // Home too, once the Gloom has taken it (PH5.5).
    if (cardGloom.status === GloomStatus.gloom) {
      paintAttack();
      return;
    }
    if (!isHome && cardGloom.status === GloomStatus.held) {
      paintHeld();
      return;
    }
    const need = Math.max(1, Math.round(tuning.home.need));
    // Holds more and Makes faster crystals change these (PH4.7).
    const boosted = sim.queries.getTuning().home;
    const holds = cardLimit();
    const on = home.ring.length;
    const coming = on + home.landing.length;
    const empty = home.phase === HomePhase.empty;
    if (on === 0) card.dir = 'on';
    const from = card.mode === 'send' && card.dir === 'on' ? sources() : [];
    if (from.length > 0 && !from.some((g) => g.id === card.from)) card.from = from[0]?.id ?? 0;
    const max = cardMost();
    card.n = Math.max(max > 0 ? 1 : 0, Math.min(card.n, max));
    let dest: PlanetCardChoice[] = [];
    if (card.dir === 'off') {
      dest = [...groupsHere(), { id: -1, label: 'New group' }];
      if (!dest.some((g) => g.id === card.dest)) card.dest = dest[0]?.id ?? -1;
    }
    const n = card.n;
    const go =
      card.dir === 'off'
        ? `Take ${n} off`
        : !empty
          ? `Put ${n} on`
          : coming + n >= need
            ? n === 1
              ? 'Settle it with 1 spark'
              : `Settle it with ${n}`
            : `Put ${n} on · ${need - coming - n} more needed`;
    const full = roomOn(home, holds) === 0;
    const note =
      card.dir === 'on' && max === 0
        ? full
          ? 'It’s full.'
          : card.mode === 'send'
            ? 'None of your groups has sparks to put on (each keeps its leader).'
            : 'No sparks to put on (the group keeps its leader).'
        : card.mode === 'send' && card.dir === 'on'
          ? 'They fly there at a safe speed and settle into its ring.'
          : '';
    planetCard.show({
      title: empty
        ? 'An empty planet'
        : home.phase === HomePhase.settling
          ? 'Settling…'
          : isHome
            ? 'Home'
            : 'Your planet',
      sub: empty
        ? coming > 0
          ? `${coming} of ${need} on their way or on it`
          : cardGloom.freed
            ? 'Freed · Put sparks on it to make it yours'
            : 'Put sparks on it to make it yours.'
        : `${on} on it · holds ${holds}${home.phase === HomePhase.home ? ` · buds one every ${fmt(boosted.every)} s` : ''}`,
      need: empty ? need : undefined,
      dir: card.dir,
      offDisabled: on === 0,
      from,
      fromId: card.from,
      max,
      n,
      dest,
      destId: card.dest,
      go,
      goDisabled: n < 1,
      note,
      ...(isHome && home.phase === HomePhase.home && crystalsOn()
        ? {
            crystals: {
              set: sim.queries
                .getCrystals()
                .set.filter((c) => c.planet === START_PLANET_ID)
                .map((c) => c.kind),
              stores: sim.queries.getCrystals().stores,
              choosing: crystalRow.choosing,
              chosen: crystalRow.chosen,
            },
          }
        : {}),
    });
  };

  /* ---------- The glowing rocks' card (PH4.7, DEC-0127, DEC-0128, UI-021 rev 2) ---------- */
  const rockCard = createRockCard(host, {
    pick(id) {
      if (rocksCard.picked.has(id)) rocksCard.picked.delete(id);
      else rocksCard.picked.add(id);
    },
    go: () => mineGo(),
    close: () => closeRocks(),
  });
  /** The group of glowing rocks with rocks left under screen point `x`, `y`, or -1. */
  const rocksAt = (x: number, y: number): number => {
    if (!crystalsOn()) return -1;
    scene.toWorld(x, y, point);
    return sim.queries.getRockSiteAt(
      point.x,
      point.y,
      ROCK_HIT / Math.max(0.05, scene.camera.zoom),
    );
  };
  /** In Lead, the leader of the group you fly is near group of rocks `site` (DEC-0128). */
  const nearRocks = (site: number): boolean => {
    sim.queries.getLeader(leaderNow);
    if (leaderNow.index < 0) return false;
    sim.queries.getRockSite(site, rockSite);
    return (
      Math.hypot(leaderNow.x - rockSite.x, leaderNow.y - rockSite.y) <= tuning.crystals.leadReach
    );
  };
  const openRocks = (mode: PlayMode, site: number, selectedBefore: readonly number[]): void => {
    closeCard();
    closeInfo();
    closeSplit();
    closeChooser();
    rocksCard.open = true;
    rocksCard.site = site;
    rocksCard.mode = mode;
    rocksCard.away = 0;
    rocksCard.picked = new Set(
      mode === 'lead' ? [ledId()] : selectedBefore.filter((id) => free(id) > 0),
    );
  };
  function closeRocks(): void {
    rocksCard.open = false;
    rockCard.hide();
  }
  /** The groups picked that can go: each keeps its leader. */
  const rockGoers = (waiting: ReadonlySet<number>): number[] =>
    [...rocksCard.picked].filter((id) => indexOf(id) >= 0 && free(id) > 0 && !waiting.has(id));
  const paintRocks = (): void => {
    const s = sim.queries.getRockSite(rocksCard.site, rockSite);
    const left = s.count - sim.queries.getRocksMined(s.id);
    const job = sim.queries.getCrystals().jobs.find((j) => j.site === s.id);
    const waiting = new Set(job?.wait.map((w) => w.group) ?? []);
    const goers = rockGoers(waiting);
    const choices: RockCardChoice[] = [];
    for (let k = 0; k < groups.count; k++) {
      const id = groups.id[k] ?? 0;
      const n = free(id);
      choices.push({
        id,
        label: `${nameOf(id)} · ${n}`,
        colour: groupCss(groups.colour[k] ?? 0),
        pressed: goers.includes(id),
        disabled: n < 1 || waiting.has(id),
      });
    }
    choices.sort((a, b) => a.id - b.id);
    const total = goers.reduce((sum, id) => sum + free(id), 0);
    const per = Math.max(1, tuning.crystals.perRock);
    let plan = 'Pick who goes';
    if (total > 0 && left > 0) {
      const at = Math.min(left, Math.max(1, Math.floor(total / per)));
      const each = Math.floor(total / at);
      plan =
        at === left
          ? `${left === 1 ? 'The rock' : `All ${numberWord(left)} at once`}, about ${each} to a rock`
          : `${capital(numberWord(at))} at a time, about ${each} to a rock`;
    }
    rockCard.show({
      sub:
        left === 0
          ? 'Mined out'
          : job
            ? 'Your sparks are mining these'
            : `${left} ${left === 1 ? 'rock' : 'rocks'} · what’s inside shows once they’re mined`,
      done: left === 0,
      groups: choices,
      plan,
      go: job ? 'Send them too' : `Mine with ${total} ${total === 1 ? 'spark' : 'sparks'}`,
      goDisabled: total === 0,
    });
  };
  /** "Mine": the groups picked go to the rocks and mine them (PH4.7). */
  const mineGo = (): void => {
    const s = sim.queries.getRockSite(rocksCard.site, rockSite);
    const job = sim.queries.getCrystals().jobs.find((j) => j.site === s.id);
    const goers = rockGoers(new Set(job?.wait.map((w) => w.group) ?? []));
    if (goers.length === 0) return;
    // In Lead the group you fly is beside the rocks already (DEC-0128).
    const here = rocksCard.mode === 'lead' ? ledId() : -1;
    for (const id of goers) {
      if (id === here) continue;
      queue.push({ t: 'send', x: s.x, y: s.y, group: id });
    }
    queue.push({ t: 'mine', site: s.id, groups: goers });
    if (goers.some((id) => id !== here)) scene.sent(s.x, s.y);
    closeRocks();
  };
  /** The card's button: put sparks on, or take them off (PH4.4). */
  const cardGo = (): void => {
    if (card.n < 1) return;
    const p = card.planet;
    if (card.dir === 'on') {
      queue.push({ t: 'putOn', rockId: p.id, group: cardSource(), count: card.n, x: p.x, y: p.y });
      return;
    }
    // A new group goes beside the planet, a quarter turn round from the group you fly, well clear.
    sim.queries.getLeader(leaderNow);
    const a = Math.atan2(leaderNow.y - p.y, leaderNow.x - p.x) + Math.PI / 2;
    const d = p.r + tuning.home.newGap;
    queue.push({
      t: 'takeOff',
      rockId: p.id,
      count: card.n,
      into: card.dest,
      x: p.x + Math.cos(a) * d,
      y: p.y + Math.sin(a) * d,
    });
    if (card.dest < 0) {
      sim.queries.getGroups(groups);
      splitBefore = new Set(Array.from(groups.id.subarray(0, groups.count)));
    }
  };

  /**
   * How many a split of `share` takes from group `id`, never its leader,
   * and where the new group goes, into `place` (DEC-0072, UI-007).
   */
  const splitPlan = (id: number, share: number): { count: number; size: number } | undefined => {
    const k = indexOf(id);
    const size = groups.size[k] ?? 0;
    if (k < 0 || size < 2) return undefined;
    const count = Math.min(size - 1, Math.max(1, Math.round(share * size)));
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

  /**
   * Sends groups `list` to world point `x`, `y`, or, with `into` a group, calls them to it
   * (DEC-0072, DEC-0131).
   */
  const go = (list: readonly number[], into: number, x: number, y: number): void => {
    if (into >= 0) {
      for (const id of list) if (id !== into) queue.push({ t: 'join', group: id, into });
      scene.touched(into, false);
    } else {
      for (const id of list) queue.push({ t: 'send', x, y, group: id });
      scene.sent(x, y);
    }
    closeInfo();
  };

  /** The group a hold at screen `x`, `y` is on, which the selected groups join, or -1 (DEC-0131). */
  const holdTarget = (x: number, y: number): number => {
    const marked = scene.markerAt(x, y);
    return marked >= 0 ? marked : scene.groupAt(x, y);
  };

  /** A hold let go before the chooser opened: the selected groups go (UI-007). */
  const releaseHold = (x: number, y: number): void => {
    const into = holdTarget(x, y);
    const list = selectedList().filter((id) => id !== into);
    if (list.length === 0) return;
    scene.toWorld(x, y, point);
    go(list, into, point.x, point.y);
  };

  /** The hold reached `send.holdChoose`: the chooser opens beside its point (UI-007). */
  const openChooser = (at: Press): void => {
    at.choosing = true;
    const into = holdTarget(at.x, at.y);
    scene.toWorld(at.x, at.y, point);
    chooser = { x: point.x, y: point.y, into };
    closeInfo();
    closeSplit();
    ui.hideToast();
    const rows: ChooserRow[] = [];
    for (let k = 0; k < groups.count; k++) {
      const id = groups.id[k] ?? 0;
      if (id === into) continue;
      rows.push({
        id,
        name: sim.queries.getGroupName(id),
        colour: groups.colour[k] ?? 0,
        size: groups.size[k] ?? 0,
      });
    }
    const ticked = selectedList().filter((id) => id !== into);
    ui.showChooser(
      into >= 0 ? `Who joins ${nameOf(into)}?` : 'Who goes here?',
      into >= 0 ? 'Join' : 'Send',
      rows,
      ticked,
    );
  };

  /**
   * Switches mode at screen `x`, `y` (CTL-13), or with none at the middle, unannounced. To Lead
   * it flies the selected group, the biggest of several; with none selected, the one you flew
   * last, or else the biggest (DEC-0131). With no group at all it stays in Send.
   */
  const switchMode = (x?: number, y?: number): void => {
    const next: PlayMode = scene.mode === 'lead' ? 'send' : 'lead';
    let fly = -1;
    if (next === 'lead') {
      for (const id of selectedList()) if (fly < 0 || sizeOf(id) > sizeOf(fly)) fly = id;
      if (fly < 0 && indexOf(ledId()) >= 0) fly = ledId();
      for (let k = 0; k < groups.count && fly < 0; k++) {
        const id = groups.id[k] ?? -1;
        if (fly < 0 || sizeOf(id) > sizeOf(fly)) fly = id;
      }
      if (fly < 0) return;
    }
    // The switch ends braking in the sim too (DEC-0082).
    braking = false;
    leadPress = undefined;
    queue.push(next === 'lead' ? { t: 'mode', mode: next, group: fly } : { t: 'mode', mode: next });
    scene.setMode(next, x, y);
    taps.clear();
    lastTap = undefined;
    planetTap = undefined;
    rockTap = undefined;
    closeCard();
    closeRocks();
    press = undefined;
    // The group you fly is the one selected, as Send opens on it (DEC-0131).
    const now = next === 'lead' ? fly : ledId();
    selected = new Set(now >= 0 ? [now] : []);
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
    const tap: LastTap = { time, x, y, group: hit, selected: [...selected], info: infoGroup };
    lastTap = tap;
    if (scene.onArrow(x, y)) {
      scene.recentre();
      return;
    }
    // A tap on a planet opens its card once a double tap can no longer come (CTL-23, DEC-0121;
    // any planet from PH5.4).
    if (hit < 0 && scene.planetAt(x, y, hitPlanet) && cardFor(hitPlanet)) {
      planetTap = { time, selected: [...selected], tap, planet: { ...hitPlanet } };
      return;
    }
    // So does a tap on glowing rocks (PH4.7).
    if (hit < 0) {
      const site = rocksAt(x, y);
      if (site >= 0) {
        rockTap = { time, selected: [...selected], tap, site };
        return;
      }
    }
    if (card.open) {
      closeCard();
      return;
    }
    if (rocksCard.open) {
      closeRocks();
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
      mapDrag = scene.mapness >= 0.5;
      const leadPlay = scene.mode === 'lead' && !mapDrag;
      loop.slowTime = leadPlay;
      press = scene.mode === 'send' ? { x, y, t0: gesture.pressTime, choosing: false } : undefined;
      leadPress = leadPlay ? gesture.pressTime : undefined;
    },
    move(x, y, dragging, time) {
      flingTrack.add(x, y, time);
      // In Send a drag past the dead zone moves the camera (a shorter one may still be a tap or
      // a hold); once the chooser is open the finger moves nothing.
      if ((scene.mode === 'send' || mapDrag) && dragging && !press?.choosing) {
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
      if (scene.mode === 'lead' && mapDrag) {
        // On the map a drag moves the camera, and a tap is on the map (PH4.6, DEC-0126).
        if (tap) {
          if (!tapMap(gesture.x, gesture.y)) tapped(gesture.liftTime, gesture.x, gesture.y);
        } else if (!reading.isTap) {
          flingTrack.release(gesture.x, gesture.y, gesture.liftTime, tuning.camera, flingOut);
          scene.fling(flingOut.x, flingOut.y);
        }
        return;
      }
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
      if (holdStage(seconds, tuning.send) === 'tap') {
        if (!tapMap(held.x, held.y)) tapSend(gesture.liftTime, held.x, held.y);
      } else releaseHold(held.x, held.y);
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
    reducedMotion: reduced,
    ...(tier ? { tier } : {}),
    glyphAt: () => glyph.at?.(),
  });

  // The Journal (PH4.6, UI-020): the glyph in the corner; opening it pauses the game.
  const journal = createJournal({
    host,
    queries: sim.queries,
    loop,
    tuning,
    ...extras,
    onMotion(choice) {
      motion = choice;
      applyMotion();
    },
    onShow(x, y) {
      closeMapCard();
      closeCard();
      closeRocks();
      const z = tuning.map.full * 0.7;
      if (Number.isNaN(x)) {
        sim.queries.getLeader(leaderNow);
        scene.flyTo(leaderNow.x, leaderNow.y, z);
      } else scene.flyTo(x, y, z);
    },
  });

  glyph.at = () => journal.glyphAt();

  // The map's card and Back to you (PH4.6, UI-020 rev 2).
  const closeMapCard = (): void => {
    mapCardMark = undefined;
    mapCard.hide();
  };
  const mapCard = createMapCard(host, {
    act(id) {
      const mark = mapCardMark;
      if (!mark) return;
      if (id === 'show') {
        closeMapCard();
        scene.flyTo(mark.x, mark.y, tuning.map.showZoom);
      } else if (id === 'back') {
        closeMapCard();
        scene.backToYou();
      } else if (id === 'send') {
        const list = selectedList();
        if (list.length > 0) go(list, -1, mark.x, mark.y);
        closeMapCard();
      } else if (id === 'select') {
        if (selected.has(mark.id)) selected.delete(mark.id);
        else selected.add(mark.id);
        scene.touched(mark.id, false);
        paintMapCard();
      }
    },
    close: () => closeMapCard(),
    back() {
      closeMapCard();
      scene.backToYou();
    },
  });
  const paintMapCard = (): void => {
    const mark = mapCardMark;
    if (!mark) return;
    if (mark.kind === 'group' && indexOf(mark.id) < 0) {
      closeMapCard();
      return;
    }
    mapCard.show(
      mapCardView(mark, {
        send: scene.mode === 'send',
        selected: selectedList(),
        homeSettled: sim.queries.getHome().phase === HomePhase.home,
        led: ledId(),
        groupName: (id) => sim.queries.getGroupName(id),
        groupCss: (id) => groupCss(groups.colour[indexOf(id)] ?? 0),
        groupDoing(id) {
          const k = indexOf(id);
          if (groups.kind[k] === GroupKind.join) return 'joining';
          return groups.moving[k] === 1 ? 'moving' : 'waiting';
        },
        planetCss(look) {
          const [r, g, b] = RING_PLANET_HUES[look - 5] ?? [143, 140, 168];
          return `rgb(${r}, ${g}, ${b})`;
        },
      }),
    );
  };
  /**
   * A tap on the map (PH4.6, INF-07): on a mark it opens its card; anywhere else it closes an open
   * card. Returns whether the tap was used, so play's own taps (mode switches) still work.
   */
  const tapMap = (x: number, y: number): boolean => {
    if (scene.mapness < 0.5) return false;
    const mark = scene.mapMarkAt(x, y);
    if (mark) {
      mapCardMark = mark;
      closeCard();
      closeRocks();
      closeInfo();
      paintMapCard();
      return true;
    }
    if (mapCard.open) {
      closeMapCard();
      return true;
    }
    return false;
  };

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
      return `Joining ${sim.queries.getGroupName(into)} · about ${seconds(d)} s · double tap it to stop`;
    }
    if (groups.moving[k] === 1) return `On the way · about ${seconds(d)} s · double tap it to stop`;
    return 'Resting';
  };

  let lastRender: number | undefined;
  /** When everything was found lost (DEC-0131), page ms, so the notice shows before the new world. */
  let lostAt: number | undefined;

  return {
    step() {
      flock.capture();
      scene.beforeStep();
      sim.step(queue.take(sim.queries.getTick()));
      // Each push leaves a ring where it happened (UI-003).
      thrusts.open();
      while (thrusts.next()) scene.pushed(thrusts.value);
      // A hit that would hurt flashes (PH1.10, FLK-84).
      contacts.open();
      while (contacts.next()) scene.hit(contacts.sparkId, contacts.value);
      outs.open();
      while (outs.next()) scene.wentOut(outs.sparkId);
      shadeOuts.open();
      while (shadeOuts.next()) scene.shadeOut(shadeOuts.sparkId);
      // A spark that was waiting on its own is found again: a glint (UI-012, DEC-0093).
      gathered.open();
      while (gathered.next()) scene.found(gathered.sparkId);
      // A loose light mote gathered: drawn into the spark that touched it (Absorb, UI-014).
      motesTaken.open();
      while (motesTaken.next()) scene.gathered(motesTaken.sparkId, motesTaken.rockId);
      // Home (PH4.4): a spark taken off is drawn from the ring, not on its way from where it was
      // put on; one that joins the ring glints; settled, home flares and its moment begins.
      homeEvents.open();
      while (homeEvents.next()) {
        if (homeEvents.type === EventType.TakeOff) flock.snap(homeEvents.sparkId);
        else if (homeEvents.type === EventType.Landed) scene.homeLanded(homeEvents.sparkId);
        else if (homeEvents.rockId === START_PLANET_ID) {
          scene.homeSettled();
          journal.markNew();
          closeCard();
        } else {
          // Another planet is yours (PH5.4): it flares and turns gold where it is.
          notice.show('It’s yours');
          if (card.open && card.planet.id === homeEvents.rockId) closeCard();
        }
      }
      // A planet freed says so, and its open card turns to the Held or to settling (the moment
      // itself is PH5.7); light given flies down to the Held.
      gloomEvents.open();
      while (gloomEvents.next()) {
        if (gloomEvents.type === EventType.HeldGiven) {
          scene.heldGiven(gloomEvents.sparkId, gloomEvents.rockId, gloomEvents.value);
        } else {
          notice.show('Freed');
          const id = gloomEvents.rockId;
          if (card.open && card.planet.id === id) card.giving = false;
          const planet = attacked.get(id);
          attacked.delete(id);
          if (planet && gloomEvents.value > 0)
            heldCard = { at: performance.now() + HELD_CARD_AFTER * 1000, planet };
        }
      }
      // The Gloom comes for a planet of yours (PH5.5, GLM-37): the Journal beats red, and says
      // under Lately how it ended; a planet's card closes once the Gloom takes it.
      raidEvents.open();
      while (raidEvents.next()) {
        const id = raidEvents.rockId;
        if (raidEvents.type === EventType.RaidWarned) journal.warned();
        else if (raidEvents.type === EventType.RaidOver) {
          const hold = sim.queries.getHolds().get(id);
          const { field } = tuning;
          const x = id === START_PLANET_ID ? field.startPlanetX : (hold?.x ?? Number.NaN);
          const y = id === START_PLANET_ID ? field.startPlanetY : (hold?.y ?? Number.NaN);
          journal.raidOver(id, x, y, raidEvents.value === 1);
        } else if (card.open && card.planet.id === id) closeCard();
      }
      journal.update();
      // Light poured into a beacon flies to it; a beacon lit flares and the moment begins (UI-017).
      beaconEvents.open();
      while (beaconEvents.next()) {
        if (beaconEvents.type === EventType.BeaconLit) {
          scene.beaconLit(beaconEvents.rockId);
          journal.markNew();
        } else scene.beaconFed(beaconEvents.rockId);
      }
      // Glowing rocks (PH4.7): a rock mined rises open; a crystal found flies to the glyph, and
      // one set into home flashes there.
      rockEvents.open();
      while (rockEvents.next()) {
        const kind = Math.round(rockEvents.value);
        if (rockEvents.type === EventType.RockMined) {
          scene.rockMined(rockEvents.rockId, kind);
          if (kind >= 0) {
            arriving.push({ at: performance.now() + (reduced() ? 400 : CRYSTAL_ARRIVES), kind });
          }
        } else {
          scene.crystalSet(kind);
          const look = crystalLook(kind);
          notice.show(
            look.swarm
              ? look.says
              : `Home ${look.says.replace('This planet ', '').replace(/\.$/, '')}.`,
          );
        }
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
      // The group you fly is gone: play switches to Send to choose another (DEC-0131).
      if (scene.mode === 'lead' && sim.queries.getLeader(leaderNow).index < 0) {
        const { cssWidth: w, cssHeight: h } = display.size;
        switchMode(w / 2, h / 2);
      }
      // Everything lost before home is settled: the world starts over (DEC-0131).
      if (lostAt === undefined && sim.queries.isLost()) {
        lostAt = now;
        notice.show('Every spark has gone out. A new world begins.');
      } else if (lostAt !== undefined && now - lostAt >= LOST_WAIT) {
        lostAt = Infinity;
        void extras.world?.newWorld(true);
      }
      const send = scene.mode === 'send';
      const list = selectedList();

      // The planet card (CTL-23): a single tap on home in Lead while orbiting it, or in Send.
      // The rocks' card (PH4.7): a single tap on rocks you are near in Lead, or any in Send.
      if (!send) {
        const single = taps.due(now);
        if (
          single &&
          scene.planetAt(single.x, single.y, hitPlanet) &&
          cardFor(hitPlanet) &&
          nearCard(hitPlanet)
        )
          openCard('lead', [], hitPlanet);
        else if (single) {
          const site = rocksAt(single.x, single.y);
          if (site >= 0 && nearRocks(site)) openRocks('lead', site, []);
        }
      } else if (planetTap && now - planetTap.time >= tuning.input.doubleTapWindow) {
        const waited = planetTap;
        planetTap = undefined;
        // Only if no second tap came: a double tap switches mode instead.
        if (lastTap === waited.tap) openCard('send', waited.selected, waited.planet);
      } else if (rockTap && now - rockTap.time >= tuning.input.doubleTapWindow) {
        const waited = rockTap;
        rockTap = undefined;
        if (lastTap === waited.tap) openRocks('send', waited.site, waited.selected);
      }
      if (rocksCard.open) {
        if (rocksCard.mode !== scene.mode) closeRocks();
        else if (rocksCard.mode === 'lead' && !nearRocks(rocksCard.site)) {
          rocksCard.away += seconds;
          if (rocksCard.away > CARD_AWAY) closeRocks();
        } else rocksCard.away = 0;
      }
      if (rocksCard.open) paintRocks();
      // Found crystals reach the glyph: it glows, with a notice.
      while (arriving.length > 0 && (arriving[0]?.at ?? Infinity) <= now) {
        const kind = arriving.shift()?.kind ?? 0;
        journal.markNew();
        notice.show(`${crystalLook(kind).name} crystal · into your stores`);
      }
      if (heldCard && now >= heldCard.at) {
        const { planet } = heldCard;
        heldCard = undefined;
        if (!card.open && (scene.mode === 'send' || nearCard(planet))) {
          openCard(scene.mode, selectedList(), planet);
        }
      }
      if (card.open) {
        if (card.mode !== scene.mode) closeCard();
        else if (card.mode === 'lead' && !nearCard(card.planet)) {
          card.away += seconds;
          if (card.away > CARD_AWAY) closeCard();
        } else card.away = 0;
      }
      if (card.open) paintCard();

      // A hold (UI-007): the toast and the lines from the groups to the finger, then the chooser.
      let holding: number[] | undefined;
      if (send && press && !press.choosing && gesture.active && !gesture.dragging) {
        const held = (now - press.t0) / 1000;
        const stage = holdStage(held, tuning.send);
        if (stage === 'choose') openChooser(press);
        else if (stage === 'send') {
          const into = holdTarget(press.x, press.y);
          holding = list.filter((id) => id !== into);
          const none = holding.length === 0;
          ui.toast(
            none
              ? 'Nothing selected'
              : into >= 0
                ? `${who(holding)} to ${nameOf(into)}`
                : `Send ${who(holding)}`,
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
            stay: plan.size - plan.count,
            off: plan.count,
            colour: groups.colour[k] ?? 0,
            newColour: splitting.colour,
            share: splitting.share,
          });
        } else closeSplit();
      }

      // The map (PH4.6): its card closes as you pinch back in; Back to you shows on the map.
      if (mapCard.open && scene.mapness < 0.4) closeMapCard();
      if (mapCard.open) paintMapCard();
      mapCard.setBack(scene.mapness >= 0.5);

      // The floating buttons, and the info popup, which follows the one group selected.
      const one = list.length === 1;
      if (infoGroup >= 0 && !(one && list[0] === infoGroup)) closeInfo();
      ui.buttons(
        !send || list.length === 0 || splitting || chooser || card.open || mapCard.open
          ? 'none'
          : one
            ? 'split'
            : 'merge',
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
          count: String(size),
          status: statusOf(infoGroup),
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
        card: card.open,
        mapCard: mapCard.open,
        rocks: rocksCard.open,
      };
    },
    get mapness() {
      return scene.mapness;
    },
    mapMarkAt: (x, y) => scene.mapMarkAt(x, y),
    toScreen(x, y) {
      const out = { x: 0, y: 0 };
      scene.toScreen(x, y, out);
      return out;
    },
    queue: (command) => queue.push(command),
    destroy() {
      ui.destroy();
      planetCard.destroy();
      rockCard.destroy();
      notice.destroy();
      mapCard.destroy();
      journal.destroy();
      gesture.destroy();
      motionQuery.removeEventListener('change', applyMotion);
      scene.destroy();
    },
  };
}
