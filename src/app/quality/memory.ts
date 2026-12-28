import type { Tuning } from '../../config/tuning';
import { tierOf, TOP_TIER, type Tier } from '../../render/quality/tiers';

/** The device-preference key the tier is remembered under (SAV-06). */
export const QUALITY_PREF = 'quality';

/**
 * The tier this device last settled on (PH3.3, SAV-06, DEC-0104): a device preference, never in
 * the world save, so it stays with the phone, not the game. Written only when the automatic
 * governor decides on a tier below T3, never for a forced tier; deciding on T3 clears it (every
 * device starts there), so a device that keeps T3 never writes.
 */
export interface QualityMemory {
  readonly v: 1;
  readonly tier: Tier;
  /** When it was decided, ms since the epoch. */
  readonly at: number;
}

/** A remembered tier from whatever was stored, or undefined if it isn't one. */
export function parseQualityMemory(value: unknown): QualityMemory | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const record = value as Record<string, unknown>;
  const { v, tier, at } = record;
  if (v !== 1) return undefined;
  if (typeof tier !== 'number' || !Number.isInteger(tier) || tier < 0 || tier > 3) return undefined;
  if (typeof at !== 'number' || !Number.isFinite(at)) return undefined;
  return { v: 1, tier: tierOf(tier), at };
}

/**
 * The tier to start at. T3 with nothing remembered. A device that settled at T0 (no sky) starts
 * at T1 once `retryHours` have passed since (or if its clock went back), so it can find its way
 * back up; the governor never climbs out of T0.
 */
export function startTier(
  memory: QualityMemory | undefined,
  now: number,
  q: Tuning['quality'],
): Tier {
  if (!memory) return TOP_TIER;
  if (memory.tier === 0) {
    const age = now - memory.at;
    if (!(age >= 0) || age >= q.retryHours * 3_600_000) return 1;
  }
  return memory.tier;
}
