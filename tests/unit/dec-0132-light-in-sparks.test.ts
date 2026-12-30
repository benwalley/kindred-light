import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createTuning } from '../../src/config/tuning';
import { setTuningValue } from '../../src/config/tuning-paths';
import { migrate, saveFromJson } from '../../src/save';
import { createSim, type Command } from '../../src/sim';
import { BoostedTuning } from '../../src/sim/crystals/boosts';
import { giveLight, spreadLight } from '../../src/sim/light/spread';
import { GONE, HELD, LIGHT_START, lightLimit, outOfPlay, type SimState } from '../../src/sim/state';
import { emptySpace } from '../support/space';

/**
 * DEC-0132: light lives in the sparks. A gathered mote's light spreads over every spark, the
 * emptiest first, up to the limit (LGT-13); a group feeds a beacon from its sparks, each keeping
 * `light.keep` of its limit (LGT-15); Light crystals raise the limit; the pool is gone.
 */

const spread = (lights: number[], amount: number, limit = 100, groups?: number[]) => {
  const light = Float32Array.from(lights);
  const group = Uint8Array.from(groups ?? lights.map(() => 0));
  const used = spreadLight(
    light,
    group,
    light.length,
    amount,
    limit,
    new Float32Array(light.length),
  );
  return { light: Array.from(light), used };
};

describe('DEC-0132 LGT-13: gathered light spreads over every spark, the emptiest first', () => {
  it('raises the lowest to the next lowest, and so on, like water', () => {
    const { light, used } = spread([10, 50, 90, 100], 60);
    expect(light).toEqual([60, 60, 90, 100]);
    expect(used).toBeCloseTo(60, 6);
  });

  it('never past the limit; what no spark can hold is not used (lost)', () => {
    const { light, used } = spread([90, 95, 100], 100);
    expect(light).toEqual([100, 100, 100]);
    expect(used).toBeCloseTo(15, 6);
    expect(spread([100, 100], 50).used).toBe(0);
  });

  it('leaves sparks out of play alone (gone, or held on a planet)', () => {
    const { light } = spread([0, 20, 20], 30, 100, [GONE, HELD, 0]);
    expect(light).toEqual([0, 20, 50]);
  });

  it('makes nothing: the sparks gain exactly the light used, from any spread of light', () => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 100;
    for (let round = 0; round < 50; round++) {
      const lights = Array.from({ length: 30 }, rnd);
      const amount = rnd() * 20;
      const before = lights.reduce((a, l) => a + l, 0);
      const room = lights.reduce((a, l) => a + Math.max(0, 100 - l), 0);
      const { light, used } = spread(lights, amount);
      const after = light.reduce((a, l) => a + l, 0);
      expect(after - before).toBeCloseTo(Math.min(amount, room), 2);
      expect(used).toBeCloseTo(Math.min(amount, room), 2);
      for (let i = 0; i < light.length; i++) {
        expect(light[i]).toBeGreaterThanOrEqual((lights[i] ?? 0) - 1e-4);
        expect(light[i]).toBeLessThanOrEqual(100 + 1e-4);
      }
    }
  });

  it('nothing to spread changes nothing', () => {
    expect(spread([10, 20], 0)).toEqual({ light: [10, 20], used: 0 });
  });
});

describe('DEC-0132 LGT-15: a group feeds a beacon from its own sparks, each keeping a share', () => {
  const give = (lights: number[], groups: number[], g: number, ask: number, keep: number) => {
    const light = Float32Array.from(lights);
    const taken = giveLight(light, Uint8Array.from(groups), light.length, g, ask, keep);
    return { light: Array.from(light), taken };
  };

  it('the fullest give most, each its share of what it holds above the keep', () => {
    const { light, taken } = give([100, 60, 100], [0, 0, 1], 0, 30, 20);
    // 80 and 40 above the keep: two thirds and one third of the 30.
    expect(taken).toBeCloseTo(30, 6);
    expect(light[0]).toBeCloseTo(80, 4);
    expect(light[1]).toBeCloseTo(50, 4);
    // Another group's spark gives nothing.
    expect(light[2]).toBe(100);
  });

  it('never below the keep, and a spark at or under it gives nothing', () => {
    const { light, taken } = give([100, 15], [0, 0], 0, 1000, 20);
    expect(taken).toBeCloseTo(80, 4);
    expect(light).toEqual([20, 15]);
    expect(give([20, 10], [0, 0], 0, 50, 20).taken).toBe(0);
  });
});

describe('DEC-0132: the limit, which Light crystals raise', () => {
  it('starts at light.limit (100), and a Light crystal raises it instead of softening hits', () => {
    const t = createTuning();
    expect(lightLimit(t)).toBe(LIGHT_START);
    const boosted = new BoostedTuning().get(t, {
      speed: 0,
      tough: 0,
      sight: 0,
      light: 0.05,
      holds: 0,
      buds: 0,
    });
    expect(lightLimit(boosted)).toBeCloseTo(105, 6);
    expect(boosted.impact.lossPerOverspeed).toBe(t.impact.lossPerOverspeed);
  });

  it('every spark starts full at the limit, and healing light stops at it', () => {
    const tuning = createTuning();
    emptySpace(tuning);
    setTuningValue(tuning, 'light.limit', 150);
    const sim = createSim({ tuning, checks: true, sparks: 20, seed: 3 });
    const state = sim.queries.getSparkArrays() as unknown as SimState;
    for (let i = 0; i < 20; i++) expect(state.light[i]).toBe(150);
    const heal: Command = {
      t: 'debugLight',
      tick: 0,
      x: 0,
      y: 0,
      radius: 1e7,
      amount: -100,
      falloff: 0,
    };
    sim.step([heal]);
    sim.step([{ ...heal, tick: sim.queries.getTick(), amount: 500 }]);
    for (let i = 0; i < 20; i++) expect(state.light[i]).toBe(150);
  });
});

describe('DEC-0132: older saves migrate (flock 2 to 3, schema 4)', () => {
  it('the pool spreads over the sparks, the emptiest first, up to 100, and goes', () => {
    const save = saveFromJson(readFileSync(resolve(__dirname, '../saves/v3.json'), 'utf8'));
    const flock = save.sections['flock'] as Record<string, unknown>;
    const light = flock['light'] as Float32Array;
    const count = flock['sparkCount'] as number;
    for (let i = 0; i < count; i++) light[i] = 50;
    light[0] = 10;
    flock['pool'] = 140;
    migrate(save);
    const after = save.sections['flock'] as Record<string, unknown>;
    expect('pool' in after).toBe(false);
    expect(save.meta.sections['flock']).toBe(3);
    const lit = after['light'] as Float32Array;
    // The emptiest first: 40 lifts spark 0 to 50, and the other 100 is shared by every spark.
    const group = after['group'] as Uint8Array;
    let inPlay = 0;
    for (let i = 0; i < count; i++) if (!outOfPlay(group[i] ?? 0)) inPlay++;
    const level = 50 + 100 / inPlay;
    expect(lit[0]).toBeCloseTo(Math.min(100, level), 3);
    let sum = 0;
    for (let i = 0; i < count; i++) sum += lit[i] ?? 0;
    expect(sum).toBeCloseTo(50 * (count - 1) + 10 + 140, 1);
  });
});
