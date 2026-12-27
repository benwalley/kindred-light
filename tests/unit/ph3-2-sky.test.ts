import { describe, expect, it } from 'vitest';
import { createTuning, tuningSpec } from '../../src/config/tuning';
import { NOISE_PERIOD, wrapPeriod } from '../../src/render/effects/fx-math';
import {
  areaTurn,
  areaTurnAround,
  bigNebulaAt,
  BIG_CELL,
  cacheArea,
  cacheHolds,
  cacheStrips,
  CACHE_ZOOM_RANGE,
  depthScale,
  gasStarts,
  GAS_OCTAVES,
  layerStart,
  MAX_NEBULAE,
  nebulaeIn,
  NEBULA_REACH,
  nextCacheCentre,
  SKY_SAMPLES,
  skySampleStarts,
  skyViewAt,
  smallNebulaAt,
  SMALL_CELL,
  STAR_FIELDS,
  visitFieldStars,
  type Nebula,
} from '../../src/render/effects/sky-place';
import { AURORA, PLAIN, STYLES, styleAt, VIOLET } from '../../src/render/styles';

/**
 * PH3.2 (UI-015 rev 7, DEC-0102): the space behind the flock, its pure parts. The shaders draw
 * with WebGL and are checked in the browser (tests/e2e/ph3-2-sky.spec.ts) and on the phone.
 */

const COVER = 0.08;
const PHONE = { width: 390, height: 844 };

/** Every nebula of both grids in the cells round a rectangle, the slow way. */
function allNear(x0: number, y0: number, x1: number, y1: number): Nebula[] {
  const out: Nebula[] = [];
  const pad = 6;
  for (const [cell, at] of [
    [BIG_CELL, bigNebulaAt],
    [SMALL_CELL, smallNebulaAt],
  ] as const) {
    for (let j = Math.floor((y0 - pad) / cell); j <= Math.floor((y1 + pad) / cell); j++) {
      for (let i = Math.floor((x0 - pad) / cell); i <= Math.floor((x1 + pad) / cell); i++) {
        const n = at(i, j, COVER);
        if (n) out.push(n);
      }
    }
  }
  return out;
}

describe('PH3.2 DEC-0102: the owner’s dials are the defaults (UI-015 rev 7)', () => {
  it('the sky is on, in Aurora, at the values the owner set', () => {
    const { fx } = createTuning();
    expect(fx.sky).toBe(1);
    expect(styleAt(fx.style)).toBe(AURORA);
    expect({
      brightness: fx.skyBright,
      nebulae: fx.skyNebulae,
      glow: fx.skyGlow,
      colour: fx.skyColour,
      dust: fx.skyDust,
      haze: fx.skyHaze,
      texture: fx.skyTexture,
      tint: fx.skyTint,
      stars: fx.starBright,
      fineStars: fx.fineStars,
      starClouds: fx.starClouds,
    }).toEqual({
      brightness: 1,
      nebulae: 1,
      glow: 1.05,
      colour: 1.05,
      dust: 1.5,
      haze: 1.15,
      texture: 0.65,
      tint: 1.25,
      stars: 0.2,
      fineStars: 0.75,
      starClouds: 0.9,
    });
  });

  it('the dials the owner left at an end of the mockup’s range can go further', () => {
    expect(tuningSpec.fx.starBright.min).toBeLessThan(0.2);
    expect(tuningSpec.fx.skyDust.max).toBeGreaterThan(1.5);
  });
});

describe('PH3.2 REN-07: the palettes', () => {
  it('Aurora, Violet and Plain, by fx.style; out-of-range picks the nearest', () => {
    expect(STYLES).toEqual([AURORA, VIOLET, PLAIN]);
    expect(styleAt(0)).toBe(AURORA);
    expect(styleAt(1.4)).toBe(VIOLET);
    expect(styleAt(7)).toBe(PLAIN);
    expect(styleAt(-3)).toBe(AURORA);
    expect(styleAt(Number.NaN)).toBe(AURORA);
  });
});

