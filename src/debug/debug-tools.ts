import type { Loop } from '../app/loop';
import type { Tuning } from '../config/tuning';
import type { Display } from '../render/display';
import { createFlockSummary, type Sim } from '../sim';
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
 * `window.klDebug.flock()`, `.timeScale()` and `.tick()` (sim steps so far).
 */
export interface DebugHook {
  flock(): { x: number; y: number; velX: number; velY: number; pullX: number; pullY: number };
  timeScale(): number;
  tick(): number;
}

export function startDebugTools(
  display: Display,
  tuning: Tuning,
  loop: Loop,
  sim: Sim,
): DebugTools {
  loadTuningOverrides(tuning);
  const drawCalls = countDrawCalls(display.renderer);
  const displayCheck = addDisplayCheck(display);
  const removeOverlay = addPerfOverlay(loop, drawCalls);
  const removePanel = addTuningPanel(loop, tuning, [
    {
      label: 'Display check',
      name: 'display-check',
      get: () => displayCheck.visible,
      set: (on) => (displayCheck.visible = on),
    },
  ]);

  const hook: DebugHook = {
    flock() {
      const { x, y, velX, velY, pullX, pullY } = sim.queries.getFlockSummary(createFlockSummary());
      return { x, y, velX, velY, pullX, pullY };
    },
    timeScale: () => loop.timeScale,
    tick: () => sim.queries.getTick(),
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
