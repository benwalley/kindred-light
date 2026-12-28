import { describe, expect, it } from 'vitest';
import { QUALITY_MODELS, qualityModelFor } from '../../src/app/quality/governor';
import { parseQualityMemory, QUALITY_PREF, startTier } from '../../src/app/quality/memory';
import { createQuality, type Quality } from '../../src/app/quality/quality';
import { createTuning, type Tuning } from '../../src/config/tuning';
import { setTuningValue } from '../../src/config/tuning-paths';
import {
  localDevicePrefs,
  memoryDevicePrefs,
  prefsStorageKey,
  type DevicePrefs,
} from '../../src/platform/device-prefs';
import type { Tier } from '../../src/render/quality/tiers';
import { FakeDevice, runDevice, type DeviceSpec } from '../support/fake-device';

/**
 * PH3.3 (VIS-R02, SAV-06, DEC-0104): the quality controller holds the tier `quality.force` names
 * or lets the governor pick, and remembers only what the governor decides, on this device.
 */
const HOUR = 3_600_000;
const NOW = 1_800_000_000_000;

/** Records every write, so a test can tell that nothing was stored. */
function countingPrefs(initial: Record<string, unknown> = {}): DevicePrefs & { writes: number } {
  const inner = memoryDevicePrefs(initial);
  const prefs = {
    writes: 0,
    read: (key: string) => inner.read(key),
    write(key: string, value: unknown) {
      prefs.writes++;
      inner.write(key, value);
    },
  };
  return prefs;
}

function auto(edit?: (t: Tuning) => void): Tuning {
  const t = createTuning();
  setTuningValue(t, 'quality.force', -1);
  edit?.(t);
  return t;
}

const skyBound: DeviceSpec = { hz: 60, cost: [9, 20, 20, 20], jitter: 0.3 };
const fast: DeviceSpec = { hz: 60, cost: [3, 4, 5, 6], jitter: 0.3 };

function play(quality: Quality, spec: DeviceSpec, seconds: number, atOnce = () => 0) {
  return runDevice(new FakeDevice(spec), seconds, quality.tier, (s) => quality.frame(s, atOnce()));
}