describe('PH3.2 VIS-04: the sky sits far back', () => {
  it('it moves and zooms less than the world, more so the further back', () => {
    expect(depthScale(2, 0)).toBe(2);
    expect(depthScale(2, 3)).toBeCloseTo(2 / 7, 12);
    expect(depthScale(2, 6)).toBeLessThan(depthScale(2, 3));
    // Zooming in four times zooms the sky less than twice.
    expect(depthScale(4.4, 3) / depthScale(1.1, 3)).toBeLessThan(2);
  });

  it('its place is the camera over fx.skyScale, never under 100 px a unit', () => {
    const view = skyViewAt(9000, -1800, 1, 900, 3, { x: 0, y: 0, ppu: 0 });
    expect(view).toEqual({ x: 10, y: -2, ppu: 900 / 4 });
    expect(skyViewAt(500, 0, 1, 10, 0, view).x).toBe(5);
  });
});

describe('PH3.2 VIS-04, DEC-0079: nebulae found by place', () => {
  it('a cell always holds the same nebula, or none', () => {
    for (let i = -20; i < 20; i++) {
      expect(bigNebulaAt(i, 7, COVER)).toEqual(bigNebulaAt(i, 7, COVER));
      expect(smallNebulaAt(i, -3, COVER)).toEqual(smallNebulaAt(i, -3, COVER));
    }
  });

  it('about the share of cells fx.skyCover asks for hold one, at home and a billion px out', () => {
    for (const base of [0, 1_100_000]) {
      let big = 0;
      for (let i = 0; i < 400; i++) if (bigNebulaAt(base + i, base + 3, COVER)) big++;
      expect(big / 400).toBeGreaterThan(0.5);
      expect(big / 400).toBeLessThan(0.78);
    }
  });

  it('no small nebula sits inside a great one', () => {
    for (let j = -30; j < 30; j++) {
      for (let i = -30; i < 30; i++) {
        const s = smallNebulaAt(i, j, COVER);
        if (!s) continue;
        for (const b of allNear(s.x, s.y, s.x, s.y).filter((n) => !n.small)) {
          expect(Math.hypot(b.x - s.x, b.y - s.y)).toBeGreaterThanOrEqual(b.r * 1.3);
        }
      }
    }
  });

  it('a strip lists every nebula whose glow reaches it, so no seam shows between strips', () => {
    for (const [x0, y0] of [
      [0, 0],
      [-13.7, 41.2],
      [987_654.3, -123_456.7],
    ] as const) {
      const x1 = x0 + 4;
      const y1 = y0 + 1.2;
      const listed = nebulaeIn(x0, y0, x1, y1, COVER, []);
      const reaching = allNear(x0, y0, x1, y1).filter((n) => {
        const dx = Math.max(x0 - n.x, 0, n.x - x1);
        const dy = Math.max(y0 - n.y, 0, n.y - y1);
        return Math.hypot(dx, dy) < n.r * NEBULA_REACH;
      });
      expect(listed.length).toBe(reaching.length);
      expect(listed.length).toBeLessThanOrEqual(MAX_NEBULAE);
    }
  });

  it('a cache strip at the farthest zoom lists far fewer than the shader holds', () => {
    const ppu = 900 * depthScale(0.1, 3);
    const area = cacheArea(5, 5, ppu, PHONE.width, PHONE.height);
    const strips = cacheStrips(area.uh);
    const h = area.uh / strips;
    let most = 0;
    for (let k = 0; k < strips; k++) {
      const y0 = area.cy - area.uh / 2 + k * h;
      const list = nebulaeIn(area.cx - area.uw / 2, y0, area.cx + area.uw / 2, y0 + h, COVER, []);
      most = Math.max(most, list.length);
    }
    expect(most).toBeLessThan(MAX_NEBULAE / 2);
  });
});

