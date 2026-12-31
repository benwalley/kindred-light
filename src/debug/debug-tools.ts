import type { PendingCommand } from '../app/command-queue';
import type { Loop } from '../app/loop';
import type { Quality } from '../app/quality/quality';
import type { World } from '../app/world';
import type { Tuning } from '../config/tuning';
import type { Display } from '../render/display';
import type { SceneSkyDraws } from '../render/play-scene';
import {
  createBeaconList,
  createGloomList,
  createGlowRockList,
  createGroupList,
  createLeaderSummary,
  createOrderSummary,
  createRockSite,
  CRYSTAL_KINDS,
  type PlayMode,
  type Sim,
} from '../sim';
import { addDisplayCheck } from './display-check';
import { countDrawCalls } from './draw-calls';
import { addPerfOverlay } from './perf-overlay';
import { addTuningPanel } from './tuning-panel';
import { loadTuningOverrides } from './tuning-overrides';

export { loadTuningOverrides };

/**
 * Developer tools, turned on with `?debug` (STD-07, PH0.3). main.ts loads this module with a
 * dynamic import, so none of it is downloaded without `?debug`.
 */
export interface DebugTools {
  /** Called just before each frame is drawn. */
  beforeRender(alpha: number): void;
  destroy(): void;
}

/**
 * A read-only window onto the game for tests and the browser console, with `?debug` only:
 * `window.klDebug.leader()`, `.timeScale()`, `.tick()` (sim steps so far), `.zoom()`, `.mode()`
 * (Lead or Send, as the screen shows it), `.order()` (what the sim's group is doing), `.groups()`
 * (every group, PH1.12), `.selected()`, `.panels()` (which of the groups' popups are open,
 * DEC-0072), `.toScreen(x, y)`, `.light()` (the light of the leader of the group you fly, the flock's mean and lowest,
 * PH2.1), `.skyDraws()` (the nebula cache's draws, PH3.2), `.quality()` (the tier and what the
 * governor is doing, PH3.3), `.beacon()` (the beacon Jump to a beacon goes to), `.explored()`
 * (the map of where you have been, PH4.3) and `.save()` (how the world began and
 * what the saver has done, PH4.5), `.rocks()` (the glowing rocks Jump to glowing rocks goes to)
 * and `.crystals()` (your stores, the crystals set and the jobs, PH4.7), `.gloom()` (the Gloom
 * planet nearest the leader of the group you fly, PH5.2), `.fight()` (the swarms and shades out
 * and the duels, PH5.3).
 */
export interface DebugHook {
  leader(): { x: number; y: number; velX: number; velY: number; speed: number };
  /** The map (PH4.6): how far into it, whether its card is open, and the mark at a screen point. */
  map(): { mapness: number; card: boolean };
  mapMarkAt(x: number, y: number): { kind: string; x: number; y: number; id: number } | null;
  /** Queues a sim command for the next step (tests and checks only). */
  queue(command: PendingCommand): void;
  timeScale(): number;
  tick(): number;
  zoom(): number;
  mode(): PlayMode;
  order(): { kind: string; x: number; y: number; arrived: boolean };
  groups(): {
    id: number;
    size: number;
    x: number;
    y: number;
    cx: number;
    cy: number;
    moving: boolean;
    kind: number;
    name: string;
    colour: number;
  }[];
  selected(): readonly number[];
  panels(): { split: boolean; info: boolean; chooser: boolean; toast: boolean };
  toScreen(x: number, y: number): { x: number; y: number };
  light(): { leader: number; mean: number; lowest: number; lit: number; out: number };
  skyDraws(): { atOnce: number; inStrips: number; most: number; shown: number; starTile: number };
  quality(): QualityReport;
  /** The beacon `Jump to a beacon` goes to (PH4.3), or null. */
  beacon(): { x: number; y: number; fill: number; lit: boolean } | null;
  /** The chunks of the map of where you have been (PH4.3). */
  explored(): { chunks: number };
  /** The glowing rocks `Jump to glowing rocks` goes to (PH4.7), or null. */
  rocks(): NearRocks | null;
  /** Crystals (PH4.7): your stores and the crystals set (kinds), the jobs, the rocks mined. */
  crystals(): {
    stores: number[];
    set: number[];
    jobs: { site: number; miners: number; waiting: number }[];
    mined: number;
    boosts: Record<string, number>;
  };
  /** The Gloom planet nearest the leader of the group you fly (PH5.2), or null. */
  gloom(): {
    id: number;
    x: number;
    y: number;
    r: number;
    shades: number;
    limit: number;
    held: number;
    light: number;
  } | null;
  /** The swarms out, the shades out and their light, and this step's duels (PH5.3). */
  fight(): { swarms: number; shades: number; light: number; duels: number };
  /** How the world began (`new`, `loaded`, ...) and what the saver has done (PH4.5). */
  save(): {
    status: string;
    note: string;
    writes: number;
    failures: number;
    lastTick: number;
    lastError: string;
  };
}

