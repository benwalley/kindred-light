import { describe, expect, it } from 'vitest';
import { debugSparkCount, isDebugEnabled } from '../../src/debug/flags';
import {
  computeDisplaySize,
  displaySizeChanged,
  MAX_DEVICE_PIXEL_RATIO,
} from '../../src/render/display-size';

describe('PH0.2: canvas size', () => {
  it('REN-02: caps the device pixel ratio at 2', () => {
    expect(MAX_DEVICE_PIXEL_RATIO).toBe(2);
    const size = computeDisplaySize(390, 844, 3);
    expect(size).toEqual({
      cssWidth: 390,
      cssHeight: 844,
      resolution: 2,
      pixelWidth: 780,
      pixelHeight: 1688,
    });
  });

  it('keeps ratios below the cap as they are', () => {
    expect(computeDisplaySize(400, 800, 1).resolution).toBe(1);
    expect(computeDisplaySize(400, 800, 1.5)).toMatchObject({
      resolution: 1.5,
      pixelWidth: 600,
      pixelHeight: 1200,
    });
    expect(computeDisplaySize(400, 800, 0.75).resolution).toBe(0.75);
  });

  it('treats a missing or invalid ratio as 1', () => {
    for (const ratio of [0, -2, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(computeDisplaySize(100, 100, ratio).resolution).toBe(1);
    }
  });

  it('floors to whole CSS pixels and never returns a zero size', () => {
    expect(computeDisplaySize(390.7, 844.2, 2)).toMatchObject({ cssWidth: 390, cssHeight: 844 });
    expect(computeDisplaySize(0, -5, 2)).toMatchObject({
      cssWidth: 1,
      cssHeight: 1,
      pixelWidth: 2,
      pixelHeight: 2,
    });
    expect(computeDisplaySize(Number.NaN, 10, 1)).toMatchObject({ cssWidth: 1, cssHeight: 10 });
  });

  it('rounds fractional ratios to whole device pixels', () => {
    const size = computeDisplaySize(391, 845, 1.75);
    expect(Number.isInteger(size.pixelWidth)).toBe(true);
    expect(Number.isInteger(size.pixelHeight)).toBe(true);
  });

  it('notices a change in size or ratio, and only then', () => {
    const a = computeDisplaySize(390, 844, 3);
    expect(displaySizeChanged(a, computeDisplaySize(390, 844, 2.5))).toBe(false);
    expect(displaySizeChanged(a, computeDisplaySize(844, 390, 3))).toBe(true);
    expect(displaySizeChanged(a, computeDisplaySize(390, 844, 1))).toBe(true);
  });
});

describe('PH0.2: debug switch', () => {
  it.each([
    ['?debug', true],
    ['?debug=1', true],
    ['?x=2&debug', true],
    ['', false],
    ['?debug=0', false],
    ['?debug=false', false],
  ])('%s → %s', (search, expected) => {
    expect(isDebugEnabled(search)).toBe(expected);
  });
});

describe('PH1.11: ?sparks= for the smoke tests', () => {
  it.each([
    ['?debug', undefined],
    ['?debug&sparks=100', 100],
    ['?debug&sparks=', undefined],
    ['?debug&sparks=0', undefined],
    ['?debug&sparks=2.5', undefined],
    ['?debug&sparks=lots', undefined],
  ])('%s → %s', (search, expected) => {
    expect(debugSparkCount(search)).toBe(expected);
  });
});
