import { describe, expect, it } from 'vitest';
import { createTuning } from '../../src/config/tuning';
import { easeShownLight, lightDim, lightSize, poolFill, rushOf } from '../../src/render/light-look';
import { at } from '../support/arrays';

/**
 * The PH2 gate: how light shows on screen (src/render/light-look.ts), for the look rules that
 * had no unit test: LGT-09 (Shrink), LGT-06 (seen as it happens), LGT-12 (Glimmer while
 * healing), LGT-14 (the pool's Halo) and FLK-84 / LGT-07 (the rush past the safe speed).
 */

const tuning = createTuning();
const FRAME = 1 / 60;

/** Frames of the drawn light easing to `light` (0 to 100) from `from` (0 to 1). */
function frames(light: number[], from: number[], n: number) {
  const shown = Float32Array.from(from);
  const glim = new Float32Array(from.length);
  const glimmers: number[] = [];
  for (let k = 0; k < n; k++) {
    easeShownLight(shown, glim, light, light.length, FRAME, tuning.light.showEase, 100);
    glimmers.push(at(glim, 0));
  }
  return { shown, glim, glimmers };
}

describe('PH2.1 LGT-09: light shows as size and brightness (UI-011 Shrink, DEC-0083)', () => {
  const { shrinkTo, dimTo } = tuning.light;

  it('a full spark is drawn full size and full brightness', () => {
    expect(lightSize(1, shrinkTo)).toBe(1);
    expect(lightDim(1, dimTo)).toBe(1);
  });

  it('a spark with none is drawn at light.shrinkTo of its size and light.dimTo of its brightness', () => {
    expect(lightSize(0, shrinkTo)).toBeCloseTo(shrinkTo, 6);
    expect(lightDim(0, dimTo)).toBeCloseTo(dimTo, 6);
  });

  it('less light is always smaller and dimmer, never past the ends', () => {
    let size = Infinity;
    let dim = Infinity;
    for (let lit = 1; lit >= 0; lit -= 0.05) {
      expect(lightSize(lit, shrinkTo)).toBeLessThan(size);
      expect(lightDim(lit, dimTo)).toBeLessThan(dim);
      size = lightSize(lit, shrinkTo);
      dim = lightDim(lit, dimTo);
    }
    expect(lightSize(-1, shrinkTo)).toBeCloseTo(shrinkTo, 6);
    expect(lightSize(2, shrinkTo)).toBe(1);
  });
});

describe('PH2.1 LGT-06: a loss is seen as it happens', () => {
  it('the drawn light falls towards the sim light at once, and is there within a second', () => {
    const one = frames([40], [1], 1);
    expect(at(one.shown, 0)).toBeLessThan(1);
    expect(at(one.shown, 0)).toBeGreaterThan(0.4);
    const second = frames([40], [1], 60);
    expect(at(second.shown, 0)).toBeCloseTo(0.4, 2);
  });
});

describe('PH2.4 LGT-12: a healing spark glimmers (UI-013 Glimmer, DEC-0094)', () => {
  it('glimmers while its light rises, and stops once it is healed', () => {
    // Healing: the sim's light is above what is drawn.
    const rising = frames([100], [0.3], 30);
    expect(rising.glimmers[29]).toBeGreaterThan(0.5);
    // Healed: drawn and sim light agree, so the glimmer eases out.
    const healed = frames([100], [1], 1);
    expect(at(healed.glim, 0)).toBe(0);
    const shown = Float32Array.of(0.3);
    const glim = new Float32Array(1);
    for (let k = 0; k < 600; k++) {
      easeShownLight(shown, glim, [100], 1, FRAME, tuning.light.showEase, 100);
    }
    expect(at(glim, 0)).toBeLessThan(0.01);
  });

  it('a spark losing light, or holding steady, never glimmers', () => {
    expect(Math.max(...frames([20], [1], 120).glimmers)).toBe(0);
    expect(Math.max(...frames([60], [0.6], 120).glimmers)).toBe(0);
  });

  it('each spark glimmers on its own: only the one healing', () => {
    const { glim } = frames([100, 50], [0.3, 0.5], 30);
    expect(at(glim, 0)).toBeGreaterThan(0.5);
    expect(at(glim, 1)).toBe(0);
  });
});

describe('PH2.5 LGT-14: the pool shows as Halo, fuller as it fills (UI-014, DEC-0097)', () => {
  const full = tuning.motes.fullLook;

  it('is empty with nothing in the pool and full from motes.fullLook on', () => {
    expect(poolFill(0, full)).toBe(0);
    expect(poolFill(full, full)).toBe(1);
    expect(poolFill(full * 5, full)).toBe(1);
  });

  it('grows with the pool, quickest at first, so a little light already shows', () => {
    let was = 0;
    for (let pool = full / 10; pool <= full; pool += full / 10) {
      expect(poolFill(pool, full)).toBeGreaterThan(was);
      was = poolFill(pool, full);
    }
    expect(poolFill(full / 10, full)).toBeGreaterThan(0.25);
  });
});

describe('PH1.10 FLK-84 LGT-07: rushing shows past the safe speed (UI-003)', () => {
  const safe = 200;
  const top = 420;

  it('none at or below the safe speed, all of it at top speed', () => {
    expect(rushOf(0, safe, top)).toBe(0);
    expect(rushOf(safe, safe, top)).toBe(0);
    expect(rushOf(top, safe, top)).toBe(1);
    expect(rushOf(top * 2, safe, top)).toBe(1);
  });

  it('more the faster you go past the safe speed', () => {
    expect(rushOf(250, safe, top)).toBeGreaterThan(0);
    expect(rushOf(350, safe, top)).toBeGreaterThan(rushOf(250, safe, top));
  });
});
