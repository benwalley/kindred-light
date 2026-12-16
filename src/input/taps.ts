import type { Tuning } from '../config/tuning';

/**
 * Sorts taps into double taps and single taps (CTL-13), on the page clock, with no timers, so
 * it is easy to test and pauses with nothing.
 *
 * - A tap within `input.doubleTapWindow` ms and `input.doubleTapReach` px of the last one is a
 *   **double tap**: `tap()` says so at once, and the first tap is dropped.
 * - Otherwise the tap waits. Once the window has passed with no second tap, `due()` hands it
 *   over as a **single tap**. In Send that sends; waiting first means a double tap to switch
 *   never sends anyone. In Lead play doesn't wait for single taps, which do nothing (DEC-0080).
 */
export interface TapPoint {
  /** Screen CSS px. */
  x: number;
  y: number;
  /** Page clock, ms. */
  time: number;
}

export interface TapSorter {
  /** A tap at screen `x`, `y`, page time `time` ms. True if it completes a double tap. */
  tap(time: number, x: number, y: number): boolean;
  /** The waiting single tap once its window has passed (then forgotten), else undefined. */
  due(time: number): Readonly<TapPoint> | undefined;
  /** Forgets any waiting tap. */
  clear(): void;
}

export function createTapSorter(input: Tuning['input']): TapSorter {
  const last: TapPoint = { x: 0, y: 0, time: 0 };
  const single: TapPoint = { x: 0, y: 0, time: 0 };
  let hasLast = false;
  let waiting = false;

  return {
    tap(time, x, y) {
      if (
        hasLast &&
        time - last.time < input.doubleTapWindow &&
        Math.hypot(x - last.x, y - last.y) < input.doubleTapReach
      ) {
        hasLast = waiting = false;
        return true;
      }
      last.x = single.x = x;
      last.y = single.y = y;
      last.time = single.time = time;
      hasLast = waiting = true;
      return false;
    },
    due(time) {
      if (!waiting || time - single.time < input.doubleTapWindow) return undefined;
      waiting = false;
      return single;
    },
    clear() {
      hasLast = waiting = false;
    },
  };
}
