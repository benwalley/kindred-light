import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import type { Tuning } from '../config/tuning';
import { HomePhase, ringAngle, START_PLANET_ID, type SimQueries } from '../sim';
import type { Home } from '../sim/state';
import { spread, type SmokeWaves } from './effects/smoke-wave';

/**
 * Home, your first planet, as mockup UI-019 rev 7 draws it (PH4.4, WLD-20, OUT-02, DEC-0119 to
 * DEC-0122). Before it is settled the planet is drawn as an empty ring 1 planet (rose: `look`) and
 * lights nothing. Sparks put on it fly down in a string of lights and join one tight ring just
 * above its surface: small sparks moving almost as one, each drifting ever so slightly at its own
 * pace (DEC-0121), easing to an even spacing as sparks come and go; no ring is drawn on its edge.
 * Once enough are on it a gold settling ring closes round it; then it flares, turns gold with a
 * warm breathing light (Glow) and its light spreads as the wave of energy (`waves`, DEC-0120).
 * Home buds new sparks on its surface that pop into the ring (Bud).
 *
 * Every other planet you hold or are settling (PH5.4, DEC-0152) is drawn the same way, turning
 * gold once settled; only home's light spreads as the wave (the others' light comes in PH5.5).
 *
 * `under` goes under the dark, just over the planets; `over` over it (the flare, buds' glow and
 * the glints as sparks join the ring). How it scales: only the planets you hold that are in view
 * are drawn, each with no more sparks than it holds.
 */
export interface HomeLayer {
  readonly under: Container;
  readonly over: Container;
  /**
   * The look the play scene draws planet `id` with: the start planet empty rose until home, and
   * any planet you hold gold once settled; else `look`.
   */
  look(look: number, id: number): number;
  /**
   * How far home's light reaches this frame, world px from its middle: nothing until it is
   * settled, then spreading on the wave's curve (for the dark).
   */
  light(alpha: number): number;
  /** Spark `spark` just joined home's ring (a `Landed` event): it glints. */
  landed(spark: number): void;
  /** Draws home this frame. `alpha` is how far between the last two steps the frame falls. */
  draw(
    sx: (x: number) => number,
    sy: (y: number) => number,
    zoom: number,
    alpha: number,
    seconds: number,
    reduced: boolean,
    w: number,
    h: number,
  ): void;
  destroy(): void;
}

/** The start planet's look (sim/rocks.ts) and ring 1's rose, an empty planet like those near home. */
const START_LOOK = 3;
const EMPTY_LOOK = 6;
/** Home shows gold this long after it is settled: the flare covers the change. */
const GOLD_AFTER = 0.35;
const FLARE_TIME = 1.6;
/** The glint as a spark joins the ring, s. */
const GLINT_TIME = 0.6;
/** The ring's sparks ease to an even spacing at this rate, 1/s. */
const SLOT_EASE = 1.5;

const GOLD = 0xffd27a;
const WARM = 0xffe6b8;
const WHITE = 0xfff6e6;
const FLARE = 0xfff0dc;
const SPARK_CORE = 0xfff2d6;
const TAU = Math.PI * 2;

/** How many of each pooled sprite this frame has used. */
interface Pen {
  used: number;
  buds: number;
  auras: number;
  flares: number;
}

