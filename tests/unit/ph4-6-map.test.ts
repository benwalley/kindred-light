import { describe, expect, it } from 'vitest';
import {
  playedWords,
  readMotion,
  ringWords,
  saveNote,
  savedWords,
  worldSections,
  type WorldFacts,
} from '../../src/app/journal';
import {
  fullnessWords,
  mapCardView,
  ringOfLook,
  type MapCardContext,
} from '../../src/app/map-cards';
import { CHOICE_PREF, createQuality } from '../../src/app/quality/quality';
import { createTuning } from '../../src/config/tuning';
import { setTuningValue } from '../../src/config/tuning-paths';
import { memoryDevicePrefs } from '../../src/platform/device-prefs';
import { averageDown, darknessLevel, WIN } from '../../src/render/effects/darkness';
import type { MapMark, MapMarkKind } from '../../src/render/map/map-marks';
import { createLonerMarks, gatherLoners, mapness, zoomRange } from '../../src/render/map/map-view';
import { createSim, createWorldState, createWorldTally, LONE, RING_LOOK0 } from '../../src/sim';
import { CHUNK, EDGE, ExploredMap } from '../../src/sim/sight/explored';

/** PH4.6: the map and the Journal shell (CTL-17, INF-01 to INF-07, UI-020 rev 2, DEC-0125). */

describe('PH4.6 the map: mapness and the zoom range (CTL-17)', () => {
  const tuning = createTuning();

  it('is 0 in play, 1 all map, and rises steadily between', () => {
    const { from, full } = tuning.map;
    expect(mapness(tuning.camera.zoomMin, tuning.map)).toBe(0);
    expect(mapness(from, tuning.map)).toBe(0);
    expect(mapness(full, tuning.map)).toBe(1);
    expect(mapness(tuning.map.zoomMin, tuning.map)).toBe(1);
    let last = 0;
    for (let z = from; z >= full; z *= 0.97) {
      const m = mapness(z, tuning.map);
      expect(m).toBeGreaterThanOrEqual(last);
      last = m;
    }
  });

  it('with the map off there is none, and the zoom stops at camera.zoomMin', () => {
    const off = createTuning();
    setTuningValue(off, 'map.on', 0);
    expect(mapness(0.01, off.map)).toBe(0);
    expect(zoomRange(off).zoomMin).toBe(off.camera.zoomMin);
    expect(zoomRange(tuning).zoomMin).toBe(tuning.map.zoomMin);
    expect(zoomRange(tuning).zoomMax).toBe(tuning.camera.zoomMax);
  });
});

describe('PH4.6 the map: sparks waiting share a mark (INF-07, FLK-14)', () => {
  it('gathers only waiting sparks, close ones together, each mark at their middle', () => {
    const group = new Uint8Array([0, LONE, LONE, LONE, 1, LONE]);
    const x = [0, 100, 110, 5000, 120, 5030];
    const y = [0, 0, 10, 0, 0, 0];
    const marks = gatherLoners(6, group, LONE, x, y, 200, createLonerMarks());
    expect(marks.count).toBe(2);
    expect(marks.n[0]).toBe(2);
    expect(marks.x[0]).toBeCloseTo(105);
    expect(marks.y[0]).toBeCloseTo(5);
    expect(marks.n[1]).toBe(2);
    expect(marks.x[1]).toBeCloseTo(5015);
  });

  it('never makes more marks than it holds: the rest join the nearest', () => {
    const n = 50;
    const group = new Uint8Array(n).fill(LONE);
    const x = Array.from({ length: n }, (_, i) => i * 1000);
    const y = new Array<number>(n).fill(0);
    const marks = gatherLoners(n, group, LONE, x, y, 10, createLonerMarks(4));
    expect(marks.count).toBe(4);
    expect(Array.from(marks.n).reduce((a, b) => a + b, 0)).toBe(n);
  });
});

describe('PH4.6 the map: the dark drawn coarser far out (WLD-14, DEC-0079)', () => {
  it('uses the fine window in play and a coarser level only as far out as it must', () => {
    const cell = 128;
    expect(darknessLevel(390, 844, 0.22, cell)).toBe(0);
    for (const zoom of [0.06, 0.02, 0.007]) {
      const level = darknessLevel(390, 844, zoom, cell);
      // The window covers the screen at that level...
      expect(WIN * cell * 2 ** level).toBeGreaterThanOrEqual(844 / zoom);
      // ...and a level finer would not.
      if (level > 0) expect((WIN - 16) * cell * 2 ** (level - 1)).toBeLessThan(844 / zoom);
    }
  });

  it('averages a chunk down two by two', () => {
    const cells = new Uint8Array(16);
    cells.set([0, 255, 0, 0, 255, 255, 0, 0, 0, 0, 100, 100, 0, 0, 100, 100]);
    expect(Array.from(averageDown(cells, 4, 1))).toEqual([191, 0, 0, 100]);
    expect(Array.from(averageDown(cells, 4, 2))).toEqual([73]);
  });
});

