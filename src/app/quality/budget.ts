import type { Tuning } from '../../config/tuning';
import type { Tier } from '../../render/quality/tiers';
import { FrameWindow } from './frame-window';
import type { FrameSample, GovernorStatus, QualityGovernor, TierLadder } from './governor';

type Q = Tuning['quality'];
/** `rate`: the window looks like the screen's own rate just dropped to `lowPowerFps`; not judged. */
type Verdict = 'good' | 'mixed' | 'over' | 'sim' | 'rate';
type Phase = 'watch' | 'descent' | 'trial';

/** Recent frames looked at for stalls, and how many of them must be stalls to count as frames. */
const STALL_FRAMES = 8;
const STALLS_THAT_COUNT = 3;
/**
 * A stall this soon after another (frame time, ms) is the phone's pace, not a hiccup: it counts,
 * and starts no rest. Hiccups (a pause, a notification) come far apart.
 */
const STALL_GAP_MS = 5000;
/**
 * The share of a window's frames taken as its fastest: its fastest twentieth. A phone at 60 Hz
 * that misses most frames still makes some on time; a screen capped at 30 (Low Power Mode) makes
 * none faster.
 */
const PERIOD_SHARE = 0.05;
/**
 * The display's period is the fastest of the last this many windows' (30 s of judged play at 2 s
 * windows): a window where a slow phone happened to make few frames on time would look like a
 * screen capped at 30.
 */
const PERIOD_WINDOWS = 15;
/**
 * How far under and over a frame at `lowPowerFps` a period may be and still be that cap, ms. More
 * room under: a late rAF is followed by an early one, and timestamps come in whole ms. Not as far
 * as three refreshes at 120 Hz (25 ms) or four at 144 (27.8): those are a phone at 40 or 36 fps.
 */
const CAP_UNDER_MS = 4;
const CAP_OVER_MS = 2;
/** Windows in a row at the cap that show the screen's own rate dropped to it (Low Power Mode on). */
const CAP_WINDOWS = 2;
/**
 * A window whose frames change between faster than the cap and at it this many times or fewer is a
 * change of the screen's rate (Low Power Mode switched on or off, or both), not a phone missing
 * refreshes, which changes back and forth all the time: not judged.
 */
const RATE_SWITCHES = 2;

/**
 * `budget`, the default quality model (PH3.3, VIS-R02, DEC-0104): it judges frame time in windows
 * of `quality.window` seconds.
 *
 * - **What is slow.** A frame is slow past `slowOver` frames at `quality.fps` (and never under
 *   `slowMin` ms: 24 ms at 60 fps, so 90 to 144 Hz screens are never held to their own rate and a
 *   phone that keeps every frame above about 42 fps is left alone). A screen whose own rate is
 *   capped at `lowPowerFps` (Low Power Mode) is judged at that rate instead: drawing less can't
 *   make its frames come faster. The cap is read from the display's period, the fastest twentieth
 *   of frames, the fastest of the last 30 s of windows: 33.3 ms only when no recent window made
 *   frames faster. Two windows in a row at the cap show the screen's rate dropped to it (Low Power
 *   Mode switched on mid-play); the first is not judged, nor a window whose frames went from one
 *   rate to the other only once or twice (switched on or off within it). A window is **over**
 *   budget when more than `dropShare` of its frames are slow, or of its time is lost to stalls
 *   that count. It is **sim**-bound instead when the sim alone, per
 *   step, would need `simBound` of a frame at `quality.fps`: drawing less can't help, so nothing
 *   moves. It is **good** at `climbShare` or fewer slow frames. A descent or a climb is judged at
 *   the cap only if the screen was capped when it began; otherwise at `quality.fps` alone, to the
 *   end, so a phone at a steady 30 with a few frames on time can't pass as a capped screen in it.
 * - **Dropping.** `dropWindows` over windows in a row start a descent: the tier drops one rung,
 *   waits `settle` (the sky redraws in strips) and is judged for `verifyWindows` windows. All of
 *   them neither over nor sim-bound (frames got faster) and the tier is kept. Any still slow and
 *   it drops again. At the bottom, still slow, it keeps the highest tier whose frames were within
 *   1/`helped` of the fastest seen, which is where it started if nothing helped (the one move of
 *   more than a rung, and the one that can bring the sky back mid-play), and waits before another
 *   descent (`climbAfter`, doubling to `waitMax`). This is why it never stops at "the drop didn't
 *   help" halfway down: a phone bound by the sky's full-screen pass only gets faster at T0.
 * - **Climbing.** `climbAfter` seconds of good windows at a tier try the tier above, judged the
 *   same way; any window not good and it goes straight back, and that tier waits twice as long
 *   before the next try (to `waitMax`), so a phone at the edge settles instead of flickering. It never climbs out of T0 (the controller retries a tier up
 *   after `retryHours`).
 * - **Not judged.** The first `warmup` seconds; `resume` after a frame time of 0 (a return from
 *   the background) or a hiccup, a stall (over `stallMs`) with no other in the last 5 s and
 *   fewer than 3 in the last 8 frames, and the window before either (the frames that catch up
 *   after them then start a new one); `settle` after a change; and whatever the controller rests
 *   it for (a redraw's hitch, the panel), which keeps the window. Stalls that are not hiccups are
 *   the phone's pace: they count. Waits count frame time, clamped at `stallMs`.
 *
 * Pure and allocation-free per frame: fixed-size state, one histogram (STD-04, DEC-0079).
 */
