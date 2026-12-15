import type { GroupList } from '../sim';

/**
 * Where a split's new group goes (DEC-0072, UI-007): beside the old one, `gap` px beyond both
 * their edges, at the first of twelve directions round it that is clear of every other group and
 * of where they are headed, on screen if it can be. It starts towards the middle of the screen
 * (right of a group on the left half, left of one on the right) and tries 30° either way in turn.
 */
export interface SplitPlaceInput {
  /** The group being split: its slot, and the middle of its sparks, world px. */
  readonly group: number;
  readonly x: number;
  readonly y: number;
  /** How wide the part that stays and the new group will be, px. */
  readonly stayRadius: number;
  readonly newRadius: number;
  /** `group.splitGap`, px. */
  readonly gap: number;
  /** Every group, from `getGroups`. */
  readonly groups: Readonly<GroupList>;
  /** Whether a world point is comfortably on screen. */
  readonly onScreen: (x: number, y: number) => boolean;
  /** Whether the group is on the left half of the screen. */
  readonly onLeft: boolean;
}

/** Directions tried round the group. */
const TRIES = 12;
/** A place this many px clear of every other group counts as clear. */
const CLEAR = 24;
/** Scores: clear beats on screen beats earlier. */
const CLEAR_SCORE = 1000;
const ON_SCREEN_SCORE = 100;

export function splitPlace(input: SplitPlaceInput, out: { x: number; y: number }): void {
  const { groups } = input;
  const d = input.stayRadius + input.newRadius + input.gap;
  const prefer = input.onLeft ? 0 : Math.PI;
  let best = -Infinity;
  out.x = input.x + Math.cos(prefer) * d;
  out.y = input.y + Math.sin(prefer) * d;
  for (let i = 0; i < TRIES; i++) {
    const a = prefer + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 6);
    const x = input.x + Math.cos(a) * d;
    const y = input.y + Math.sin(a) * d;
    let room = Infinity;
    for (let k = 0; k < groups.count; k++) {
      if (groups.id[k] === input.group) continue;
      const r = (groups.radius[k] ?? 0) + input.newRadius;
      const atX = groups.cx[k] ?? 0;
      const atY = groups.cy[k] ?? 0;
      room = Math.min(
        room,
        Math.hypot(atX - x, atY - y) - r,
        Math.hypot((groups.toX[k] ?? atX) - x, (groups.toY[k] ?? atY) - y) - r,
      );
    }
    const score =
      (room > CLEAR ? CLEAR_SCORE : room) + (input.onScreen(x, y) ? ON_SCREEN_SCORE : 0) - i;
    if (score > best) {
      best = score;
      out.x = x;
      out.y = y;
    }
  }
}
