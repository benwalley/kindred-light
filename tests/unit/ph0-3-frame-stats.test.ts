import { describe, expect, it } from 'vitest';
import type { FrameStats } from '../../src/app/loop';
import { FrameStatsWindow } from '../../src/debug/frame-stats';

function frame(overrides: Partial<FrameStats> = {}): FrameStats {
  return {
    frameMs: 1000 / 60,
    simMs: 0.5,
    renderMs: 1,
    steps: 2,
    droppedMs: 0,
    tick: 0,
    timeScale: 1,
    ...overrides,
  };
}

describe('STD-07: performance overlay numbers', () => {
  it('summarizes a half-second window with averages and peaks', () => {
    const stats = new FrameStatsWindow(500);
    let closed = false;
    for (let i = 0; i < 30; i++) {
      const slow = i === 10;
      closed = stats.add(
        frame({ simMs: slow ? 3 : 0.5, renderMs: 1, tick: (i + 1) * 2 }),
        slow ? 12 : 4,
      );
    }
    expect(closed).toBe(true);
    const s = stats.summary;
    expect(s.frames).toBe(30);
    expect(s.fps).toBeCloseTo(60, 6);
    expect(s.frameMs.avg).toBeCloseTo(1000 / 60, 6);
    expect(s.simMs.max).toBe(3);
    expect(s.simMs.avg).toBeCloseTo((29 * 0.5 + 3) / 30, 9);
    expect(s.drawCalls).toEqual({ avg: (29 * 4 + 12) / 30, max: 12 });
    expect(s.steps.avg).toBe(2);
    expect(s.tick).toBe(60);
  });

  it('waits for the window to fill before updating', () => {
    const stats = new FrameStatsWindow(500);
    for (let i = 0; i < 29; i++) expect(stats.add(frame(), 1)).toBe(false);
    expect(stats.summary.frames).toBe(0);
  });

  it('starts each window afresh and totals dropped time (TEC-11)', () => {
    const stats = new FrameStatsWindow(100);
    stats.add(frame({ frameMs: 100, simMs: 9, droppedMs: 20 }), 1);
    stats.add(frame({ frameMs: 50, simMs: 1, droppedMs: 5 }), 1);
    stats.add(frame({ frameMs: 50, simMs: 1, droppedMs: 5 }), 1);
    expect(stats.summary.simMs.max).toBe(1);
    expect(stats.summary.droppedMs).toBe(10);
  });
});
