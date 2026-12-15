import { describe, expect, it } from 'vitest';
import { createTuning } from '../../src/config/tuning';
import { holdProgress, holdStage } from '../../src/input/hold';
import { splitPlace } from '../../src/app/split-place';
import { createGroupList, type GroupList } from '../../src/sim';

describe('PH1.12 DEC-0072: a press in Send', () => {
  const { send } = createTuning();

  it('is a tap, then a hold that sends at 0.15 s, then opens the chooser at 1.2 s', () => {
    expect(send.holdSend).toBe(0.15);
    expect(send.holdChoose).toBe(1.2);
    expect(holdStage(0.1, send)).toBe('tap');
    expect(holdStage(0.15, send)).toBe('send');
    expect(holdStage(1.19, send)).toBe('send');
    expect(holdStage(1.2, send)).toBe('choose');
  });

  it("the toast's line fills from sending to choosing", () => {
    expect(holdProgress(0.15, send)).toBe(0);
    expect(holdProgress((0.15 + 1.2) / 2, send)).toBeCloseTo(0.5, 5);
    expect(holdProgress(3, send)).toBe(1);
  });

  it('a choose time under the send time never skips sending', () => {
    const odd = { ...send, holdSend: 0.5, holdChoose: 0.3 };
    expect(holdStage(0.4, odd)).toBe('tap');
    expect(holdStage(0.5, odd)).toBe('choose');
  });
});

/** A group list with groups at the given middles, each `r` wide, going nowhere. */
function listOf(groups: [number, number, number][]): GroupList {
  const list = createGroupList();
  groups.forEach(([x, y, r], k) => {
    list.id[k] = k;
    list.cx[k] = list.x[k] = list.toX[k] = x;
    list.cy[k] = list.y[k] = list.toY[k] = y;
    list.radius[k] = r;
    list.size[k] = 10;
  });
  list.count = groups.length;
  return list;
}

describe('PH1.12 DEC-0072: where a split goes', () => {
  const base = { group: 0, x: 0, y: 0, stayRadius: 40, newRadius: 30, gap: 50 };
  const out = { x: 0, y: 0 };

  it('goes towards the middle of the screen, the gap beyond both edges', () => {
    splitPlace({ ...base, groups: listOf([[0, 0, 40]]), onLeft: true, onScreen: () => true }, out);
    expect(out.x).toBeCloseTo(120, 5);
    expect(out.y).toBeCloseTo(0, 5);
    splitPlace({ ...base, groups: listOf([[0, 0, 40]]), onLeft: false, onScreen: () => true }, out);
    expect(out.x).toBeCloseTo(-120, 5);
  });

  it('never lands on another group, or where one is headed', () => {
    const list = listOf([
      [0, 0, 40],
      [120, 0, 40],
    ]);
    // A third group on its way to just above-right.
    list.id[2] = 2;
    list.cx[2] = list.x[2] = 900;
    list.cy[2] = list.y[2] = 900;
    list.toX[2] = 104;
    list.toY[2] = -60;
    list.radius[2] = 30;
    list.count = 3;
    splitPlace({ ...base, groups: list, onLeft: true, onScreen: () => true }, out);
    for (const [x, y, r] of [
      [120, 0, 40],
      [104, -60, 30],
    ] as const) {
      expect(Math.hypot(out.x - x, out.y - y)).toBeGreaterThan(r + base.newRadius);
    }
  });

  it('stays on screen if it can', () => {
    splitPlace(
      { ...base, groups: listOf([[0, 0, 40]]), onLeft: true, onScreen: (x) => x < 0 },
      out,
    );
    expect(out.x).toBeLessThan(0);
  });
});
