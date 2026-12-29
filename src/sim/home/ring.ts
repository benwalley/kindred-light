import type { Tuning } from '../../config/tuning';
import { HomePhase, type Home } from '../state';

const TAU = Math.PI * 2;

/**
 * Where spark `k` of the `n` on home's ring is, rad, at `seconds` of sim time (OUT-02, DEC-0119):
 * evenly spaced, the ring turning at `home.ringTurn`. The sim sets sparks taken off from here and
 * the renderer draws the ring round it, adding each spark's own tiny drift (DEC-0121).
 */
export function ringAngle(home: Tuning['home'], k: number, n: number, seconds: number): number {
  return seconds * home.ringTurn + (TAU * k) / Math.max(1, n);
}

/** Room left on home for sparks put on or made: its limit less those on it, landing and budding. */
export function homeRoom(state: Home, tuning: Tuning['home']): number {
  const used = state.ring.length + state.landing.length + state.buds.length;
  return Math.max(0, Math.round(tuning.holds) - used);
}

/**
 * How far round home its light reaches, world px from its middle (WLD-15, WLD-20): its surface
 * plus `sight.homeLight` once it is settled, none before. Healing heals there (WLD-11); the
 * renderer lifts the dark there, spreading as the wave (DEC-0120).
 */
export function homeLight(state: Home, sight: Tuning['sight'], field: Tuning['field']): number {
  if (state.phase !== HomePhase.home || !(field.startPlanetRadius > 0)) return 0;
  return field.startPlanetRadius + Math.max(0, sight.homeLight);
}