describe('PH3.3: the quality controller', () => {
  it('ships automatic (DEC-0105): a slow phone drops, a phone that keeps up stays and writes nothing', () => {
    expect(createTuning().quality.force).toBe(-1);
    const slow = createQuality({ tuning: createTuning(), prefs: countingPrefs(), webgl: true });
    expect(slow.auto).toBe(true);
    play(slow, skyBound, 120);
    expect(slow.tier).toBe(0);
    const prefs = countingPrefs();
    const keepsUp = createQuality({ tuning: createTuning(), prefs, webgl: true });
    const r = play(keepsUp, fast, 120);
    expect(r.changes).toBe(0);
    expect(prefs.writes).toBe(0);
  });

  it('quality.force 3 holds T3: no tier change and no storage write, however slow the phone', () => {
    const prefs = countingPrefs();
    const tuning = createTuning();
    setTuningValue(tuning, 'quality.force', 3);
    const quality = createQuality({ tuning, prefs, webgl: true, now: () => NOW });
    expect(quality.auto).toBe(false);
    const r = play(quality, skyBound, 120);
    expect(r.changes).toBe(0);
    expect(quality.tier).toBe(3);
    expect(prefs.writes).toBe(0);
  });

  it('quality.force holds any tier at once, and -1 hands it to the governor', () => {
    const tuning = createTuning();
    const quality = createQuality({ tuning, prefs: countingPrefs(), webgl: true });
    const sample = { frameMs: 16.7, simMs: 1, steps: 2 };
    setTuningValue(tuning, 'quality.force', 1);
    expect(quality.frame(sample, 0)).toBe(1);
    setTuningValue(tuning, 'quality.force', 0);
    expect(quality.frame(sample, 0)).toBe(0);
    expect(quality.changes).toBe(2);
    setTuningValue(tuning, 'quality.force', -1);
    // Automatic again: from where this device starts (nothing remembered: T3).
    expect(quality.frame(sample, 0)).toBe(3);
    expect(quality.auto).toBe(true);
  });

  it('automatic: a slow phone drops, and remembers where it settled', () => {
    const prefs = countingPrefs();
    const quality = createQuality({ tuning: auto(), prefs, webgl: true, now: () => NOW });
    play(quality, skyBound, 120);
    expect(quality.tier).toBe(0);
    expect(parseQualityMemory(prefs.read(QUALITY_PREF))).toEqual({ v: 1, tier: 0, at: NOW });
    // Only decisions are written, not every change: three drops, one decision.
    expect(quality.changes).toBe(3);
    expect(prefs.writes).toBe(1);
  });

  it('automatic again after a forced tier starts from what it last decided', () => {
    const tuning = auto();
    const prefs = countingPrefs();
    const quality = createQuality({ tuning, prefs, webgl: true, now: () => NOW });
    play(quality, skyBound, 120);
    expect(quality.tier).toBe(0);
    expect(quality.start).toBe(0);
    const sample = { frameMs: 16.7, simMs: 1, steps: 2 };
    setTuningValue(tuning, 'quality.force', 3);
    expect(quality.frame(sample, 0)).toBe(3);
    setTuningValue(tuning, 'quality.force', -1);
    expect(quality.frame(sample, 0)).toBe(0);
    expect(prefs.writes).toBe(1);
  });

  it('T3 is never stored: a descent where nothing helped writes nothing', () => {
    const prefs = countingPrefs();
    const quality = createQuality({ tuning: auto(), prefs, webgl: true, now: () => NOW });
    play(quality, { hz: 60, cost: [20, 20, 20, 20], jitter: 0.3 }, 120);
    expect(quality.status.reverts).toBeGreaterThan(0);
    expect(quality.settled).toBe(3);
    expect(prefs.writes).toBe(0);
  });

  it('a climb back to T3 clears the tier stored', () => {
    const prefs = countingPrefs({ [QUALITY_PREF]: { v: 1, tier: 2, at: NOW - HOUR } });
    const quality = createQuality({ tuning: auto(), prefs, webgl: true, now: () => NOW });
    expect(quality.tier).toBe(2);
    play(quality, fast, 120);
    expect(quality.tier).toBe(3);
    expect(prefs.read(QUALITY_PREF)).toBeUndefined();
    expect(prefs.writes).toBe(1);
  });

  it('Low Power Mode switched on in the middle of a descent: back, no write', () => {
    for (const at of [8, 10, 15]) {
      const prefs = countingPrefs();
      const quality = createQuality({ tuning: auto(), prefs, webgl: true, now: () => NOW });
      play(quality, { hz: (s) => (s < at ? 60 : 30), cost: [20, 20, 20, 20], jitter: 0.3 }, 120);
      expect(quality.tier).toBe(3);
      expect(quality.status.reason).toBe('nothing helped: back');
      expect(prefs.writes).toBe(0);
    }
  });

  it('Low Power Mode switched on mid-play: no change, no write', () => {
    const prefs = countingPrefs();
    const quality = createQuality({ tuning: auto(), prefs, webgl: true, now: () => NOW });
    const r = play(
      quality,
      { hz: (s) => (s < 60 ? 60 : 30), cost: [3, 4, 5, 6], jitter: 0.3 },
      300,
    );
    expect(r.changes).toBe(0);
    expect(prefs.writes).toBe(0);
  });

  it('automatic: a phone that keeps up never writes', () => {
    const prefs = countingPrefs();
    const quality = createQuality({ tuning: auto(), prefs, webgl: true });
    play(quality, fast, 300);
    expect(quality.tier).toBe(3);
    expect(prefs.writes).toBe(0);
  });

  it('starts where it settled last time', () => {
    const prefs = countingPrefs({ [QUALITY_PREF]: { v: 1, tier: 2, at: NOW - HOUR } });
    const quality = createQuality({ tuning: auto(), prefs, webgl: true, now: () => NOW });
    expect(quality.tier).toBe(2);
    expect(quality.start).toBe(2);
    expect(quality.remembered?.tier).toBe(2);
  });

  it('a phone that settled at T0 tries T1 after retryHours (or if its clock went back)', () => {
    const q = createTuning().quality;
    const memory = (at: number) => parseQualityMemory({ v: 1, tier: 0, at });
    expect(startTier(memory(NOW - HOUR), NOW, q)).toBe(0);
    expect(startTier(memory(NOW - q.retryHours * HOUR), NOW, q)).toBe(1);
    expect(startTier(memory(NOW + HOUR), NOW, q)).toBe(1);
    expect(startTier(undefined, NOW, q)).toBe(3);
    expect(startTier(parseQualityMemory({ v: 1, tier: 1, at: 0 }), NOW, q)).toBe(1);
  });

  it('anything stored that is not a memory is ignored', () => {
    for (const junk of [
      null,
      7,
      'T2',
      [],
      { v: 2, tier: 1, at: 0 },
      { v: 1, tier: 4, at: 0 },
      { v: 1, tier: 1.5, at: 0 },
      { v: 1, tier: 1, at: 'now' },
      { v: 1, tier: 1, at: Number.NaN },
    ])
      expect(parseQualityMemory(junk)).toBeUndefined();
    const quality = createQuality({
      tuning: auto(),
      prefs: countingPrefs({ [QUALITY_PREF]: { v: 1, tier: 9 } }),
      webgl: true,
    });
    expect(quality.tier).toBe(3);
  });

  it('forget() clears the memory and starts again at T3', () => {
    const prefs = countingPrefs({ [QUALITY_PREF]: { v: 1, tier: 1, at: NOW } });
    const quality = createQuality({ tuning: auto(), prefs, webgl: true, now: () => NOW });
    expect(quality.tier).toBe(1);
    quality.forget();
    expect(quality.tier).toBe(3);
    expect(prefs.read(QUALITY_PREF)).toBeUndefined();
  });

  it('frames are not judged while held (the tuning panel is open)', () => {
    const quality = createQuality({ tuning: auto(), prefs: countingPrefs(), webgl: true });
    quality.held = true;
    play(quality, skyBound, 120);
    expect(quality.tier).toBe(3);
    quality.held = false;
    play(quality, skyBound, 60);
    expect(quality.tier).toBeLessThan(3);
  });

  it('a cache drawn whole is a known hitch: the frame that holds it is not judged', () => {
    // A phone that keeps up, but the cache is drawn whole every 20 frames (the camera outrunning
    // it): the next frame's time holds a 200 ms hitch.
    const mostSlow = (told: boolean): number => {
      const quality = createQuality({ tuning: auto(), prefs: countingPrefs(), webgl: true });
      let draws = 0;
      let hitch = false;
      let most = 0;
      for (let k = 0; k < 60 * 60; k++) {
        const frameMs = hitch ? 200 : 1000 / 60;
        hitch = k % 20 === 19;
        if (hitch) draws++;
        quality.frame({ frameMs, simMs: 1, steps: 2 }, told ? draws : 0);
        most = Math.max(most, quality.status.slowShare);
      }
      expect(quality.tier).toBe(3);
      return most;
    };
    expect(mostSlow(true)).toBe(0);
    // Not told of the draws, the hitches are slow frames.
    expect(mostSlow(false)).toBeGreaterThan(0);
  });

  it('caches drawn whole often still leave a slow phone judged', () => {
    const quality = createQuality({ tuning: auto(), prefs: countingPrefs(), webgl: true });
    let draws = 0;
    // Drawn whole about every 1.5 s: each rests a moment, none throws away the window.
    runDevice(new FakeDevice(skyBound), 60, 3, (s) => {
      const t = quality.frame(s, Math.floor(draws));
      draws += s.frameMs / 1500;
      return t;
    });
    expect(quality.tier).toBeLessThan(3);
  });

  it('without WebGL nothing costs less below T3 (unless T0 drops the glow): it never moves', () => {
    const quality = createQuality({ tuning: auto(), prefs: countingPrefs(), webgl: false });
    play(quality, skyBound, 120);
    expect(quality.tier).toBe(3);
  });

  it('the fixed model stays where it starts', () => {
    const quality = createQuality({
      tuning: auto((t) => setTuningValue(t, 'quality.model', 1)),
      prefs: countingPrefs(),
      webgl: true,
    });
    expect(quality.model).toBe('fixed');
    play(quality, skyBound, 120);
    expect(quality.tier).toBe(3);
  });

  it('every model has an id, and quality.model picks one', () => {
    const t = createTuning();
    expect(QUALITY_MODELS.map((m) => m.id)).toEqual(['budget', 'fixed']);
    setTuningValue(t, 'quality.model', 1);
    expect(qualityModelFor(t.quality).id).toBe('fixed');
    expect(qualityModelFor({ ...t.quality, model: 7 }).id).toBe('budget');
  });

  it('tells listeners of each change', () => {
    const tuning = createTuning();
    const quality = createQuality({ tuning, prefs: countingPrefs(), webgl: true });
    const seen: Tier[] = [];
    const stop = quality.onChange((t) => seen.push(t));
    setTuningValue(tuning, 'quality.force', 2);
    quality.frame({ frameMs: 16.7, simMs: 1, steps: 2 }, 0);
    stop();
    setTuningValue(tuning, 'quality.force', 1);
    quality.frame({ frameMs: 16.7, simMs: 1, steps: 2 }, 0);
    expect(seen).toEqual([2]);
  });
});

