import { describe, expect, it } from 'vitest';
import {
  NebulaPlan,
  SparePool,
  type CachePainter,
  type CacheSurface,
  type PlannedCache,
  type PlanSettings,
} from '../../src/render/effects/nebula-plan';

/**
 * PH3.3 (DEC-0079, DEC-0104): no frame draws more than `fx.skyStrips` strips of the nebula cache,
 * other than the few frames that must draw one whole (the first frame, a look edit, a jump), and
 * a quality tier change never draws one whole. PH3.2's browser test sees that caches were drawn
 * in strips; this one counts every frame's strips, over long flights with the camera, the zoom,
 * the tier and the sky changing.
 */
interface FakeTex extends CacheSurface {
  readonly id: number;
}

class FakePainter implements CachePainter<FakeTex> {
  taken = 0;
  given = 0;
  private next = 0;
  /** Rows painted per cache, to see each is painted once. */
  readonly rows = new Map<number, Set<number>>();
  readonly live = new Set<number>();

  take(width: number, height: number): FakeTex {
    this.taken++;
    const tex = { id: this.next++, width, height };
    this.live.add(tex.id);
    this.rows.set(tex.id, new Set());
    return tex;
  }
  giveBack(tex: FakeTex): void {
    this.given++;
    expect(this.live.has(tex.id), 'a texture given back twice').toBe(true);
    this.live.delete(tex.id);
  }
  begin(): void {}
  paint(job: PlannedCache<FakeTex>, y0: number, y1: number): void {
    const rows = this.rows.get(job.tex.id);
    if (!rows) throw new Error('painting a texture not taken');
    for (let y = y0; y < y1; y++) {
      expect(rows.has(y), `row ${y} painted twice`).toBe(false);
      rows.add(y);
    }
  }
}