describe('PH4.6 where you have been: chunk stamps and the farthest place (WLD-15)', () => {
  it('stamps a chunk when one of its cells grows, and only that chunk', () => {
    const map = new ExploredMap(128);
    expect(map.stamp(0, 0)).toBe(0);
    map.mark(1000, 1000, 300, 100);
    const a = map.stamp(0, 0);
    expect(a).toBeGreaterThan(0);
    // Far away, in another chunk.
    map.mark(CHUNK * 128 * 3 + 500, 500, 300, 100);
    expect(map.stamp(0, 0)).toBe(a);
    expect(map.stamp(3, 0)).toBeGreaterThan(a);
    // Again in the same place: nothing grows, the stamp stays.
    map.mark(1000, 1000, 300, 100);
    expect(map.stamp(0, 0)).toBe(a);
    map.clear();
    expect(map.stamp(0, 0)).toBe(0);
  });

  it('finds the farthest cell you have seen, as looking at every cell would', () => {
    const map = new ExploredMap(128);
    const spots = [
      [0, 0],
      [9000, -3000],
      [-20000, 4000],
      [300, 15000],
    ] as const;
    for (const [x, y] of spots) map.mark(x, y, 600, 200);
    let brute = 0;
    for (const [key, cells] of map.entries()) {
      const kx = Math.floor(key / 65536) - 32768;
      const ky = (key % 65536) - 32768;
      for (let j = 0; j < CHUNK; j++)
        for (let i = 0; i < CHUNK; i++) {
          if ((cells[j * CHUNK + i] ?? 0) < EDGE) continue;
          const dx = (kx * CHUNK + i + 0.5) * 128;
          const dy = (ky * CHUNK + j + 0.5) * 128;
          brute = Math.max(brute, Math.hypot(dx, dy));
        }
    }
    expect(map.farthest(0, 0)).toBeCloseTo(brute, 6);
    expect(new ExploredMap().farthest(0, 0)).toBe(0);
  });
});

describe('PH4.6 the Journal: totals from the sim', () => {
  it('counts motes gathered, beacons lit and beacons started but not lit', () => {
    const tuning = createTuning();
    const state = createWorldState(tuning);
    state.motesTaken.add(7);
    state.motesTaken.add(9);
    state.beaconsLit.add(3);
    state.beaconFill.set(3, 1);
    state.beaconFill.set(4, 0.5);
    state.beaconFill.set(5, 0.2);
    const sim = createSim({ tuning, state, checks: true });
    const tally = sim.queries.getTally(createWorldTally());
    expect(tally).toEqual({ motes: 2, beaconsLit: 1, beaconsStarted: 2 });
    const ids = new Uint32Array(1);
    expect(sim.queries.getBeaconsStarted(ids)).toBe(2);
    expect([4, 5]).toContain(ids[0]);
    expect(sim.queries.getExploredStamp(1000, 1000)).toBe(0);
  });
});

describe('PH4.6 map cards say things in words (INF-02, INF-07)', () => {
  const ctx = (send: boolean, selected: number[] = []): MapCardContext => ({
    send,
    selected,
    homeSettled: true,
    led: 0,
    groupName: (id) => (id === 0 ? 'Vega' : 'Ember'),
    groupCss: () => '#ff9e7a',
    groupDoing: () => 'waiting',
    planetCss: () => '#5fb8c9',
  });
  const mark = (kind: MapMarkKind, id = 3, n = 1): MapMark => ({ kind, x: 10, y: 20, id, n });
  const kinds: MapMark[] = [
    mark('home', -1, 0),
    mark('lit'),
    mark('started', 4, 0.5),
    mark('waiting', -1, 1),
    mark('waiting', -1, 5),
    mark('group', 0, 20),
    mark('group', 2, 9),
    mark('planet', 8, RING_LOOK0 + 3),
  ];

  it('never shows a number in play', () => {
    for (const send of [false, true]) {
      for (const m of kinds) {
        const view = mapCardView(m, ctx(send, [0, 2]));
        expect(view.title + view.line).not.toMatch(/\d/);
        expect(view.actions.length).toBeGreaterThan(0);
      }
    }
  });

  it('offers Send here only in Send with groups selected, Select for a group, Back to you for the one you fly (DEC-0131)', () => {
    const ids = (m: MapMark, c: MapCardContext): string[] =>
      mapCardView(m, c).actions.map((a) => a.id);
    expect(ids(mark('started', 4, 0.5), ctx(false))).toEqual(['show']);
    expect(ids(mark('started', 4, 0.5), ctx(true, []))).toEqual(['show']);
    expect(ids(mark('started', 4, 0.5), ctx(true, [0]))).toEqual(['send', 'show']);
    expect(ids(mark('group', 2, 9), ctx(true, [2]))).toEqual(['select', 'show']);
    expect(mapCardView(mark('group', 2, 9), ctx(true, [2])).actions[0]?.label).toBe('Deselect');
    expect(ids(mark('group', 0, 20), ctx(false))).toEqual(['back']);
    expect(mapCardView(mark('group', 0, 20), ctx(false)).title).toBe('Vega');
    // In Send the group you flew last is a group like any other.
    expect(ids(mark('group', 0, 20), ctx(true, [0]))).toEqual(['select', 'show']);
    expect(mapCardView(mark('planet', 8, RING_LOOK0 + 3), ctx(false)).line).toContain(
      'second ring',
    );
  });

  it('knows the ring from a planet look, and a beacon fill in words', () => {
    expect(ringOfLook(RING_LOOK0)).toBe(0);
    expect(ringOfLook(RING_LOOK0 + 8)).toBe(2);
    expect(ringOfLook(0)).toBe(-1);
    expect(fullnessWords(0.1)).toBe('a little light in it');
    expect(fullnessWords(0.5)).toBe('half full');
    expect(fullnessWords(0.9)).toBe('nearly full');
  });
});