/** `Jump to a beacon` stops you this far below it, px, inside its reach (PH4.3). */
const BEACON_JUMP_BELOW = 140;

/** The nearest unlit beacon to (`x`, `y`) within a few cells, else the nearest; undefined if none. */
function nearestBeacon(
  sim: Sim,
  tuning: Tuning,
  x: number,
  y: number,
): { x: number; y: number; fill: number; lit: boolean } | undefined {
  const r = tuning.beacons.spacing * tuning.field.screen * 2.5;
  const list = sim.queries.getBeacons(x - r, y - r, x + r, y + r, createBeaconList());
  let best: { x: number; y: number; fill: number; lit: boolean } | undefined;
  let bestD = Infinity;
  for (let k = 0; k < list.count; k++) {
    const bx = list.x[k] ?? 0;
    const by = list.y[k] ?? 0;
    const lit = list.lit[k] === 1;
    const d = Math.hypot(bx - x, by - y) + (lit ? 1e9 : 0);
    if (d < bestD) {
      bestD = d;
      best = { x: bx, y: by, fill: list.fill[k] ?? 0, lit };
    }
  }
  return best;
}

/** A group of glowing rocks with rocks left (PH4.7): its ID, middle and rocks left. */
export interface NearRocks {
  site: number;
  x: number;
  y: number;
  left: number;
  rocks: { x: number; y: number }[];
}

/** `Jump to glowing rocks` stops you this far below them, px, near enough to tap (DEC-0128). */
const ROCKS_JUMP_BELOW = 200;
/** `Jump to a Gloom planet` stops you this far below its surface, px (PH5.2). */
const GLOOM_JUMP_BELOW = 140;
/** It skips any Gloom planet this close to you, screens, so each press finds another. */
const GLOOM_JUMP_AWAY = 1;
const gloomList = createGloomList(64);

/**
 * The nearest Gloom planet (not freed) to (`x`, `y`) at least `GLOOM_JUMP_AWAY` screens away, or
 * none; with `held`, only one with Held (PH5.4).
 */
function nextGloom(
  sim: Sim,
  tuning: Tuning,
  x: number,
  y: number,
  held = false,
): { x: number; y: number; r: number } | undefined {
  const screen = tuning.field.screen;
  const reach = tuning.gloom.debugReach * screen;
  for (let half = 4 * screen; ; half *= 2) {
    const h = Math.min(half, reach);
    sim.queries.getGloomPlanets(x - h, y - h, x + h, y + h, 0, gloomList);
    let best = -1;
    let bestD = Infinity;
    for (let k = 0; k < gloomList.count; k++) {
      if (gloomList.freed[k] === 1 || (held && (gloomList.held[k] ?? 0) === 0)) continue;
      const d = Math.hypot((gloomList.x[k] ?? 0) - x, (gloomList.y[k] ?? 0) - y);
      if (d - (gloomList.r[k] ?? 0) < GLOOM_JUMP_AWAY * screen || d > h || d >= bestD) continue;
      bestD = d;
      best = k;
    }
    if (best >= 0) {
      return { x: gloomList.x[best] ?? 0, y: gloomList.y[best] ?? 0, r: gloomList.r[best] ?? 0 };
    }
    if (h >= reach) return undefined;
  }
}

/** The kind `Give a crystal` gives next. */
let crystalTurn = 0;

/** The nearest group of glowing rocks with rocks left to (`x`, `y`), within a few cells. */
function nearestRocks(sim: Sim, tuning: Tuning, x: number, y: number): NearRocks | undefined {
  const r = tuning.crystals.spacing * tuning.field.screen * 2.5;
  const list = sim.queries.getRockSites(x - r, y - r, x + r, y + r, createGlowRockList());
  let best = -1;
  let bestD = Infinity;
  for (let k = 0; k < list.count; k++) {
    if (list.mined[k]) continue;
    const d = Math.hypot((list.x[k] ?? 0) - x, (list.y[k] ?? 0) - y);
    if (d < bestD) {
      bestD = d;
      best = list.site[k] ?? -1;
    }
  }
  if (best < 0) return undefined;
  const site = sim.queries.getRockSite(best, createRockSite());
  const rocks: { x: number; y: number }[] = [];
  for (let k = 0; k < list.count; k++) {
    if (list.site[k] === best && !list.mined[k])
      rocks.push({ x: list.x[k] ?? 0, y: list.y[k] ?? 0 });
  }
  return { site: best, x: site.x, y: site.y, left: rocks.length, rocks };
}

