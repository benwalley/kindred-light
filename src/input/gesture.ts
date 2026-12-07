import type { Tuning } from '../config/tuning';
import { createSwipeReading, readSwipe, type SwipeReading } from './swipe';

/**
 * The play gesture (CTL-01 to CTL-05), from Pointer Events: one finger touches, may drag, and
 * lifts. Ported from the Fall prototype. It only reports what the finger did; app/play.ts
 * turns that into slow motion, the preview and commands.
 *
 * - Only the first finger counts; others are ignored until it lifts (pinch arrives in PH4).
 * - A cancelled touch (the system took it, the page was hidden) commits nothing.
 */
export interface GestureHandlers {
  /** A finger touched, at screen (CSS px) `x`, `y`. */
  start(x: number, y: number): void;
  /** The finger lifted. `reading` is the whole swipe; `isTap` means float (CTL-02). */
  end(reading: Readonly<SwipeReading>): void;
  /** The touch was cancelled; nothing should be committed. */
  cancel(): void;
}

export interface Gesture {
  /** A finger is down. */
  readonly active: boolean;
  /** Where the finger touched, screen CSS px. */
  readonly startX: number;
  readonly startY: number;
  /** Where the finger is now, screen CSS px. */
  readonly x: number;
  readonly y: number;
  /** The swipe so far, as lifting now would read it. */
  readonly reading: Readonly<SwipeReading>;
  /** Drops the current touch without committing, as if cancelled. */
  cancel(): void;
  destroy(): void;
}

export function attachGesture(
  target: HTMLElement,
  tuning: Tuning,
  handlers: GestureHandlers,
): Gesture {
  const reading = createSwipeReading();
  let pointerId: number | undefined;
  let startX = 0;
  let startY = 0;
  let x = 0;
  let y = 0;

  const update = (event: PointerEvent): void => {
    x = event.clientX;
    y = event.clientY;
    readSwipe(x - startX, y - startY, tuning.input, reading);
  };

  const release = (): void => {
    if (pointerId !== undefined && target.hasPointerCapture(pointerId)) {
      target.releasePointerCapture(pointerId);
    }
    pointerId = undefined;
  };

  const onDown = (event: PointerEvent): void => {
    if (pointerId !== undefined || !event.isPrimary) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    pointerId = event.pointerId;
    startX = x = event.clientX;
    startY = y = event.clientY;
    readSwipe(0, 0, tuning.input, reading);
    try {
      target.setPointerCapture(event.pointerId);
    } catch {
      // Capture is a nicety: without it, a finger leaving the canvas still ends the gesture.
    }
    event.preventDefault();
    handlers.start(x, y);
  };

  const onMove = (event: PointerEvent): void => {
    if (event.pointerId !== pointerId) return;
    update(event);
    event.preventDefault();
  };

  const onUp = (event: PointerEvent): void => {
    if (event.pointerId !== pointerId) return;
    update(event);
    release();
    handlers.end(reading);
  };

  const cancel = (): void => {
    if (pointerId === undefined) return;
    release();
    handlers.cancel();
  };

  const onCancel = (event: PointerEvent): void => {
    if (event.pointerId === pointerId) cancel();
  };

  const onHidden = (): void => {
    if (document.visibilityState === 'hidden') cancel();
  };
  const preventDefault = (event: Event): void => event.preventDefault();

  target.addEventListener('pointerdown', onDown);
  target.addEventListener('pointermove', onMove);
  target.addEventListener('pointerup', onUp);
  target.addEventListener('pointercancel', onCancel);
  // No long-press menu or callout over the game.
  target.addEventListener('contextmenu', preventDefault);
  document.addEventListener('visibilitychange', onHidden);
  window.addEventListener('blur', cancel);

  return {
    get active() {
      return pointerId !== undefined;
    },
    get startX() {
      return startX;
    },
    get startY() {
      return startY;
    },
    get x() {
      return x;
    },
    get y() {
      return y;
    },
    reading,
    cancel,
    destroy() {
      cancel();
      target.removeEventListener('pointerdown', onDown);
      target.removeEventListener('pointermove', onMove);
      target.removeEventListener('pointerup', onUp);
      target.removeEventListener('pointercancel', onCancel);
      target.removeEventListener('contextmenu', preventDefault);
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('blur', cancel);
    },
  };
}
