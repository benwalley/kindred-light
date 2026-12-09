import type { Tuning } from '../config/tuning';

/**
 * What a swipe means (CTL-02, CTL-14), from how far the finger has moved since it touched.
 * Pure, so the gesture, the thread and the push arrow all read a swipe the same way.
 *
 * Ported from the Fall prototype, as UI-003 rev 2 uses it for the push (DEC-0038): shorter
 * than the dead zone is a tap; past it, strength grows linearly to full at `swipeFullLength`,
 * snaps to full above `swipeFullSnap`, and never drops below `swipeMinStrength`.
 */
export interface SwipeReading {
  /** Finger travel since touching, CSS px. */
  length: number;
  /** True while the swipe is still inside the dead zone: lifting now is a tap (CTL-02). */
  isTap: boolean;
  /** 0 for a tap, else `swipeMinStrength` to 1 (CTL-14). */
  strength: number;
  /** Direction of the swipe in radians, screen convention (0 = right, π/2 = down). */
  angle: number;
}

export function createSwipeReading(): SwipeReading {
  return { length: 0, isTap: true, strength: 0, angle: 0 };
}

/** Reads a swipe of `(dx, dy)` CSS px into `out`. */
export function readSwipe(
  dx: number,
  dy: number,
  input: Tuning['input'],
  out: SwipeReading,
): SwipeReading {
  const length = Math.hypot(dx, dy);
  out.length = length;
  out.angle = length > 0 ? Math.atan2(dy, dx) : 0;
  out.strength = swipeStrength(length, input);
  out.isTap = out.strength === 0;
  return out;
}

/** Strength (0 to 1) of a swipe `length` px long: 0 inside the dead zone (CTL-02, CTL-14). */
export function swipeStrength(length: number, input: Tuning['input']): number {
  const dead = input.swipeDeadZone;
  if (!(length >= dead)) return 0;
  const span = Math.max(1, input.swipeFullLength - dead);
  const s = Math.min(1, (length - dead) / span);
  return s > input.swipeFullSnap ? 1 : Math.max(s, input.swipeMinStrength);
}
