import type { Tuning } from '../../config/tuning';
import type { DevicePrefs } from '../../platform/device-prefs';
import {
  applyTier,
  createFxValues,
  sameCost,
  sparkGlowAt,
  tierOf,
  TOP_TIER,
  type Tier,
} from '../../render/quality/tiers';
import {
  qualityModelFor,
  type FrameSample,
  type GovernorStatus,
  type QualityGovernor,
  type QualityModel,
  type TierLadder,
} from './governor';
import { parseQualityMemory, QUALITY_PREF, startTier, type QualityMemory } from './memory';

/**
 * Frame time not judged after the sky's cache was drawn whole (a one-frame hitch), ms: that frame
 * and the next, whose time holds the hitch. The window keeps the frames before it.
 */
const AT_ONCE_REST_MS = 100;

export interface QualityOptions {
  /**
   * The live tuning: `quality.*` and `fx.*` are read every frame, so the panel applies at once
   * (`retryHours` when the game starts).
   */
  readonly tuning: Tuning;
  readonly prefs: DevicePrefs;
  /** Whether the effect passes can run at all (DEC-0002). Without, only the sparks' glow differs. */
  readonly webgl: boolean;
  /** Wall-clock time, ms since the epoch: when a tier was decided. */
  readonly now?: () => number;
}

/**
 * The quality controller (PH3.3, VIS-R02, DEC-0104): the one writer of the tier drawn. It holds
 * the tier `quality.force` names, or feeds every frame's timing to the governor `quality.model`
 * names (MOD-03) and draws the tier it picks. It remembers what the governor decides as a device
 * preference (SAV-06) and starts there next time. It never reads the game; the renderer reads
 * `tier` (effects.ts caps the fx values with it).
 */
export interface Quality {
  /** The tier to draw at. */
  readonly tier: Tier;
  /** Whether the governor picks the tier (`quality.force` is -1). */
  readonly auto: boolean;
  /** The governor's model id. */
  readonly model: string;
  readonly status: Readonly<GovernorStatus>;
  /** The governor's last decision since it started, or -1. */
  readonly settled: Tier | -1;
  /**
   * The tier automatic play starts at: what this device remembers, from an earlier session or
   * decided since (going back to automatic after a forced tier starts here).
   */
  readonly start: Tier;
  /** What this device remembered when the game started, if anything. */
  readonly remembered: QualityMemory | undefined;
  /** Tier changes since the game started, forced or not. */
  readonly changes: number;
  /**
   * The tier the player chose to hold in Settings (PH4.6), or -1 for Auto. `quality.force` (the
   * debug panel) still wins over it.
   */
  readonly choice: Tier | -1;
  /** Holds tier `tier` for the player, or -1 to let the governor pick again; kept on this device. */
  choose(tier: Tier | -1): void;
  /**
   * While true, frames are not judged (the tuning panel is open over the game). Frame time after
   * it clears is not judged for `quality.resume`.
   */
  held: boolean;
  /**
   * Counts one frame. `atOnce` is how many times the sky's cache has been drawn whole in one frame
   * so far: a rise is a known hitch, not a slow device, so it isn't judged.
   */
  frame(sample: FrameSample, atOnce: number): Tier;
  /** Forgets the remembered tier on this device and starts the governor again at T3. */
  forget(): void;
  /** Calls `listener` whenever the tier changes. Returns an unsubscribe. */
  onChange(listener: (tier: Tier) => void): () => void;
}

/** The device preference holding the player's Graphics choice (PH4.6). */
export const CHOICE_PREF = 'qualityChoice';

