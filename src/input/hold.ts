import type { Tuning } from '../config/tuning';

/**
 * How far a press on one spot has got in Send (DEC-0072, UI-007), from how long it has been held:
 *
 * - `tap`: shorter than `send.holdSend`: lifting now is a tap, which only selects.
 * - `send`: from `send.holdSend`: lifting now sends the selected groups to the point.
 * - `choose`: from `send.holdChoose`: the popup to choose who goes opens.
 *
 * A press that leaves the dead zone is a drag instead, whatever its length (CTL-02).
 */
export type HoldStage = 'tap' | 'send' | 'choose';

export function holdStage(seconds: number, send: Tuning['send']): HoldStage {
  if (seconds >= Math.max(send.holdChoose, send.holdSend)) return 'choose';
  if (seconds >= send.holdSend) return 'send';
  return 'tap';
}

/** How far from ready to send towards choosing, 0 to 1, for the toast's line. */
export function holdProgress(seconds: number, send: Tuning['send']): number {
  const span = send.holdChoose - send.holdSend;
  if (!(span > 0)) return 1;
  return Math.min(1, Math.max(0, (seconds - send.holdSend) / span));
}
