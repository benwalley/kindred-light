import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createTuning, tuningSpec } from '../../src/config/tuning';
import {
  NOISE_PERIOD,
  noiseOffset,
  strideFor,
  targetSize,
  wrapPeriod,
} from '../../src/render/effects/fx-math';
import {
  clearTrail,
  trailIndexBuffer,
  trailIndices,
  trailSideBuffer,
  trailVertices,
  writeTrail,
} from '../../src/render/effects/trail-geometry';
import { PLAIN, STYLES, hexOf } from '../../src/render/styles';
import { at } from '../support/arrays';

/**
 * PH3.1 (DEC-0100): the render passes' pure parts. The passes themselves draw with WebGL and
 * are checked in the browser (tests/e2e/ph3-1-effects.spec.ts) and on the phone.
 */

describe('PH3.1 STD-17: every pass is off unless switched on (DEC-0100)', () => {
  it('the game looks as approved until a style is picked', () => {
    const { fx } = createTuning();
    expect([fx.nebula, fx.stars, fx.lightMap, fx.trails, fx.bloom]).toEqual([0, 0, 0, 0, 0]);
  });

  it('each switch is 0 or 1 on the tuning panel', () => {
    for (const key of ['nebula', 'stars', 'lightMap', 'trails', 'bloom'] as const) {
      const spec = tuningSpec.fx[key];
      expect([spec.min, spec.max, spec.step]).toEqual([0, 1, 1]);
    }
  });
});

describe('PH3.1 PERF-05, REN-04: the small textures', () => {
  it('a pass at ÷4 draws a quarter of the screen each way, rounded up', () => {
    expect(targetSize(390, 844, 4)).toEqual({ width: 98, height: 211 });
  });

  it('the light map and bloom start at quarter size or smaller (PERF-05)', () => {
    const { fx } = createTuning();
    for (const divisor of [fx.lightRes, fx.bloomRes, fx.nebulaRes]) {
      expect(divisor).toBeGreaterThanOrEqual(4);
    }
    // And the panel never offers bloom bigger than half size.
    expect(tuningSpec.fx.bloomRes.min).toBeGreaterThanOrEqual(2);
  });

  it('a divisor is whole, 1 to 16, and a texture never under 1 px', () => {
    expect(targetSize(390, 844, 2.6)).toEqual(targetSize(390, 844, 3));
    expect(targetSize(390, 844, 0)).toEqual({ width: 390, height: 844 });
    expect(targetSize(3, 3, 99)).toEqual({ width: 1, height: 1 });
  });
});

describe('PH3.1 VIS-04, DEC-0079: the nebula far from home', () => {
  it('offsets wrap into [0, 289), negatives too', () => {
    expect(wrapPeriod(290, NOISE_PERIOD)).toBeCloseTo(1, 9);
    expect(wrapPeriod(-1, NOISE_PERIOD)).toBeCloseTo(288, 9);
    expect(wrapPeriod(0, NOISE_PERIOD)).toBe(0);
  });

  it('a place a hundred million px out still gives a small, exact offset', () => {
    const far = 1e8 + 123.25;
    const offset = noiseOffset(far, 0.04, 520);
    expect(offset).toBeGreaterThanOrEqual(0);
    expect(offset).toBeLessThan(NOISE_PERIOD);
    // Moving one cell's worth there moves the offset by one cell, as it does at home.
    const step = 520 / 0.04;
    const moved = noiseOffset(far + step, 0.04, 520);
    expect(wrapPeriod(moved - offset, NOISE_PERIOD)).toBeCloseTo(1, 6);
  });
});

describe('PH3.1 DEC-0079: lights and trails have a fixed cap', () => {
  it('every spark has one while they fit, then every second, third... one does', () => {
    expect(strideFor(0, 400)).toBe(1);
    expect(strideFor(400, 400)).toBe(1);
    expect(strideFor(401, 400)).toBe(2);
    expect(strideFor(4000, 400)).toBe(10);
  });

  it('however many sparks are on screen, at most the cap are drawn', () => {
    for (const seen of [10, 999, 4000, 250_000]) {
      const stride = strideFor(seen, 400);
      expect(Math.ceil(seen / stride)).toBeLessThanOrEqual(400);
    }
  });
});

