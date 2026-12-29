import type { Tuning } from '../config/tuning';
import { createSwipeReading, readSwipe, type SwipeReading } from './swipe';

/**
 * The play gestures, from Pointer Events (CTL-01, CTL-02, CTL-05, CTL-17). It only reports
 * what the fingers did; app/play.ts turns that into slow motion, commands and zoom.
 *
 * - **One finger** touches, may drag, and lifts: a swipe (Lead) or a pan (Send), or a tap if it
 *   never left the dead zone. Once it has left, it stays a drag even if it comes back (CTL-02).
 *   Only the first finger counts.
 * - **A second finger** turns the touch into a **pinch**: the swipe is cancelled (it commits
 *   nothing) and the fingers' spread zooms. No new swipe starts until every finger has lifted,
 *   so lifting one finger of a pinch never pushes.
 * - **The mouse wheel** zooms too, for testing on a computer.
 * - A cancelled touch (the system took it, the page was hidden) commits nothing.
 */
export interface GestureHandlers {
  /** A finger touched, at screen (CSS px) `x`, `y`. */
  start(x: number, y: number): void;
  /**
   * The finger moved to `x`, `y`; `dragging` once it has left the dead zone (CTL-02). `time` is
   * the event's own page time, ms (for the fling's speed, CTL-22).
   */
  move(x: number, y: number, dragging: boolean, time: number): void;
  /**
   * The finger lifted. `reading` is the whole swipe; `tap` means it never left the dead zone
   * (a swipe that came back has no strength, but is not a tap).
   */
  end(reading: Readonly<SwipeReading>, tap: boolean): void;
  /** The touch was cancelled or became a pinch; nothing should be committed. */
  cancel(): void;
  /** Zoom by `factor` (above 1 is closer) around screen point `x`, `y`. */
  zoom(factor: number, x: number, y: number): void;
}

export interface Gesture {
  /** One finger is down, swiping or about to tap. */
  readonly active: boolean;
  /** Two fingers are pinching. */
  readonly pinching: boolean;
  /** Where the finger touched, screen CSS px. */
  readonly startX: number;
  readonly startY: number;
  /** Where the finger is now, screen CSS px. */
  readonly x: number;
  readonly y: number;
  /**
   * When the finger last lifted, page time ms (the event's own time, so a slow frame before it
   * is handled can't stretch the gap between two taps, CTL-13).
   */
  readonly liftTime: number;
  /**
   * When the finger touched, page time ms (the event's own time), so how long a press was held
   * is measured between its events, not between frames (DEC-0072).
   */
  readonly pressTime: number;
  /** The swipe so far, as lifting now would read it. */
  readonly reading: Readonly<SwipeReading>;
  /** The finger has left the dead zone during this touch: it is a drag, not a tap. */
  readonly dragging: boolean;
  /** Drops the current touch or pinch without committing, as if cancelled. */
  cancel(): void;
  destroy(): void;
}

/**
 * Wheel zoom: one notch (about 100 px of scroll) zooms by about 16%. A desktop testing aid,
 * not a gameplay number, so it is not on the tuning panel.
 */
const WHEEL_ZOOM_PER_PX = 0.0015;
/** Wheel events in lines (Firefox) count this many px per line. */
const WHEEL_LINE_PX = 16;

type Mode = 'idle' | 'touch' | 'pinch';