/** `klDebug.quality()` (PH3.3, DEC-0104). */
export interface QualityReport {
  tier: number;
  auto: boolean;
  model: string;
  state: string;
  reason: string;
  verdict: string;
  periodMs: number;
  slowShare: number;
  drops: number;
  climbs: number;
  reverts: number;
  /** Tier changes since the game started, forced or not. */
  changes: number;
  settled: number;
  start: number;
  remembered: { tier: number; at: number } | null;
}

/**
 * The panel's Hit (PH2.1, DEC-0086): a patch this wide, centred up to this far from your spark
 * in a random direction, loses up to this much light, this share less at its edge, so some
 * sparks drop low and the rest only dim. Heal fills everyone. Debug numbers, not gameplay.
 */
const HIT_RADIUS = 40;
const HIT_OFFSET = 30;
const HIT_AMOUNT = -75;
const HIT_FALLOFF = 0.6;
const HEAL_RADIUS = 1e6;
/** Leave some behind (PH2.3, DEC-0093): this many of your sparks nearest you wait on their own. */
const LEAVE_COUNT = 8;

/** What the debug tools read from play (app/play.ts). */
export interface PlayView {
  readonly zoom: number;
  readonly mode: PlayMode;
  readonly selected: readonly number[];
  readonly panels: {
    split: boolean;
    info: boolean;
    chooser: boolean;
    toast: boolean;
    mapCard: boolean;
  };
  readonly skyDraws: SceneSkyDraws;
  /** How far into the map, and its mark at a screen point (PH4.6). */
  readonly mapness: number;
  mapMarkAt(x: number, y: number): { kind: string; x: number; y: number; id: number } | undefined;
  toScreen(x: number, y: number): { x: number; y: number };
  /** Queues a command for the next step (the panel's Hit and Heal). */
  queue(command: PendingCommand): void;
}