describe('PH4.6 the Journal: the World page and Settings (INF-02, INF-03)', () => {
  const facts: WorldFacts = {
    seconds: 2 * 3600 + 14 * 60 + 5,
    sparks: 46,
    groups: 2,
    farthest: 'Ring 3',
    homeSettled: true,
    homeOn: 14,
    homeHolds: 20,
    beaconsLit: 2,
    started: [11],
    startedAll: 3,
    motes: 312,
  };

  it('shows numbers and links every place to the map', () => {
    const [soFar, places] = worldSections(facts);
    expect(soFar?.rows.map((r) => [r.label, r.value])).toEqual([
      ['Played', '2 h 14 min'],
      ['Sparks', '46'],
      ['Groups', '2'],
      ['Farthest out', 'Ring 3'],
    ]);
    const labels = places?.rows.map((r) => r.label);
    expect(labels).toEqual([
      'Home · 14 on it, holds 20',
      'Beacons lit · 2',
      'A beacon started',
      '2 more beacons started',
      'Motes gathered',
    ]);
    expect(places?.rows[0]?.link?.id).toBe('home');
    expect(places?.rows[2]?.link?.id).toBe('beacon:11');
  });

  it('says calmly when part of the save started fresh (SAV-13)', () => {
    expect(saveNote('loaded', [])).toBe('');
    expect(saveNote('new', ['beacons'])).toBe('');
    expect(saveNote('loaded', ['beacons'])).toBe(
      "Part of the saved world couldn't be read, so the beacons are unlit again.",
    );
    expect(saveNote('loaded', ['explored', 'motes', 'home'])).toBe(
      "Part of the saved world couldn't be read, so where you have been is dark again, " +
        'the motes you gathered are back and your first planet is empty again.',
    );
    expect(saveNote('recovered', [])).toMatch(/kept safe, and this is a new world/);
  });

  it('says time and rings in words', () => {
    expect(playedWords(20)).toBe('under a minute');
    expect(playedWords(14 * 60)).toBe('14 min');
    expect(savedWords(0, 1000)).toBe('not yet');
    expect(savedWords(1000, 5000)).toBe('just now');
    expect(savedWords(1000, 61_000)).toBe('a moment ago');
    expect(savedWords(1000, 301_000)).toBe('5 min ago');
    expect(ringWords(1000, 1300)).toBe('Hearthfield');
    expect(ringWords(5 * 1300, 1300)).toBe('Ring 2');
    expect(ringWords(1e9, 1300)).toMatch(/^Ring \d+$/);
  });

  it('keeps the Motion choice on the device', () => {
    expect(readMotion(undefined)).toBe('phone');
    expect(readMotion(memoryDevicePrefs({ motion: 'less' }))).toBe('less');
    expect(readMotion(memoryDevicePrefs({ motion: 'odd' }))).toBe('phone');
  });

  it('holds the Graphics tier the player chose, under the debug panel, and remembers it', () => {
    const tuning = createTuning();
    setTuningValue(tuning, 'quality.force', -1);
    const prefs = memoryDevicePrefs();
    const sample = { frameMs: 16.7, simMs: 1, steps: 2 };
    const quality = createQuality({ tuning, prefs, webgl: true });
    expect(quality.choice).toBe(-1);
    quality.choose(1);
    expect(quality.frame(sample, 0)).toBe(1);
    expect(quality.auto).toBe(false);
    expect(prefs.read(CHOICE_PREF)).toBe(1);
    // The debug panel's force wins while it is set.
    setTuningValue(tuning, 'quality.force', 0);
    expect(quality.frame(sample, 0)).toBe(0);
    setTuningValue(tuning, 'quality.force', -1);
    expect(quality.frame(sample, 0)).toBe(1);
    // A new session starts on the choice.
    expect(createQuality({ tuning, prefs, webgl: true }).tier).toBe(1);
    quality.choose(-1);
    expect(quality.frame(sample, 0)).toBe(3);
    expect(prefs.read(CHOICE_PREF)).toBeUndefined();
  });
});