/** A seeded random number, 0 to 1. */
function rng(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let r = Math.imul(s ^ (s >>> 15), 1 | s);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

interface Flight {
  readonly frames: number;
  readonly perFrame: number;
  /** Chances a frame: a tier change (grade), a look edit, a jump, the sky going off or on. */
  readonly gradeEvery: number;
  readonly lookEvery: number;
  readonly jumpEvery: number;
  readonly skyEvery: number;
  readonly seed: number;
}

function fly(f: Flight) {
  const random = rng(f.seed);
  const painter = new FakePainter();
  const plan = new NebulaPlan<FakeTex>();
  const s: PlanSettings = {
    look: 0,
    grade: 0,
    density: 1,
    perFrame: f.perFrame,
    instant: true,
    drawing: true,
  };
  let x = 0;
  let y = 0;
  /**
   * Heading, -1 to 1 each way: up to a quarter of the screen a second. The sky is far back: at top
   * speed (420 px/s) it moves about a sixth of the screen a second (sky-place.ts, depthScale).
   */
  let wx = 0;
  let wy = 0;
  let ppu = 200;
  let width = 390;
  let height = 844;
  let sky = true;
  let off = 0;
  /**
   * A look edit, a jump or a turn not yet drawn for, with a cache shown: the next whole draw is
   * expected. With nothing shown, nothing is owed: the next cache comes in strips.
   */
  let owed = true;
  const report = { unexplained: 0, gradeAtOnce: 0, most: 0, longestOwed: 0 };
  let owedRun = 0;
  for (let frame = 0; frame < f.frames; frame++) {
    const seconds = 1 / 60;
    let grade = false;
    wx = Math.max(-1, Math.min(1, wx + (random() - 0.5) * 0.1));
    wy = Math.max(-1, Math.min(1, wy + (random() - 0.5) * 0.1));
    x += wx * 0.25 * (width / ppu) * seconds;
    y += wy * 0.25 * (height / ppu) * seconds;
    // Pinch in and out, within the zoom's range.
    ppu = Math.max(40, Math.min(400, ppu * (1 + (random() - 0.5) * 0.01)));
    const showing = plan.shown !== undefined || plan.incoming !== undefined;
    if (random() < 1 / 5000) {
      // The phone turned: the cache no longer covers the screen, as after a jump.
      [width, height] = [height, width];
      if (showing) owed = true;
    }
    if (random() < f.gradeEvery) {
      s.grade++;
      s.density = 1 / (1 + Math.floor(random() * 4));
      grade = true;
    }
    if (random() < f.lookEvery) {
      s.look++;
      if (showing) owed = true;
    }
    if (random() < f.jumpEvery) {
      x += (random() - 0.5) * 1e4;
      y += (random() - 0.5) * 1e4;
      if (showing) owed = true;
    }
    if (random() < f.skyEvery) {
      sky = !sky;
      off = 0;
    }
    s.drawing = sky;
    // The sky fades out over a few frames, then sky.ts releases its caches.
    if (!sky && ++off === 36) plan.release(painter);
    const before = plan.atOnce;
    plan.update(painter, x, y, ppu, width, height, seconds, s);
    s.instant = false;
    if (plan.atOnce > before) {
      if (!owed) report.unexplained++;
      if (grade && !owed) report.gradeAtOnce++;
      owed = false;
    } else {
      expect(plan.stripsThisFrame, `frame ${frame}`).toBeLessThanOrEqual(f.perFrame);
    }
    // Nothing shown (released, or let go fading out): it comes back in strips, owing nothing.
    if (!plan.shown && !plan.incoming) owed = false;
    owedRun = owed ? owedRun + 1 : 0;
    report.longestOwed = Math.max(report.longestOwed, owedRun);
    if (!sky) expect(plan.stripsThisFrame).toBe(0);
    // At most what is shown, what fades in and what is being drawn.
    expect(painter.live.size).toBeLessThanOrEqual(3);
  }
  report.most = plan.most;
  plan.release(painter);
  return { report, plan, painter };
}

describe('PH3.3: the nebula cache is drawn a few strips a frame', () => {
  it.each([1, 2, 4])(
    'no frame draws more than fx.skyStrips (%i), over 20,000 frames',
    (perFrame) => {
      const { report, plan, painter } = fly({
        frames: 20_000,
        perFrame,
        gradeEvery: 1 / 400,
        lookEvery: 1 / 4000,
        jumpEvery: 1 / 5000,
        skyEvery: 1 / 3000,
        seed: 7 + perFrame,
      });
      expect(report.most).toBeLessThanOrEqual(perFrame);
      expect(report.most).toBeGreaterThanOrEqual(1);
      expect(plan.inStrips).toBeGreaterThan(10);
      // Drawn whole only on the first frame, after a look edit, a jump or a turn: a handful.
      expect(report.unexplained).toBe(0);
      // A whole draw is owed past its frame only while the sky fades out over a cache (it can't
      // draw then), never longer than the fade before the cache is let go.
      expect(report.longestOwed).toBeLessThanOrEqual(36);
      expect(plan.atOnce).toBeLessThan(25);
      // Every texture taken was given back.
      expect(painter.live.size).toBe(0);
      expect(painter.taken).toBe(painter.given);
    },
  );

  it('a quality tier change (a new grade) never draws the cache whole', () => {
    const { report, plan } = fly({
      frames: 20_000,
      perFrame: 2,
      gradeEvery: 1 / 120,
      lookEvery: 0,
      jumpEvery: 0,
      skyEvery: 0,
      seed: 99,
    });
    expect(report.gradeAtOnce).toBe(0);
    // Only the first frame and the phone turning.
    expect(report.unexplained).toBe(0);
    expect(plan.inStrips).toBeGreaterThan(50);
  });

  it('the sky coming back on draws its first cache in strips, then shows it', () => {
    const painter = new FakePainter();
    const plan = new NebulaPlan<FakeTex>();
    const s: PlanSettings = {
      look: 0,
      grade: 0,
      density: 0.5,
      perFrame: 2,
      instant: false,
      drawing: true,
    };
    let frames = 0;
    while (!plan.shown && frames < 100) {
      plan.update(painter, 0, 0, 200, 390, 844, 1 / 60, s);
      expect(plan.stripsThisFrame).toBeLessThanOrEqual(2);
      frames++;
    }
    expect(plan.shown).toBeDefined();
    expect(plan.atOnce).toBe(0);
    expect(frames).toBeGreaterThan(5);
    // Shown as drawn: nothing to fade from.
    expect(plan.incoming).toBeUndefined();
  });

  it('the first frame of the game draws it whole and shows it at once', () => {
    const painter = new FakePainter();
    const plan = new NebulaPlan<FakeTex>();
    plan.update(painter, 5e7, -3e7, 120, 390, 844, 0, {
      look: 0,
      grade: 0,
      density: 1,
      perFrame: 2,
      instant: true,
      drawing: true,
    });
    expect(plan.atOnce).toBe(1);
    expect(plan.shown).toBeDefined();
    expect(plan.most).toBe(0);
  });

  it('fading out starts nothing new, and lets the cache go once the view leaves it', () => {
    const painter = new FakePainter();
    const plan = new NebulaPlan<FakeTex>();
    const s: PlanSettings = {
      look: 0,
      grade: 0,
      density: 1,
      perFrame: 2,
      instant: true,
      drawing: true,
    };
    plan.update(painter, 0, 0, 200, 390, 844, 1 / 60, s);
    s.drawing = false;
    s.grade++;
    let held = 0;
    for (let k = 0; k < 120; k++) {
      plan.update(painter, k * 0.05, 0, 200, 390, 844, 1 / 60, s);
      expect(plan.stripsThisFrame).toBe(0);
      if (plan.shown) held++;
    }
    expect(plan.drawingStrips).toBe(false);
    expect(plan.atOnce).toBe(1);
    // Held while it covered the screen, then let go rather than smeared past its edge.
    expect(held).toBeGreaterThan(5);
    expect(plan.shown).toBeUndefined();
    expect(painter.live.size).toBe(0);
  });

  it('spare textures: only the size last taken is kept', () => {
    const freed: FakeTex[] = [];
    let made = 0;
    const pool = new SparePool<FakeTex>(
      2,
      (width, height) => ({ id: made++, width, height }),
      (tex) => freed.push(tex),
    );
    const a = pool.take(800, 1200);
    const b = pool.take(800, 1200);
    pool.giveBack(a);
    pool.giveBack(b);
    expect(pool.take(800, 1200)).toBe(b);
    pool.giveBack(b);
    // A tier halves the cache: the full-size spares go.
    const c = pool.take(400, 600);
    expect(freed).toEqual([a, b]);
    expect(pool.size).toBe(0);
    // The full-size cache still on screen, given back after the fade, is freed too.
    const shown = { id: made++, width: 800, height: 1200 };
    pool.giveBack(shown);
    expect(freed).toContain(shown);
    pool.giveBack(c);
    expect(pool.take(400, 600)).toBe(c);
    pool.giveBack(c);
    pool.giveBack({ id: made++, width: 400, height: 600 });
    // Full: one more is freed.
    pool.giveBack({ id: made++, width: 400, height: 600 });
    expect(pool.size).toBe(2);
    expect(freed).toHaveLength(4);
    pool.clear();
    expect(freed).toHaveLength(6);
  });
});