describe('PH3.2 DEC-0079: the noise starts exactly anywhere', () => {
  const near = (a: number, b: number, period: number): number => {
    const d = wrapPeriod(a - b, period);
    return Math.min(d, period - d);
  };

  it('a 2D layer’s start a hundred million units out moves with the place as at home', () => {
    for (const c of [3.25, 1e8 + 0.125]) {
      const d = 0.37;
      expect(near(layerStart(c + d, 2.4), layerStart(c, 2.4) + d * 2.4, NOISE_PERIOD)).toBeLessThan(
        1e-6,
      );
      expect(layerStart(c, 2.4)).toBeGreaterThanOrEqual(0);
      expect(layerStart(c, 2.4)).toBeLessThan(NOISE_PERIOD);
    }
  });

  it('every octave of the gas starts where the turned octaves put it, far out too', () => {
    const at = (x: number, y: number): Float32Array =>
      gasStarts(x, y, new Float32Array(3 * GAS_OCTAVES));
    // The octaves are affine in the place, so a step's change is the same anywhere.
    const step = { x: 0.31, y: -0.17 };
    const home0 = at(0, 0);
    const home1 = at(step.x, step.y);
    for (const c of [1e6 + 0.5, 3e7 - 0.25]) {
      const far0 = at(c, c * 0.7);
      const far1 = at(c + step.x, c * 0.7 + step.y);
      for (let k = 0; k < 3 * 4; k++) {
        const homeChange = (home1[k] ?? 0) - (home0[k] ?? 0);
        const farChange = (far1[k] ?? 0) - (far0[k] ?? 0);
        // Float32 keeps the starts to about 3e-5 of a cell in [0, 289).
        expect(near(farChange, homeChange, NOISE_PERIOD)).toBeLessThan(2e-4);
      }
    }
    for (const v of at(1e9, -1e9)) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(NOISE_PERIOD);
    }
  });

  it('each texture sample starts inside its tile and moves with the camera, far out too', () => {
    const tile = 1.4;
    const at = (x: number, y: number): Float32Array =>
      skySampleStarts(x, y, tile, new Float32Array(4 * SKY_SAMPLES.length));
    for (const c of [2.5, 5e7 + 0.375]) {
      const a = at(c, -c);
      const b = at(c + 0.2, -c + 0.1);
      SKY_SAMPLES.forEach((_, k) => {
        const u = a[k * 4] ?? 0;
        const v = a[k * 4 + 1] ?? 0;
        const cs = a[k * 4 + 2] ?? 0;
        const sn = a[k * 4 + 3] ?? 0;
        expect(u >= 0 && u < 1 && v >= 0 && v < 1).toBe(true);
        // sky.frag reads at start + turned(rel): moving the camera by rel moves the start so.
        expect(near(b[k * 4] ?? 0, u + cs * 0.2 - sn * 0.1, 1)).toBeLessThan(1e-6);
        expect(near(b[k * 4 + 1] ?? 0, v + sn * 0.2 + cs * 0.1, 1)).toBeLessThan(1e-6);
      });
    }
  });

  it('the colour’s drift by area is gentle and its slope matches it', () => {
    const out = new Float32Array(3);
    for (const [x, y] of [
      [0, 0],
      [40, -12],
      [3e6, 2e6],
    ] as const) {
      expect(Math.abs(areaTurn(x, y, 0.12))).toBeLessThanOrEqual(3.5 * 0.12);
      areaTurnAround(x, y, 0.12, out);
      expect(out[0]).toBeCloseTo(areaTurn(x, y, 0.12), 6);
      const dx = 0.01;
      const slope = (areaTurn(x + dx, y, 0.12) - areaTurn(x - dx, y, 0.12)) / (2 * dx);
      expect(out[1]).toBeCloseTo(slope, 3);
    }
    expect(areaTurn(5, 5, 0)).toBe(0);
  });
});