export function createBudgetGovernor(stepHz: number): QualityGovernor {
  const win = new FrameWindow();
  /** The last windows' fastest frames, ms (0: none yet), and the next slot to write. */
  const periods = new Float64Array(PERIOD_WINDOWS);
  let periodAt = 0;
  /** Window time so far, ms (frame times clamped at `stallMs`). */
  let winMs = 0;
  let tier: Tier = 3;
  let settled: Tier | -1 = -1;
  let phase: Phase = 'watch';
  /** Frame time left not judged, ms. */
  let quiet = 0;
  let resting = false;
  /** The last `STALL_FRAMES` frames, one bit each: 1 a stall. */
  let stallBits = 0;
  /** Frame time since the last stall, ms. */
  let sinceStall = Number.POSITIVE_INFINITY;
  /**
   * This window's frames by rate: the last one's class (0 none yet, 1 faster than the cap, 2 at
   * it; slower frames don't count) and how many times it changed.
   */
  let rateClass = 0;
  let rateSwitches = 0;
  /** Windows in a row whose fastest frames were at the `lowPowerFps` cap. */
  let capRun = 0;
  /** Whether the screen's own rate is capped (as the last window found). */
  let capped = false;
  /** The last window's verdict at `quality.fps` alone, cap or no cap. */
  let strict: Verdict = 'good';
  /** Whether the drop or climb being checked started on a capped screen. */
  let checkCapped = false;

  // Watching.
  let overRun = 0;
  let overSum = 0;
  let goodMs = 0;
  /** Failed climbs from each tier: the wait before the next doubles with each. */
  const climbFails = new Uint8Array(4);
  /** Descents that reached the bottom still slow, and the time left before another may start, ms. */
  let descentFails = 0;
  let dropBlock = 0;

  // Checking a drop or a climb.
  let anchor: Tier = 3;
  /** Mean frame time measured at each tier in this descent, ms (NaN: not seen). */
  const seen = new Float64Array(4);
  let verifyLeft = 0;
  /** Whether any window checking this rung was still slow. */
  let verifySlow = false;
  let verifySum = 0;
  let verifyN = 0;
  let trialFrom: Tier = 3;

  const status: GovernorStatus = {
    state: 'warmup',
    reason: 'starting',
    periodMs: 0,
    slowShare: 0,
    verdict: '',
    drops: 0,
    climbs: 0,
    reverts: 0,
    changes: 0,
  };

  const backoff = (q: Q, fails: number): number =>
    Math.min(q.climbAfter * 2 ** fails, q.waitMax) * 1000;

  function clearWindow(): void {
    win.clear();
    winMs = 0;
    rateClass = 0;
    rateSwitches = 0;
  }

  function setState(): void {
    if (quiet > 0) status.state = resting ? 'resting' : 'warmup';
    else
      status.state = phase === 'watch' ? 'watching' : phase === 'descent' ? 'checking' : 'trying';
  }

  function move(to: Tier, q: Q): void {
    if (to !== tier) {
      tier = to;
      status.changes++;
    }
    quiet = Math.max(quiet, q.settle * 1000);
    resting = true;
    clearWindow();
  }

  /** Skips the next `ms` of frame time. The window keeps what it has (a tier change clears it). */
  function rest(ms: number): void {
    if (!(ms > 0)) return;
    if (ms > quiet) {
      quiet = ms;
      resting = true;
    }
    setState();
  }

  /**
   * A return from the background or a hiccup: skips the next `ms` and starts a new window after,
   * so frames that catch up slowly past the rest can't fill two windows.
   */
  function pause(ms: number): void {
    clearWindow();
    rest(ms);
  }

  /** Checks the tier just moved to. `checkCapped` is kept from where the descent or climb began. */
  function startCheck(q: Q): void {
    verifyLeft = Math.max(1, Math.round(q.verifyWindows));
    verifySlow = false;
    verifySum = 0;
    verifyN = 0;
  }

  /**
   * Judges the window. Returns its verdict at the screen's own rate (`rate` when that may have
   * just dropped to the cap) and sets `strict`, its verdict at `quality.fps` alone.
   */
  function judge(q: Q): Verdict {
    const low = win.percentile(PERIOD_SHARE);
    const cap = 1000 / q.lowPowerFps;
    const capLike = atCap(low, cap);
    capRun = capLike ? capRun + 1 : 0;
    // The screen's own rate dropped to the cap: forget the faster frames it used to make.
    if (capRun >= CAP_WINDOWS) periods.fill(0);
    periods[periodAt] = low;
    periodAt = (periodAt + 1) % PERIOD_WINDOWS;
    let period = Number.POSITIVE_INFINITY;
    for (let k = 0; k < PERIOD_WINDOWS; k++) {
      const p = periods[k] ?? 0;
      if (p > 0 && p < period) period = p;
    }
    status.periodMs = period;
    capped = atCap(period, cap);
    const frameBudget = 1000 / q.fps;
    // The sim's cost per frame at the target rate, from its cost per step.
    const simNeed = win.steps > 0 ? (win.sim / win.steps) * (stepHz / q.fps) : 0;
    const simSlow = simNeed > q.simBound * frameBudget;
    const n = Math.max(1, win.n);
    // Time lost to stalls that count (the phone's pace), as a share of the window.
    const stalled = win.clamped > 0 ? win.stalled / win.clamped : 0;
    const strictShare = Math.max(
      win.countOver(Math.max(q.slowOver * frameBudget, q.slowMin)) / n,
      stalled,
    );
    strict = verdictOf(strictShare, simSlow, q);
    if (!capped) {
      status.slowShare = strictShare;
      // At the cap, but recent windows made faster frames: wait for the next to tell. Or the
      // frames went from one rate to the other once or twice: the screen's rate changed.
      const switched = rateSwitches >= 1 && rateSwitches <= RATE_SWITCHES;
      return capLike || (switched && strict === 'over') ? 'rate' : strict;
    }
    const share = Math.max(win.countOver(Math.max(q.slowOver * period, q.slowMin)) / n, stalled);
    status.slowShare = share;
    return verdictOf(share, simSlow, q);
  }

  function watch(verdict: Verdict, mean: number, ms: number, q: Q, ladder: TierLadder): void {
    dropBlock = Math.max(0, dropBlock - ms);
    if (verdict === 'over') {
      goodMs = 0;
      overRun++;
      overSum += mean;
      if (overRun < Math.max(1, Math.round(q.dropWindows))) return;
      const below = ladder.below(tier);
      if (below === -1) {
        status.reason = 'slow, nothing lower';
        return;
      }
      if (dropBlock > 0) {
        status.reason = 'slow, waiting to try again';
        return;
      }
      anchor = tier;
      seen.fill(Number.NaN);
      seen[anchor] = overSum / overRun;
      overRun = 0;
      overSum = 0;
      phase = 'descent';
      status.drops++;
      status.reason = 'slow: dropping';
      checkCapped = capped;
      startCheck(q);
      move(below, q);
      return;
    }
    overRun = 0;
    overSum = 0;
    if (verdict !== 'good') return;
    goodMs += ms;
    // Never climbs out of T0: the sky doesn't come back after good play mid-session.
    if (tier === 0 || goodMs < backoff(q, climbFails[tier] ?? 0)) return;
    const above = ladder.above(tier);
    goodMs = 0;
    if (above === -1) return;
    trialFrom = tier;
    phase = 'trial';
    status.climbs++;
    status.reason = 'fast: trying a tier up';
    checkCapped = capped;
    startCheck(q);
    move(above, q);
  }

  function descend(verdict: Verdict, mean: number, q: Q, ladder: TierLadder): void {
    verifySum += mean;
    verifyN++;
    // Kept only if every check window got faster. A sim-bound window is still slow: the drop
    // only moved the blame. One slow window among them is noise at the edge, not help.
    if (verdict === 'over' || verdict === 'sim') verifySlow = true;
    if (--verifyLeft > 0) return;
    seen[tier] = verifySum / verifyN;
    phase = 'watch';
    if (!verifySlow) {
      settled = tier;
      status.reason = 'dropped: it helped';
      return;
    }
    const below = ladder.below(tier);
    if (below !== -1) {
      phase = 'descent';
      status.drops++;
      status.reason = 'still slow: dropping';
      startCheck(q);
      move(below, q);
      return;
    }
    // At the bottom and still over: keep the highest tier that was nearly as fast as the fastest.
    let fastest = Number.POSITIVE_INFINITY;
    for (let t = 0; t <= anchor; t++) {
      const ms = seen[t] ?? Number.NaN;
      if (ms === ms && ms < fastest) fastest = ms;
    }
    let best: Tier = tier;
    for (let t = anchor; t >= 0; t--) {
      const ms = seen[t] ?? Number.NaN;
      if (ms === ms && ms <= fastest / q.helped) {
        best = t as Tier;
        break;
      }
    }
    settled = best;
    // Slow even at the bottom: lower tiers won't help more, so wait (longer each time) before
    // another descent.
    dropBlock = backoff(q, descentFails);
    descentFails = Math.min(descentFails + 1, 16);
    if (best === anchor) {
      // Nothing helped: draw as before.
      status.reverts++;
      status.reason = 'nothing helped: back';
    } else {
      status.reason =
        best === tier ? 'slow everywhere: lowest helped' : 'slow everywhere: best kept';
    }
    if (best !== tier) move(best, q);
  }

  function trial(verdict: Verdict, q: Q): void {
    // Kept only on good windows: a climb into mixed frames would be dropped again soon after.
    if (verdict !== 'good') {
      climbFails[trialFrom] = Math.min((climbFails[trialFrom] ?? 0) + 1, 16);
      phase = 'watch';
      goodMs = 0;
      settled = trialFrom;
      status.reverts++;
      status.reason = 'climb too slow: back';
      move(trialFrom, q);
      return;
    }
    if (--verifyLeft > 0) return;
    phase = 'watch';
    goodMs = 0;
    settled = tier;
    status.reason = 'climbed';
  }

  return {
    get tier() {
      return tier;
    },
    get settled() {
      return settled;
    },
    status,
    reset(start, q) {
      tier = start;
      settled = -1;
      periods.fill(0);
      periodAt = 0;
      phase = 'watch';
      quiet = q.warmup * 1000;
      resting = false;
      stallBits = 0;
      sinceStall = Number.POSITIVE_INFINITY;
      capRun = 0;
      capped = false;
      strict = 'good';
      checkCapped = false;
      overRun = 0;
      overSum = 0;
      goodMs = 0;
      climbFails.fill(0);
      descentFails = 0;
      dropBlock = 0;
      seen.fill(Number.NaN);
      clearWindow();
      status.reason = 'starting';
      status.periodMs = 0;
      status.slowShare = 0;
      status.verdict = '';
      status.drops = 0;
      status.climbs = 0;
      status.reverts = 0;
      status.changes = 0;
      setState();
    },
    rest,
    frame(sample: FrameSample, q: Q, ladder: TierLadder): Tier {
      const f = sample.frameMs;
      if (!Number.isFinite(f) || f < 0) return tier;
      if (f === 0) {
        pause(q.resume * 1000);
        return tier;
      }
      const stall = f > q.stallMs;
      const clamped = Math.min(f, q.stallMs);
      stallBits = ((stallBits << 1) | (stall ? 1 : 0)) & ((1 << STALL_FRAMES) - 1);
      if (stall) {
        const hiccup = sinceStall >= STALL_GAP_MS && popCount(stallBits) < STALLS_THAT_COUNT;
        sinceStall = 0;
        if (hiccup) {
          // Not judged, nor the frames that catch up after it.
          pause(q.resume * 1000);
          return tier;
        }
      } else {
        sinceStall += clamped;
      }
      if (quiet > 0) {
        quiet -= clamped;
        if (quiet <= 0) {
          quiet = 0;
          resting = false;
        }
        setState();
        return tier;
      }
      win.add(f, q.stallMs, sample.simMs, sample.steps);
      winMs += clamped;
      const cap = 1000 / q.lowPowerFps;
      const rate = f < cap - CAP_UNDER_MS ? 1 : f <= cap + CAP_OVER_MS ? 2 : 0;
      if (rate !== 0) {
        if (rateClass !== 0 && rate !== rateClass) rateSwitches++;
        rateClass = rate;
      }
      if (winMs < q.window * 1000) return tier;

      const ms = winMs;
      const verdict = judge(q);
      const mean = win.mean();
      clearWindow();
      // A drop or a climb is judged at the screen's own rate only if it was capped before it
      // began: a screen that looks capped only since is the change making frames slower.
      const used = phase === 'watch' || checkCapped ? verdict : strict;
      status.verdict = used;
      if (used === 'rate') {
        // A window at a new screen rate is not judged, and breaks a run of over windows.
        overRun = 0;
        overSum = 0;
      } else {
        if (phase === 'watch') watch(used, mean, ms, q, ladder);
        else if (phase === 'descent') descend(used, mean, q, ladder);
        else trial(used, q);
      }
      setState();
      return tier;
    },
  };
}

/** Whether a frame time (a display period) is the `cap` frame time. */
function atCap(ms: number, cap: number): boolean {
  return ms >= cap - CAP_UNDER_MS && ms <= cap + CAP_OVER_MS;
}

/** Set bits in `bits`. */
function popCount(bits: number): number {
  let n = 0;
  for (let b = bits; b !== 0; b &= b - 1) n++;
  return n;
}

/** A window's verdict from its share of slow frames. */
function verdictOf(share: number, simSlow: boolean, q: Q): Verdict {
  if (share > q.dropShare) return simSlow ? 'sim' : 'over';
  return share <= q.climbShare ? 'good' : 'mixed';
}
