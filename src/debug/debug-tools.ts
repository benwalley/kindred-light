import type { Loop } from '../app/loop';
import type { Tuning } from '../config/tuning';
import type { Display } from '../render/display';
import {
  createGroupList,
  createLeaderSummary,
  createOrderSummary,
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
 * DEC-0072) and `.toScreen(x, y)`.
 */
export interface DebugHook {
  leader(): { x: number; y: number; velX: number; velY: number; speed: number };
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
}

/** What the debug tools read from play (app/play.ts). */
export interface PlayView {
  readonly zoom: number;
  readonly mode: PlayMode;
  readonly selected: readonly number[];
  readonly panels: { split: boolean; info: boolean; chooser: boolean; toast: boolean };
  toScreen(x: number, y: number): { x: number; y: number };
}

export function startDebugTools(
  display: Display,
  tuning: Tuning,
  loop: Loop,
  sim: Sim,
  play: PlayView,
): DebugTools {
  // Saved edits were applied at boot, before the sim and play were made (main.ts).
  const drawCalls = countDrawCalls(display.renderer);
  const displayCheck = addDisplayCheck(display);
  const removeOverlay = addPerfOverlay(loop, drawCalls, () => sim.queries.getSparkCount());
  const removePanel = addTuningPanel(loop, tuning, [
    {
      label: 'Display check',
      name: 'display-check',
      get: () => displayCheck.visible,
      set: (on) => (displayCheck.visible = on),
    },
  ]);

  const hook: DebugHook = {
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
  };
  Object.assign(window, { klDebug: hook });

  return {
    beforeRender(alpha) {
      if (displayCheck.visible) displayCheck.update((loop.tick + alpha) / tuning.sim.hz);
    },
    destroy() {
      Reflect.deleteProperty(window, 'klDebug');
      removePanel();
      removeOverlay();
      displayCheck.destroy();
      drawCalls.restore();
    },
  };
}
