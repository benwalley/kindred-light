import type { Loop } from '../app/loop';
import type { Tuning } from '../config/tuning';
import type { Display } from '../render/display';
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

export function startDebugTools(display: Display, tuning: Tuning, loop: Loop): DebugTools {
  loadTuningOverrides(tuning);
  const drawCalls = countDrawCalls(display.renderer);
  const displayCheck = addDisplayCheck(display);
  const removeOverlay = addPerfOverlay(loop, drawCalls);
  const removePanel = addTuningPanel(loop, tuning);

  return {
    beforeRender(alpha) {
      displayCheck.update((loop.tick + alpha) / tuning.sim.hz);
    },
    destroy() {
      removePanel();
      removeOverlay();
      displayCheck.destroy();
      drawCalls.restore();
    },
  };
}