/** A steady random number for `a`, `b` (the same every frame). */
function hash(a: number, b: number): number {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** `a` - `b` wrapped to -π to π. */
function turn(a: number, b: number): number {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

export function createHomeLayer(options: {
  readonly queries: SimQueries;
  readonly tuning: Tuning;
  readonly waves: SmokeWaves;
  /** A soft round glow, white, tinted per use. */
  readonly glow: Texture;
}): HomeLayer {
  const { queries, tuning, waves, glow } = options;
  const under = new Container({ label: 'home' });
  const glows = new Container({ label: 'home glows', blendMode: 'add' });
  const dots = new Graphics({ label: 'home sparks' });
  const ringG = new Graphics({ label: 'home settling ring' });
  const auraLayer = new Container({ label: 'home auras', blendMode: 'add' });
  under.addChild(auraLayer, glows, dots, ringG);
  const over = new Container({ label: 'home over' });
  const flareLayer = new Container({ label: 'home flares', blendMode: 'add' });
  const overGlows = new Container({ label: 'home buds', blendMode: 'add' });
  const glints = new Graphics({ label: 'home glints' });
  over.addChild(flareLayer, overGlows, glints);
  const sparkGlows: Sprite[] = [];
  const budGlows: Sprite[] = [];
  const auras: Sprite[] = [];
  const flares: Sprite[] = [];
  /** Where each ring spark is shown in the ring, rad less the ring's turn, eased to its slot. */
  const slots = new Map<number, number>();
  /** Where each spark landing or budding is now, rad less the ring's turn, to join from there. */
  const arriving = new Map<number, number>();
  /** When each spark that just joined the ring did, by the layer's clock, for its glint. */
  const glintAge = new Map<number, number>();
  let clock = 0;

  const pooled = (list: Sprite[], parent: Container, k: number): Sprite => {
    let s = list[k];
    if (!s) {
      s = new Sprite({ texture: glow, anchor: 0.5, blendMode: 'add' });
      list[k] = s;
      parent.addChild(s);
    }
    s.visible = true;
    return s;
  };
  const hideFrom = (list: Sprite[], k: number): void => {
    for (let i = k; i < list.length; i++) {
      const s = list[i];
      if (s) s.visible = false;
    }
  };
  /** Sim seconds now, between the last two steps. */
  const nowAt = (alpha: number): number => (queries.getTick() + alpha) / tuning.sim.hz;
  /** Seconds since `rec` (home if left out) was settled, or -1. */
  const since = (alpha: number, rec: Readonly<Home> = queries.getHome()): number => {
    if (rec.phase !== HomePhase.home || rec.settledAt < 0) return -1;
    return nowAt(alpha) - rec.settledAt / tuning.sim.hz;
  };
  const lightAt = (alpha: number): number => {
    const t = since(alpha);
    if (t < 0) return 0;
    const { field, sight, wave } = tuning;
    const k = t / Math.max(0.01, wave.time);
    return field.startPlanetRadius + Math.max(0, sight.homeLight) * spread(wave, k);
  };

  /** The sparks on a ring, landing or budding this frame, so the eased slots of others can go. */
  const ringed = new Set<number>();
  const coming = new Set<number>();

  /** Draws one planet you hold or are settling (home, `isHome`, with its light's wave). */
  const drawOne = (
    id: number,
    wx: number,
    wy: number,
    r0: number,
    rec: Readonly<Home>,
    isHome: boolean,
    sx: (x: number) => number,
    sy: (y: number) => number,
    zoom: number,
    alpha: number,
    seconds: number,
    reduced: boolean,
    pen: Pen,
  ): void => {
    const ht = tuning.home;
    const x = sx(wx);
    const y = sy(wy);
    const r = r0 * zoom;
    const z = Math.min(1.6, Math.max(0.35, zoom));
    const breathe = reduced ? 0 : Math.sin(clock * 1.3 + id * 0.7);
    const now = nowAt(alpha);
    const tick = queries.getTick() + alpha;
    const spin = now * ht.ringTurn;

    if (rec.phase === HomePhase.settling) {
      // The gold settling ring closing (DEC-0119).
      const ringR = r + Math.max(6, 10 * z);
      ringG.circle(x, y, ringR).stroke({ width: 1.2, color: GOLD, alpha: 0.2 });
      ringG
        .moveTo(x, y - ringR)
        .arc(x, y, ringR, -Math.PI / 2, -Math.PI / 2 + TAU * rec.progress)
        .stroke({ width: 2.6, color: GOLD, alpha: 0.95, cap: 'round' });
      const aura = pooled(auras, auraLayer, pen.auras++);
      aura.position.set(x, y);
      aura.tint = GOLD;
      aura.width = aura.height = r * (2.4 + 1.6 * rec.progress);
      aura.alpha = 0.25 * rec.progress;
    } else if (rec.phase === HomePhase.home) {
      const t = since(alpha, rec);
      // The flare as it becomes yours, over the change to gold.
      const f = t / FLARE_TIME;
      if (f < 1) {
        const flare = pooled(flares, flareLayer, pen.flares++);
        flare.position.set(x, y);
        flare.width = flare.height = r * (2.6 + 5 * f);
        flare.alpha = (reduced ? 0.5 : 1) * (f < 0.18 ? f / 0.18 : 1 - (f - 0.18) / 0.82);
        flare.tint = FLARE;
      }
      // Glow (UI-019): gold, a warm light round it, breathing.
      const aura = pooled(auras, auraLayer, pen.auras++);
      aura.position.set(x, y);
      aura.tint = GOLD;
      aura.width = aura.height = r * (4.4 + 0.25 * breathe);
      aura.alpha = Math.min(1, 0.5 + 0.06 * breathe) * Math.min(1, t / 0.5);
      // Home's light spreading, as the wave of energy (DEC-0120).
      const k = t / Math.max(0.01, tuning.wave.time);
      if (isHome && k > 0 && k < 1 && !reduced) {
        waves.draw(x, y, lightAt(alpha) * zoom, k, zoom, 7);
      }
    }

    // The ring of sparks on it: one tight ring, easing to an even spacing, almost as one.
    const n = rec.ring.length;
    const spacing = TAU / Math.max(1, n);
    const wobble = Math.min(0.06, spacing * 0.07);
    const ease = Math.min(1, seconds * SLOT_EASE);
    const ringR = r + ht.ringGap * zoom;
    const dot = Math.max(0.7, 1.0 * z);
    const glowSize = Math.max(4, 6.5 * z);
    for (let k = 0; k < n; k++) {
      const spark = rec.ring[k] ?? 0;
      ringed.add(spark);
      const target = ringAngle(ht, k, n, 0);
      let slot = slots.get(spark);
      const fresh = slot === undefined;
      if (slot === undefined) slot = arriving.get(spark) ?? target;
      slot += turn(target, slot) * ease;
      slots.set(spark, slot);
      if (fresh) arriving.delete(spark);
      const pace = 0.08 + hash(spark, 11) * 0.14;
      const a = spin + slot + (reduced ? 0 : wobble * Math.sin(now * pace + hash(spark, 12) * TAU));
      const px = x + Math.cos(a) * ringR;
      const py = y + Math.sin(a) * ringR;
      const g = pooled(sparkGlows, glows, pen.used++);
      g.position.set(px, py);
      g.width = g.height = glowSize;
      g.tint = GOLD;
      g.alpha = 0.65;
      dots.circle(px, py, dot).fill({ color: SPARK_CORE, alpha: 1 });
    }
    // Buds swelling on its surface (Bud).
    for (const b of rec.buds) {
      coming.add(b.spark);
      const u = Math.min(1, Math.max(0, (tick - b.from) / Math.max(1, b.to - b.from)));
      const ba = b.at * TAU;
      arriving.set(b.spark, ba - spin);
      const bx = x + Math.cos(ba) * (r + 0.5);
      const by = y + Math.sin(ba) * (r + 0.5);
      dots
        .circle(bx, by, Math.max(0.8, (0.5 + 2.2 * u) * z))
        .fill({ color: WHITE, alpha: 0.5 + 0.5 * u });
      const g = pooled(budGlows, overGlows, pen.buds++);
      g.position.set(bx, by);
      g.width = g.height = Math.max(5, (6 + 16 * u) * z);
      g.tint = GOLD;
      g.alpha = 0.3 + 0.5 * u + (reduced ? 0 : 0.15 * Math.sin(clock * 9) * u);
    }
    // Sparks flying down into the ring, a string of lights curving in.
    for (const l of rec.landing) {
      coming.add(l.spark);
      const u = Math.min(1, Math.max(0, (tick - l.from) / Math.max(1, l.to - l.from)));
      const e = u * u * (3 - 2 * u);
      const a = Math.atan2(l.y - wy, l.x - wx) + 0.6 * e;
      arriving.set(l.spark, a - spin);
      const rr = Math.hypot(l.x - wx, l.y - wy) * (1 - e) + (r0 + ht.ringGap) * e;
      const px = sx(wx + Math.cos(a) * rr);
      const py = sy(wy + Math.sin(a) * rr);
      const g = pooled(sparkGlows, glows, pen.used++);
      g.position.set(px, py);
      g.width = g.height = Math.max(6, 10 * z);
      g.tint = GOLD;
      g.alpha = 0.85;
      dots.circle(px, py, dot * 1.4).fill({ color: SPARK_CORE, alpha: 1 });
    }
    // A glint as each spark joins the ring.
    if (!reduced) {
      for (let k = Math.max(0, n - 12); k < n; k++) {
        const spark = rec.ring[k] ?? 0;
        const joined = glintAge.get(spark);
        if (joined === undefined) continue;
        const age = clock - joined;
        if (age >= GLINT_TIME) {
          glintAge.delete(spark);
          continue;
        }
        const slot = slots.get(spark) ?? 0;
        const a = spin + slot;
        const u = age / GLINT_TIME;
        glints
          .circle(
            x + Math.cos(a) * ringR,
            y + Math.sin(a) * ringR,
            (3 + 10 * (1 - (1 - u) ** 2)) * z,
          )
          .stroke({ width: 1.2, color: WARM, alpha: 0.8 * (1 - u) });
      }
    }
  };

  return {
    under,
    over,
    look(look, id) {
      if (look === START_LOOK) return since(0) >= GOLD_AFTER ? START_LOOK : EMPTY_LOOK;
      const hold = queries.getHolds().get(id);
      return hold && since(0, hold) >= GOLD_AFTER ? START_LOOK : look;
    },
    light: lightAt,
    landed(spark) {
      glintAge.set(spark, clock);
      // A long-forgotten glint never holds on: the map stays as small as the ring.
      if (glintAge.size > 64) glintAge.clear();
    },
    draw(sx, sy, zoom, alpha, seconds, reduced, w, h) {
      clock += seconds;
      dots.clear();
      ringG.clear();
      glints.clear();
      const pen: Pen = { used: 0, buds: 0, auras: 0, flares: 0 };
      const { field } = tuning;
      if (field.startPlanetRadius > 0) {
        drawOne(
          START_PLANET_ID,
          field.startPlanetX,
          field.startPlanetY,
          field.startPlanetRadius,
          queries.getHome(),
          true,
          sx,
          sy,
          zoom,
          alpha,
          seconds,
          reduced,
          pen,
        );
      }
      for (const hold of queries.getHolds().values()) {
        // Only those on screen (with their ring and a little more).
        const X = sx(hold.x);
        const Y = sy(hold.y);
        const reach = (hold.r + tuning.home.ringGap) * zoom + 40;
        if (X < -reach || Y < -reach || X > w + reach || Y > h + reach) continue;
        drawOne(
          hold.id,
          hold.x,
          hold.y,
          hold.r,
          hold,
          false,
          sx,
          sy,
          zoom,
          alpha,
          seconds,
          reduced,
          pen,
        );
      }
      for (const spark of slots.keys()) if (!ringed.has(spark)) slots.delete(spark);
      for (const spark of arriving.keys())
        if (!ringed.has(spark) && !coming.has(spark)) arriving.delete(spark);
      ringed.clear();
      coming.clear();
      hideFrom(sparkGlows, pen.used);
      hideFrom(budGlows, pen.buds);
      hideFrom(auras, pen.auras);
      hideFrom(flares, pen.flares);
    },
    destroy() {
      under.destroy({ children: true });
      over.destroy({ children: true });
    },
  };
}
