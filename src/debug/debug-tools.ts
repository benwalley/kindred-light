import type { Loop } from '../app/loop';
import type { Tuning } from '../config/tuning';
import type { Display } from '../render/display';
import { createLeaderSummary, type Sim } from '../sim';
import { addDisplayCheck } from './display-check';
import { countDrawCalls } from './draw-calls';
import { addPerfOverlay } from './perf-overlay';
import { addTuningPanel } from './tuning-panel';
import { loadTuningOverrides } from './tuning-overrides';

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
 * `window.klDebug.leader()`, `.timeScale()`, `.tick()` (sim steps so far) and `.zoom()`.
 */
export interface DebugHook {
  leader(): { x: number; y: number; velX: number; velY: number; speed: number };
  timeScale(): number;
  tick(): number;
  zoom(): number;
}

/** What the debug tools read from play (app/play.ts). */
export interface PlayView {
  readonly zoom: number;
}

export function startDebugTools(
  display: Display,
  tuning: Tuning,
  loop: Loop,
  sim: Sim,
  play: PlayView,
): DebugTools {
  loadTuningOverrides(tuning);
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
