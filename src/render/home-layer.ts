import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import type { Tuning } from '../config/tuning';
import { HomePhase, ringAngle, type SimQueries } from '../sim';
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
 * `under` goes under the dark, just over the planets; `over` over it (the flare, buds' glow and
 * the glints as sparks join the ring). How it scales: one planet, its sparks no more than
 * `home.holds`.
 */
export interface HomeLayer {
  readonly under: Container;
  readonly over: Container;
  /** The look the play scene draws the start planet with: empty rose until home, then gold. */
  look(look: number): number;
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
  const aura = new Sprite({ texture: glow, anchor: 0.5, blendMode: 'add', alpha: 0 });
  under.addChild(aura, glows, dots, ringG);
  const over = new Container({ label: 'home over' });
  const flare = new Sprite({ texture: glow, anchor: 0.5, blendMode: 'add', alpha: 0 });
  const overGlows = new Container({ label: 'home buds', blendMode: 'add' });
  const glints = new Graphics({ label: 'home glints' });
  over.addChild(flare, overGlows, glints);
  const sparkGlows: Sprite[] = [];
  const budGlows: Sprite[] = [];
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
  /** Seconds since home was settled, or -1. */
  const since = (alpha: number): number => {
    const home = queries.getHome();
    if (home.phase !== HomePhase.home || home.settledAt < 0) return -1;
    return nowAt(alpha) - home.settledAt / tuning.sim.hz;
  };
  const lightAt = (alpha: number): number => {
    const t = since(alpha);
    if (t < 0) return 0;
    const { field, sight, wave } = tuning;
    const k = t / Math.max(0.01, wave.time);
    return field.startPlanetRadius + Math.max(0, sight.homeLight) * spread(wave, k);
  };