describe('PH3.1 VIS-07: trail ribbons', () => {
  const points = 4;

  it('index and side buffers: two triangles a segment, sides alternating', () => {
    expect(trailVertices(points)).toBe(8);
    expect(trailIndices(points)).toBe(18);
    const indices = trailIndexBuffer(2, points);
    expect(indices.length).toBe(36);
    // The second trail starts at its own vertices.
    expect(at(indices, 18)).toBe(8);
    expect(Math.max(...indices)).toBe(15);
    expect(Array.from(trailSideBuffer(1, points))).toEqual([-1, 1, -1, 1, -1, 1, -1, 1]);
  });

  it('a straight trail is widest at its head, narrows to nothing and fades with its shades', () => {
    const pos = new Float32Array(trailVertices(points) * 2);
    const shade = new Float32Array(trailVertices(points));
    writeTrail(pos, shade, 0, points, [0, -10, -20, -30], [0, 0, 0, 0], [1, 0.6, 0.3, 0.1], 4, 3);
    // Head: 3 px either side of the path, across it (the path runs along x).
    expect([at(pos, 0), at(pos, 1), at(pos, 2), at(pos, 3)].map((v) => Math.abs(v))).toEqual([
      0, 3, 0, 3,
    ]);
    // Tail: both sides on the path.
    expect(Math.abs(at(pos, 13))).toBeCloseTo(0, 6);
    expect(Math.abs(at(pos, 15))).toBeCloseTo(0, 6);
    expect(Array.from(shade)).toEqual([1, 1, 0.6, 0.6, 0.3, 0.3, 0.1, 0.1].map(Math.fround));
  });

  it('a short trail draws nothing past its points', () => {
    const pos = new Float32Array(trailVertices(points) * 2).fill(7);
    const shade = new Float32Array(trailVertices(points)).fill(7);
    writeTrail(pos, shade, 0, points, [5, 1], [5, 5], [1, 0.5], 2, 2);
    expect(Array.from(shade.slice(4))).toEqual([0, 0, 0, 0]);
    // Past the points used, both sides sit on the last point.
    expect([at(pos, 8), at(pos, 9), at(pos, 10), at(pos, 11)]).toEqual([1, 5, 1, 5]);
  });

  it('clearing a trail collapses only its own vertices', () => {
    const pos = new Float32Array(trailVertices(points) * 2 * 2).fill(7);
    const shade = new Float32Array(trailVertices(points) * 2).fill(7);
    clearTrail(pos, shade, 1, points);
    expect(Array.from(pos.slice(0, 16)).every((v) => v === 7)).toBe(true);
    expect(Array.from(pos.slice(16)).every((v) => v === 0)).toBe(true);
    expect(Array.from(shade.slice(8)).every((v) => v === 0)).toBe(true);
  });
});

describe('PH3.1 REN-06, REN-07: shaders and styles', () => {
  const dir = resolve(__dirname, '../../src/render/shaders');

  it('every shader is a GLSL file whose header comment names the VIS rule it implements', () => {
    const files = readdirSync(dir).filter((f) => /\.(vert|frag)$/.test(f));
    expect(files.length).toBeGreaterThanOrEqual(5);
    for (const file of files) {
      const head = readFileSync(resolve(dir, file), 'utf8').split('\n')[0] ?? '';
      expect(head, file).toMatch(/^\/\/ .*VIS-0\d/);
    }
  });

  it('styles are plain data with a name and colours 0 to 255', () => {
    expect(STYLES).toContain(PLAIN);
    for (const style of STYLES) {
      const colours = [
        style.space,
        ...style.nebula,
        style.stars,
        style.ambient,
        style.light,
        style.trail,
        style.bloom,
      ];
      for (const rgb of colours) {
        for (const c of rgb) expect(c >= 0 && c <= 255 && Number.isInteger(c)).toBe(true);
      }
    }
    expect(hexOf([255, 128, 1])).toBe(0xff8001);
  });

  it("the plain style's space is the scene's background, so the nebula's gaps match it", () => {
    expect(hexOf(PLAIN.space)).toBe(0x05060f);
  });
});