export function createQuality(options: QualityOptions): Quality {
  const { tuning, prefs, webgl } = options;
  const now = options.now ?? (() => Date.now());
  const stepHz = tuning.sim.hz;
  const listeners = new Set<(tier: Tier) => void>();

  let remembered = parseQualityMemory(prefs.read(QUALITY_PREF));
  let start = startTier(remembered, now(), tuning.quality);
  let model: QualityModel = qualityModelFor(tuning.quality);
  let governor: QualityGovernor = model.create(stepHz);
  const stored0 = prefs.read(CHOICE_PREF);
  let choice: Tier | -1 =
    typeof stored0 === 'number' && stored0 >= 0 && stored0 <= TOP_TIER ? tierOf(stored0) : -1;
  /** The tier held: the debug panel's, else the player's, else -1. */
  const holding = (): number => {
    const force = Math.round(tuning.quality.force);
    return force >= 0 ? force : choice;
  };
  let forced = holding() >= 0;
  let tier: Tier = forced ? tierOf(holding()) : start;
  let changes = 0;
  let held = false;
  let resumeOnRelease = false;
  let lastAtOnce = -1;
  let lastSettled: Tier | -1 = -1;
  /** Whether a tier is stored on this device now. */
  let stored = remembered !== undefined;
  governor.reset(start, tuning.quality);

  // Scratch for the ladder: written by applyTier, never reallocated.
  const scratchA = createFxValues(tuning.fx);
  const scratchB = createFxValues(tuning.fx);
  const costsDiffer = (upper: Tier, lower: Tier): boolean => {
    const q = tuning.quality;
    applyTier(tuning.fx, q, upper, scratchA);
    applyTier(tuning.fx, q, lower, scratchB);
    return !sameCost(scratchA, sparkGlowAt(upper, q), scratchB, sparkGlowAt(lower, q), webgl);
  };
  const ladder: TierLadder = {
    below(from) {
      for (let t = from - 1; t >= 0; t--) if (costsDiffer(from, t as Tier)) return t as Tier;
      return -1;
    },
    above(from) {
      for (let t = from + 1; t <= TOP_TIER; t++) if (costsDiffer(t as Tier, from)) return t as Tier;
      return -1;
    },
  };

  function setTier(next: Tier): void {
    if (next === tier) return;
    tier = next;
    changes++;
    for (const listener of listeners) listener(tier);
  }

  /**
   * Remembers a decision. T3 is where every device starts, so deciding on it clears the memory:
   * a device that keeps T3 holds nothing (and never writes, unless it had a lower tier stored).
   */
  function remember(decided: Tier): void {
    start = decided;
    if (decided === TOP_TIER) {
      if (stored) prefs.write(QUALITY_PREF, undefined);
      stored = false;
      return;
    }
    prefs.write(QUALITY_PREF, { v: 1, tier: decided, at: now() } satisfies QualityMemory);
    stored = true;
  }

  function restart(at: Tier): void {
    governor.reset(at, tuning.quality);
    lastSettled = -1;
    resumeOnRelease = false;
    setTier(governor.tier);
  }

  return {
    get tier() {
      return tier;
    },
    get auto() {
      return !forced;
    },
    get model() {
      return model.id;
    },
    get status() {
      return governor.status;
    },
    get settled() {
      return governor.settled;
    },
    get start() {
      return start;
    },
    get remembered() {
      return remembered;
    },
    get changes() {
      return changes;
    },
    get held() {
      return held;
    },
    set held(value: boolean) {
      if (held && !value) resumeOnRelease = true;
      held = value;
    },
    frame(sample, atOnce) {
      const q = tuning.quality;
      const force = holding();
      if (force >= 0) {
        forced = true;
        setTier(tierOf(force));
        lastAtOnce = atOnce;
        return tier;
      }
      const next = qualityModelFor(q);
      if (forced || next !== model) {
        // Automatic again, or another model: start it where the device starts (or from the
        // tier on screen, for a model change mid-play).
        const at = forced ? start : tier;
        forced = false;
        if (next !== model) {
          model = next;
          governor = model.create(stepHz);
        }
        restart(at);
      }
      if (held) {
        lastAtOnce = atOnce;
        return tier;
      }
      if (resumeOnRelease) {
        resumeOnRelease = false;
        governor.rest(q.resume * 1000);
      }
      if (atOnce > lastAtOnce && lastAtOnce >= 0) governor.rest(AT_ONCE_REST_MS);
      lastAtOnce = atOnce;
      setTier(governor.frame(sample, q, ladder));
      const settled = governor.settled;
      if (settled !== -1 && settled !== lastSettled) {
        lastSettled = settled;
        remember(settled);
      }
      return tier;
    },
    get choice() {
      return choice;
    },
    choose(next) {
      choice = next;
      prefs.write(CHOICE_PREF, next >= 0 ? next : undefined);
    },
    forget() {
      prefs.write(QUALITY_PREF, undefined);
      remembered = undefined;
      stored = false;
      start = TOP_TIER;
      if (!forced) restart(TOP_TIER);
    },
    onChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