describe('SAV-06: device preferences', () => {
  class FakeStorage {
    data = new Map<string, string>();
    getItem = (k: string) => this.data.get(k) ?? null;
    setItem = (k: string, v: string) => void this.data.set(k, v);
    removeItem = (k: string) => void this.data.delete(k);
  }

  it('one object per build path, separate from the save and the tuning edits', () => {
    expect(prefsStorageKey('/')).toBe('kindred-light:prefs');
    expect(prefsStorageKey('/kindred-light/main/')).toBe(
      'kindred-light:prefs@/kindred-light/main/',
    );
    const storage = new FakeStorage();
    const main = localDevicePrefs('/kindred-light/main/', storage as unknown as Storage);
    const branch = localDevicePrefs('/kindred-light/b/', storage as unknown as Storage);
    main.write('quality', { v: 1, tier: 2, at: 5 });
    expect(main.read('quality')).toEqual({ v: 1, tier: 2, at: 5 });
    expect(branch.read('quality')).toBeUndefined();
    main.write('quality', undefined);
    expect(storage.data.size).toBe(0);
  });

  it('missing, broken or blocked storage is ignored', () => {
    expect(localDevicePrefs('/', undefined).read('quality')).toBeUndefined();
    const storage = new FakeStorage();
    storage.data.set('kindred-light:prefs', '{not json');
    const prefs = localDevicePrefs('/', storage as unknown as Storage);
    expect(prefs.read('quality')).toBeUndefined();
    const blocked = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    };
    const none = localDevicePrefs('/', blocked as unknown as Storage);
    expect(() => none.write('quality', { v: 1, tier: 1, at: 0 })).not.toThrow();
    expect(none.read('quality')).toBeUndefined();
  });
});