  return {
    under,
    over,
    look(look) {
      if (look !== START_LOOK) return look;
      const t = since(0);
      return t >= GOLD_AFTER ? START_LOOK : EMPTY_LOOK;
    },
    light: lightAt,
    landed(spark) {
      glintAge.set(spark, clock);
      // A long-forgotten glint never holds on: the map stays as small as the ring.
      if (glintAge.size > 64) glintAge.clear();
    },
    draw(sx, sy, zoom, alpha, seconds, reduced) {
      clock += seconds;
      const { field, home: ht } = tuning;
      const home = queries.getHome();
      dots.clear();
      ringG.clear();
      glints.clear();
      let used = 0;
      let buds = 0;
      const r0 = field.startPlanetRadius;
      if (!(r0 > 0)) {
        aura.alpha = 0;
        flare.visible = false;
        hideFrom(sparkGlows, 0);
        hideFrom(budGlows, 0);
        return;
      }
      const x = sx(field.startPlanetX);
      const y = sy(field.startPlanetY);
      const r = r0 * zoom;
      const z = Math.min(1.6, Math.max(0.35, zoom));
      const breathe = reduced ? 0 : Math.sin(clock * 1.3);
      const now = nowAt(alpha);
      const tick = queries.getTick() + alpha;
      const spin = now * ht.ringTurn;

      if (home.phase === HomePhase.settling) {
        // The gold settling ring closing (DEC-0119).
        const ringR = r + Math.max(6, 10 * z);
        ringG.circle(x, y, ringR).stroke({ width: 1.2, color: GOLD, alpha: 0.2 });
        ringG
          .moveTo(x, y - ringR)
          .arc(x, y, ringR, -Math.PI / 2, -Math.PI / 2 + TAU * home.progress)
          .stroke({ width: 2.6, color: GOLD, alpha: 0.95, cap: 'round' });
        aura.position.set(x, y);
        aura.tint = GOLD;
        aura.width = aura.height = r * (2.4 + 1.6 * home.progress);
        aura.alpha = 0.25 * home.progress;
        flare.visible = false;
      } else if (home.phase === HomePhase.home) {
        const t = since(alpha);
        // The flare as it becomes home, over the change to gold.
        const f = t / FLARE_TIME;
        flare.visible = f < 1;
        if (f < 1) {
          flare.position.set(x, y);
          flare.width = flare.height = r * (2.6 + 5 * f);
          flare.alpha = (reduced ? 0.5 : 1) * (f < 0.18 ? f / 0.18 : 1 - (f - 0.18) / 0.82);
          flare.tint = FLARE;
        }
        // Glow (UI-019): gold, a warm light round it, breathing.
        aura.position.set(x, y);
        aura.tint = GOLD;
        aura.width = aura.height = r * (4.4 + 0.25 * breathe);
        aura.alpha = Math.min(1, 0.5 + 0.06 * breathe) * Math.min(1, t / 0.5);
        // Its light spreading, as the wave of energy (DEC-0120).
        const k = t / Math.max(0.01, tuning.wave.time);
        if (k > 0 && k < 1 && !reduced) {
          waves.draw(x, y, lightAt(alpha) * zoom, k, zoom, 7);
        }
      } else {
        aura.alpha = 0;
        flare.visible = false;
      }

      // The ring of sparks on it: one tight ring, easing to an even spacing, almost as one.
      const n = home.ring.length;
      const spacing = TAU / Math.max(1, n);
      const wobble = Math.min(0.06, spacing * 0.07);
      const ease = Math.min(1, seconds * SLOT_EASE);
      const ringR = r + ht.ringGap * zoom;
      const dot = Math.max(0.7, 1.0 * z);
      const glowSize = Math.max(4, 6.5 * z);
      for (const spark of slots.keys()) if (!home.ring.includes(spark)) slots.delete(spark);
      for (let k = 0; k < n; k++) {
        const spark = home.ring[k] ?? 0;
        const target = ringAngle(ht, k, n, 0);
        let slot = slots.get(spark);
        const fresh = slot === undefined;
        if (slot === undefined) slot = arriving.get(spark) ?? target;
        slot += turn(target, slot) * ease;
        slots.set(spark, slot);
        if (fresh) arriving.delete(spark);
        const pace = 0.08 + hash(spark, 11) * 0.14;
        const a =
          spin + slot + (reduced ? 0 : wobble * Math.sin(now * pace + hash(spark, 12) * TAU));
        const px = x + Math.cos(a) * ringR;
        const py = y + Math.sin(a) * ringR;
        const g = pooled(sparkGlows, glows, used++);
        g.position.set(px, py);
        g.width = g.height = glowSize;
        g.tint = GOLD;
        g.alpha = 0.65;
        dots.circle(px, py, dot).fill({ color: SPARK_CORE, alpha: 1 });
      }
      // Buds swelling on its surface (Bud).
      for (const b of home.buds) {
        const u = Math.min(1, Math.max(0, (tick - b.from) / Math.max(1, b.to - b.from)));
        const ba = b.at * TAU;
        arriving.set(b.spark, ba - spin);
        const bx = x + Math.cos(ba) * (r + 0.5);
        const by = y + Math.sin(ba) * (r + 0.5);
        dots
          .circle(bx, by, Math.max(0.8, (0.5 + 2.2 * u) * z))
          .fill({ color: WHITE, alpha: 0.5 + 0.5 * u });
        const g = pooled(budGlows, overGlows, buds++);
        g.position.set(bx, by);
        g.width = g.height = Math.max(5, (6 + 16 * u) * z);
        g.tint = GOLD;
        g.alpha = 0.3 + 0.5 * u + (reduced ? 0 : 0.15 * Math.sin(clock * 9) * u);
      }
      // Sparks flying down into the ring, a string of lights curving in.
      const hx = field.startPlanetX;
      const hy = field.startPlanetY;
      for (const l of home.landing) {
        const u = Math.min(1, Math.max(0, (tick - l.from) / Math.max(1, l.to - l.from)));
        const e = u * u * (3 - 2 * u);
        const a = Math.atan2(l.y - hy, l.x - hx) + 0.6 * e;
        arriving.set(l.spark, a - spin);
        const rr = Math.hypot(l.x - hx, l.y - hy) * (1 - e) + (r0 + ht.ringGap) * e;
        const px = sx(hx + Math.cos(a) * rr);
        const py = sy(hy + Math.sin(a) * rr);
        const g = pooled(sparkGlows, glows, used++);
        g.position.set(px, py);
        g.width = g.height = Math.max(6, 10 * z);
        g.tint = GOLD;
        g.alpha = 0.85;
        dots.circle(px, py, dot * 1.4).fill({ color: SPARK_CORE, alpha: 1 });
      }
      // A glint as each spark joins the ring.
      if (!reduced) {
        for (let k = Math.max(0, n - 12); k < n; k++) {
          const spark = home.ring[k] ?? 0;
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
      for (const spark of arriving.keys()) {
        if (
          !home.landing.some((l) => l.spark === spark) &&
          !home.buds.some((b) => b.spark === spark)
        ) {
          if (!home.ring.includes(spark)) arriving.delete(spark);
        }
      }
      hideFrom(sparkGlows, used);
      hideFrom(budGlows, buds);
    },
    destroy() {
      under.destroy({ children: true });
      over.destroy({ children: true });
    },
  };
}