describe('PH3.2 DEC-0079: the nebula cache', () => {
  const { width, height } = PHONE;

  it('a cache reaches a quarter of the longer side past each edge', () => {
    const a = cacheArea(10, 20, 200, width, height);
    expect(a.uw).toBeCloseTo((390 + 2 * 211) / 200, 12);
    expect(a.uh).toBeCloseTo((844 + 2 * 211) / 200, 12);
    expect(cacheHolds(a, 10, 20, 200, width, height, 0)).toBe(true);
    expect(cacheHolds(a, 10 + 211 / 200 + 0.01, 20, 200, width, height, 0)).toBe(false);
  });

  it('none is started while the view stays well inside and the zoom near', () => {
    const a = cacheArea(10, 20, 200, width, height);
    expect(nextCacheCentre(a, 10, 20, 200, 0, 0, width, height)).toBeUndefined();
    expect(nextCacheCentre(a, 10.2, 20, 200 * 1.1, 0, 0, width, height)).toBeUndefined();
  });

  it('one is started once the zoom changes by about a fifth', () => {
    const a = cacheArea(10, 20, 200, width, height);
    const [low, high] = CACHE_ZOOM_RANGE;
    expect(nextCacheCentre(a, 10, 20, 200 * (low - 0.01), 0, 0, width, height)).toBeDefined();
    expect(nextCacheCentre(a, 10, 20, 200 * (high + 0.01), 0, 0, width, height)).toBeDefined();
  });

  it('one is started ahead of motion that will soon reach the edge, centred ahead of it', () => {
    const a = cacheArea(10, 20, 200, width, height);
    const next = nextCacheCentre(a, 10.6, 20, 200, 2, 0, width, height);
    expect(next).toBeDefined();
    expect(next?.x ?? 0).toBeGreaterThan(10.6);
    // Never further ahead than most of the margin.
    expect((next?.x ?? 0) - 10.6).toBeLessThanOrEqual((0.6 * 211) / 200 + 1e-9);
  });

  it('a cache is drawn in 12 to 48 strips, none over about 1.2 units tall unless capped', () => {
    expect(cacheStrips(3)).toBe(12);
    expect(cacheStrips(30)).toBe(25);
    expect(cacheStrips(1000)).toBe(48);
    expect(30 / cacheStrips(30)).toBeLessThanOrEqual(1.2);
  });
});

describe('PH3.2 VIS-04, DEC-0079: depth stars', () => {
  const visit = (
    camX: number,
    camY: number,
    zoom: number,
    count = 0.7,
  ): { x: number; y: number; b: number }[] => {
    const out: { x: number; y: number; b: number }[] = [];
    for (const field of STAR_FIELDS) {
      visitFieldStars(field, camX, camY, zoom, PHONE.width, PHONE.height, 1, count, (x, y, b) =>
        out.push({ x, y, b }),
      );
    }
    return out;
  };

  it('a screen holds about the same few dozen stars at every zoom and anywhere', () => {
    const counts: number[] = [];
    for (const zoom of [0.1, 0.22, 1, 2.2, 4.4, 8]) {
      for (const at of [0, 1e9]) counts.push(visit(at + 17, at - 5, zoom).length);
    }
    // UI-015 rev 7 has few depth stars (the fine stars are in sky.frag): about 35 to 75.
    expect(Math.min(...counts)).toBeGreaterThan(25);
    expect(Math.max(...counts)).toBeLessThan(150);
    expect(Math.max(...counts) / Math.min(...counts)).toBeLessThan(3);
  });

  it('a star stays where it is in the sky: the camera moving moves it on screen by its depth', () => {
    const zoom = 1.6;
    const before = visit(1e8, 2e8, zoom);
    const after = visit(1e8 + 10, 2e8, zoom);
    // The brightest star near the middle, found again after the move.
    const star = before
      .filter((s) => s.x > 100 && s.x < 290)
      .reduce((a, s) => (s.b > a.b ? s : a), { x: 0, y: 0, b: -1 });
    const again = after.find((s) => s.b === star.b);
    expect(again).toBeDefined();
    const dx = star.x - (again?.x ?? 0);
    // Every field is behind the world: it moves less than the 16 px the world moves.
    expect(dx).toBeGreaterThan(0);
    expect(dx).toBeLessThan(10 * zoom);
    expect(again?.y).toBeCloseTo(star.y, 6);
  });

  it('fx.starCount sets how many', () => {
    expect(visit(0, 0, 1, 2).length).toBeGreaterThan(visit(0, 0, 1, 0.5).length);
  });
});