export function startDebugTools(
  display: Display,
  tuning: Tuning,
  loop: Loop,
  sim: Sim,
  play: PlayView,
  quality?: Quality,
  world?: Pick<World, 'status' | 'note' | 'report' | 'newWorld'>,
): DebugTools {
  // Saved edits were applied at boot, before the sim and play were made (main.ts).
  const drawCalls = countDrawCalls(display.renderer);
  const displayCheck = addDisplayCheck(display);
  const removeOverlay = addPerfOverlay(
    loop,
    drawCalls,
    () => sim.queries.countLit(),
    quality && (() => quality),
  );
  // Every tier change, in the console, with why (PH3.3).
  const stopTierLog = quality?.onChange((tier) => {
    const { state, reason, periodMs, slowShare } = quality.status;
    console.info(
      `Kindred Light: quality T${tier}${quality.auto ? '' : ' (set)'}: ${reason} (${state}, period ${periodMs.toFixed(1)} ms, slow ${(slowShare * 100).toFixed(0)}%)`,
    );
  });
  const removePanel = addTuningPanel(
    loop,
    tuning,
    [
      {
        label: 'Display check',
        name: 'display-check',
        get: () => displayCheck.visible,
        set: (on) => (displayCheck.visible = on),
      },
    ],
    [
      {
        label: 'Hit near you',
        name: 'hit',
        run() {
          // Outside the sim, so Math.random is fine: the command carries the point (SIM-02).
          const { x, y } = sim.queries.getLeader(createLeaderSummary());
          const angle = Math.random() * Math.PI * 2;
          const off = Math.random() * HIT_OFFSET;
          play.queue({
            t: 'debugLight',
            x: x + Math.cos(angle) * off,
            y: y + Math.sin(angle) * off,
            radius: HIT_RADIUS,
            amount: HIT_AMOUNT,
            falloff: HIT_FALLOFF,
          });
        },
      },
      {
        label: 'Leave some behind',
        name: 'leave',
        run() {
          // They wait where they are; fly away and back, or rest, and a glint shows each found.
          const { x, y } = sim.queries.getLeader(createLeaderSummary());
          play.queue({ t: 'debugLeave', x, y, count: LEAVE_COUNT });
        },
      },
      {
        label: 'Jump to a beacon',
        name: 'beacon',
        run() {
          // The nearest unlit beacon, or failing that the nearest; you stop just below it.
          const { x, y } = sim.queries.getLeader(createLeaderSummary());
          const near = nearestBeacon(sim, tuning, x, y);
          if (near) play.queue({ t: 'debugJump', x: near.x, y: near.y + BEACON_JUMP_BELOW });
        },
      },
      {
        label: 'Jump to glowing rocks',
        name: 'rocks',
        run() {
          // The nearest with rocks left (PH4.7); you stop below them, near enough to tap them.
          const { x, y } = sim.queries.getLeader(createLeaderSummary());
          const near = nearestRocks(sim, tuning, x, y);
          if (near) play.queue({ t: 'debugJump', x: near.x, y: near.y + ROCKS_JUMP_BELOW });
        },
      },
      {
        label: 'Give a crystal',
        name: 'crystal',
        run() {
          // Each kind in turn, from ring 2 (PH4.7).
          play.queue({ t: 'debugCrystal', kind: crystalTurn++ % CRYSTAL_KINDS, ring: 2 });
        },
      },
      {
        label: 'Jump to a Gloom planet',
        name: 'gloom',
        run() {
          // The nearest not beside you (PH5.2); you stop just below it.
          const { x, y } = sim.queries.getLeader(createLeaderSummary());
          const near = nextGloom(sim, tuning, x, y);
          if (near)
            play.queue({ t: 'debugJump', x: near.x, y: near.y + near.r + GLOOM_JUMP_BELOW });
        },
      },
      {
        label: 'Jump to the Held',
        name: 'held',
        run() {
          // The nearest Gloom planet with Held under it (PH5.4): thin it, attack, then choose.
          const { x, y } = sim.queries.getLeader(createLeaderSummary());
          const near = nextGloom(sim, tuning, x, y, true);
          if (near)
            play.queue({ t: 'debugJump', x: near.x, y: near.y + near.r + GLOOM_JUMP_BELOW });
        },
      },
      {
        label: 'Thin the Gloom',
        name: 'thin-gloom',
        run() {
          // The Gloom planet nearest you keeps one shade and fills up again (PH5.2).
          const { x, y } = sim.queries.getLeader(createLeaderSummary());
          play.queue({ t: 'debugGloom', x, y });
        },
      },
      {
        label: 'Send a swarm',
        name: 'swarm',
        run() {
          // The Gloom planet nearest you sends a swarm after the group you fly (PH5.3).
          const { x, y } = sim.queries.getLeader(createLeaderSummary());
          play.queue({ t: 'debugSwarm', x, y });
        },
      },
      {
        label: 'Raid a planet',
        name: 'raid',
        run() {
          // The planet you hold nearest you draws a raid from the nearest Gloom planet (PH5.5).
          const { x, y } = sim.queries.getLeader(createLeaderSummary());
          play.queue({ t: 'debugRaid', x, y });
        },
      },
      {
        label: 'Heal all',
        name: 'heal',
        run() {
          const { x, y } = sim.queries.getLeader(createLeaderSummary());
          play.queue({ t: 'debugLight', x, y, radius: HEAL_RADIUS, amount: 100, falloff: 0 });
        },
      },
      ...(world
        ? [
            {
              label: 'New world',
              name: 'new-world',
              // Forgets the saved world and starts a new one (PH4.5); backups are kept.
              run: () => void world.newWorld(),
            },
          ]
        : []),
      ...(quality
        ? [
            {
              label: 'Forget tier',
              name: 'forget-tier',
              // The tier this phone remembered (SAV-06): it starts again at T3 (PH3.3).
              run: () => quality.forget(),
            },
          ]
        : []),
    ],
    (open) => {
      if (quality) quality.held = open;
    },
  );

  const hook: DebugHook = {
    map: () => ({ mapness: play.mapness, card: play.panels.mapCard }),
    mapMarkAt(x, y) {
      const m = play.mapMarkAt(x, y);
      return m ? { kind: m.kind, x: m.x, y: m.y, id: m.id } : null;
    },
    queue: (command) => play.queue(command),
    leader() {
      const { x, y, velX, velY, speed } = sim.queries.getLeader(createLeaderSummary());
      return { x, y, velX, velY, speed };
    },
    timeScale: () => loop.timeScale,
    tick: () => sim.queries.getTick(),
    zoom: () => play.zoom,
    mode: () => play.mode,
    order() {
      const { kind, x, y, arrived } = sim.queries.getOrder(createOrderSummary());
      return { kind, x, y, arrived };
    },
    groups() {
      const list = sim.queries.getGroups(createGroupList());
      return Array.from({ length: list.count }, (_, k) => ({
        id: list.id[k] ?? 0,
        size: list.size[k] ?? 0,
        x: list.x[k] ?? 0,
        y: list.y[k] ?? 0,
        cx: list.cx[k] ?? 0,
        cy: list.cy[k] ?? 0,
        moving: list.moving[k] === 1,
        kind: list.kind[k] ?? 0,
        name: sim.queries.getGroupName(list.id[k] ?? 0),
        colour: list.colour[k] ?? 0,
      }));
    },
    selected: () => play.selected,
    panels: () => play.panels,
    toScreen: (x, y) => play.toScreen(x, y),
    skyDraws: () => ({ ...play.skyDraws }),
    beacon() {
      const { x, y } = sim.queries.getLeader(createLeaderSummary());
      return nearestBeacon(sim, tuning, x, y) ?? null;
    },
    rocks() {
      const { x, y } = sim.queries.getLeader(createLeaderSummary());
      return nearestRocks(sim, tuning, x, y) ?? null;
    },
    crystals() {
      const c = sim.queries.getCrystals();
      return {
        stores: c.stores.map((k) => k.kind),
        set: c.set.map((k) => k.kind),
        jobs: c.jobs.map((j) => ({
          site: j.site,
          miners: j.miners.length,
          waiting: j.wait.length,
        })),
        mined: c.mined.size,
        boosts: { ...c.boosts },
      };
    },
    gloom() {
      const { x, y } = sim.queries.getLeader(createLeaderSummary());
      const reach = tuning.gloom.debugReach * tuning.field.screen;
      const g = sim.queries.getGloomNear(x, y, reach, gloomList);
      if (g.count === 0) return null;
      return {
        id: g.id[0] ?? 0,
        x: g.x[0] ?? 0,
        y: g.y[0] ?? 0,
        r: g.r[0] ?? 0,
        shades: g.shades[0] ?? 0,
        limit: g.limit[0] ?? 0,
        held: g.held[0] ?? 0,
        light: g.light[0] ?? 0,
      };
    },
    fight() {
      const sh = sim.queries.getShades();
      const kinds = sim.queries.getSwarms().kind;
      let shades = 0;
      let light = 0;
      for (let i = 0; i < sh.swarm.length; i++) {
        if ((sh.swarm[i] ?? -1) < 0) continue;
        shades++;
        light += sh.light[i] ?? 0;
      }
      return {
        swarms: Array.from(kinds).filter((k) => k !== 0).length,
        shades,
        light,
        duels: sim.queries.getDuels().count,
      };
    },
    explored: () => ({ chunks: sim.queries.getExploredChunks() }),
    save: () => ({
      status: world?.status ?? 'off',
      note: world?.note ?? '',
      writes: world?.report?.writes ?? 0,
      failures: world?.report?.failures ?? 0,
      lastTick: world?.report?.lastTick ?? 0,
      lastError: world?.report?.lastError ?? '',
    }),
    quality(): QualityReport {
      const status = quality?.status;
      const remembered = quality?.remembered;
      return {
        tier: quality?.tier ?? 3,
        auto: quality?.auto ?? false,
        model: quality?.model ?? '',
        state: status?.state ?? '',
        reason: status?.reason ?? '',
        verdict: status?.verdict ?? '',
        periodMs: status?.periodMs ?? 0,
        slowShare: status?.slowShare ?? 0,
        drops: status?.drops ?? 0,
        climbs: status?.climbs ?? 0,
        reverts: status?.reverts ?? 0,
        changes: quality?.changes ?? 0,
        settled: quality?.settled ?? -1,
        start: quality?.start ?? 3,
        remembered: remembered ? { tier: remembered.tier, at: remembered.at } : null,
      };
    },
    light() {
      const { light } = sim.queries.getSparkArrays();
      const n = sim.queries.getSparkCount();
      const leader = light[sim.queries.getLeader(createLeaderSummary()).index] ?? 0;
      let sum = 0;
      let lowest = Infinity;
      let lit = 0;
      // Sparks that went out are left out, and counted (DEC-0089).
      for (let i = 0; i < n; i++) {
        if (sim.queries.isOut(i)) continue;
        sum += light[i] ?? 0;
        lowest = Math.min(lowest, light[i] ?? 0);
        lit++;
      }
      return {
        leader,
        mean: lit > 0 ? sum / lit : 0,
        lowest: lit > 0 ? lowest : 0,
        lit,
        out: n - lit,
      };
    },
  };
  Object.assign(window, { klDebug: hook });

  return {
    beforeRender(alpha) {
      if (displayCheck.visible) displayCheck.update((loop.tick + alpha) / tuning.sim.hz);
    },
    destroy() {
      Reflect.deleteProperty(window, 'klDebug');
      stopTierLog?.();
      removePanel();
      removeOverlay();
      displayCheck.destroy();
      drawCalls.restore();
    },
  };
}