export function attachGesture(
  target: HTMLElement,
  tuning: Tuning,
  handlers: GestureHandlers,
): Gesture {
  const reading = createSwipeReading();
  let mode: Mode = 'idle';
  let pointerId: number | undefined;
  let startX = 0;
  let startY = 0;
  let x = 0;
  let y = 0;
  let liftTime = 0;
  let pressTime = 0;
  let dragging = false;
  /** Fingers of a pinch: id → screen position. At most two are followed. */
  const fingers = new Map<number, { x: number; y: number }>();
  let spread = 0;

  const capture = (id: number): void => {
    try {
      target.setPointerCapture(id);
    } catch {
      // Capture is a nicety: without it, a finger leaving the canvas still ends the gesture.
    }
  };
  const releaseAll = (): void => {
    for (const id of fingers.keys()) {
      if (target.hasPointerCapture(id)) target.releasePointerCapture(id);
    }
    if (pointerId !== undefined && target.hasPointerCapture(pointerId)) {
      target.releasePointerCapture(pointerId);
    }
  };

  const measureSpread = (): number => {
    const [a, b] = [...fingers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };

  const startPinch = (event: PointerEvent): void => {
    // The touch's finger becomes the pinch's first finger; its swipe commits nothing.
    if (pointerId !== undefined) fingers.set(pointerId, { x, y });
    pointerId = undefined;
    mode = 'pinch';
    handlers.cancel();
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    capture(event.pointerId);
    spread = measureSpread();
  };

  const onDown = (event: PointerEvent): void => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (mode === 'touch' && event.pointerType !== 'mouse' && event.pointerId !== pointerId) {
      event.preventDefault();
      startPinch(event);
      return;
    }
    if (mode !== 'idle') return;
    mode = 'touch';
    pointerId = event.pointerId;
    startX = x = event.clientX;
    startY = y = event.clientY;
    pressTime = event.timeStamp;
    dragging = false;
    readSwipe(0, 0, tuning.input, reading);
    capture(event.pointerId);
    event.preventDefault();
    handlers.start(x, y);
  };

  const onMove = (event: PointerEvent): void => {
    if (mode === 'touch' && event.pointerId === pointerId) {
      x = event.clientX;
      y = event.clientY;
      readSwipe(x - startX, y - startY, tuning.input, reading);
      if (!reading.isTap) dragging = true;
      event.preventDefault();
      handlers.move(x, y, dragging, event.timeStamp);
      return;
    }
    const finger = mode === 'pinch' ? fingers.get(event.pointerId) : undefined;
    if (!finger) return;
    event.preventDefault();
    finger.x = event.clientX;
    finger.y = event.clientY;
    const next = measureSpread();
    if (spread > 0 && next > 0) {
      const [a, b] = [...fingers.values()];
      if (a && b) handlers.zoom(next / spread, (a.x + b.x) / 2, (a.y + b.y) / 2);
    }
    spread = next;
  };

  const liftFinger = (id: number): void => {
    if (target.hasPointerCapture(id)) target.releasePointerCapture(id);
    fingers.delete(id);
    spread = measureSpread();
    if (fingers.size === 0) mode = 'idle';
  };

  const onUp = (event: PointerEvent): void => {
    if (mode === 'pinch') {
      liftFinger(event.pointerId);
      return;
    }
    if (mode !== 'touch' || event.pointerId !== pointerId) return;
    x = event.clientX;
    y = event.clientY;
    liftTime = event.timeStamp;
    readSwipe(x - startX, y - startY, tuning.input, reading);
    if (!reading.isTap) dragging = true;
    if (target.hasPointerCapture(event.pointerId)) target.releasePointerCapture(event.pointerId);
    pointerId = undefined;
    mode = 'idle';
    handlers.end(reading, !dragging);
  };

  const cancel = (): void => {
    if (mode === 'idle') return;
    const wasTouch = mode === 'touch';
    releaseAll();
    fingers.clear();
    pointerId = undefined;
    spread = 0;
    mode = 'idle';
    if (wasTouch) handlers.cancel();
  };

  const onCancel = (event: PointerEvent): void => {
    if (mode === 'pinch') liftFinger(event.pointerId);
    else if (event.pointerId === pointerId) cancel();
  };

  const onWheel = (event: WheelEvent): void => {
    event.preventDefault();
    const px = event.deltaMode === 1 ? event.deltaY * WHEEL_LINE_PX : event.deltaY;
    handlers.zoom(Math.exp(-px * WHEEL_ZOOM_PER_PX), event.clientX, event.clientY);
  };

  const onHidden = (): void => {
    if (document.visibilityState === 'hidden') cancel();
  };
  const preventDefault = (event: Event): void => event.preventDefault();

  target.addEventListener('pointerdown', onDown);
  target.addEventListener('pointermove', onMove);
  target.addEventListener('pointerup', onUp);
  target.addEventListener('pointercancel', onCancel);
  target.addEventListener('wheel', onWheel, { passive: false });
  // No long-press menu or callout over the game.
  target.addEventListener('contextmenu', preventDefault);
  document.addEventListener('visibilitychange', onHidden);
  window.addEventListener('blur', cancel);

  return {
    get active() {
      return mode === 'touch';
    },
    get pinching() {
      return mode === 'pinch';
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
    get liftTime() {
      return liftTime;
    },
    get pressTime() {
      return pressTime;
    },
    reading,
    get dragging() {
      return dragging;
    },
    cancel,
    destroy() {
      cancel();
      target.removeEventListener('pointerdown', onDown);
      target.removeEventListener('pointermove', onMove);
      target.removeEventListener('pointerup', onUp);
      target.removeEventListener('pointercancel', onCancel);
      target.removeEventListener('wheel', onWheel);
      target.removeEventListener('contextmenu', preventDefault);
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('blur', cancel);
    },
  };
}
