import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import type { Tuning } from '../config/tuning';
import { createBeaconList, type SimQueries } from '../sim';
import { spread, type SmokeWaves } from './effects/smoke-wave';

/**
 * Beacons as mockup UI-017 rev 3 draws them (PH4.3, WLD-10 to WLD-13, DEC-0115, DEC-0116, DEC-0118), the
 * Ring look: a dark core in a ring of 12 segments that fill gold as light is poured in; lit, a
 * white core in a whole gold ring with a slow tick round it, and a warm glow.
 *
 * `under` goes under the darkness, so a beacon shows only where you have been (WLD-14); `over`
 * goes over it: the light you pour in, flying from you to the beacon. A newly lit beacon's light
 * spreads as the wave of energy (`waves`, DEC-0120, UI-019 rev 7), on the wave's curve. A filling
 * beacon shows a spark of light inside that grows brighter until it fills the middle as it lights
 * (WLD-12, DEC-0121). `draw` also says where each lit beacon's light reaches this frame (`light`),
 * growing from nothing after it was lit, for the darkness.
 *
 * How it scales (DEC-0079): only beacons whose light could reach the screen are looked at, a few
 * cells' worth at the farthest zoom.
 */
export interface BeaconsLayer {
  readonly under: Container;
  readonly over: Container;
  /** Beacon `id` was just lit (a `BeaconLit` event): it flares and its light grows out. */
  lit(id: number): void;
  /** Light just left a group's sparks for beacon `id` (a `BeaconFed` event, DEC-0132). */
  fed(id: number): void;
  /**
   * Draws the beacons near the camera, calling `light` with each lit beacon's light, world px.
   * `youX`, `youY` are the leader of the group you fly, world px, for the light flying from it
   * while it feeds (DEC-0131).
   */
  draw(
    view: BeaconView,
    sx: (x: number) => number,
    sy: (y: number) => number,
    youX: number,
    youY: number,
    light: (x: number, y: number, r: number) => void,
  ): void;
  destroy(): void;
}

export interface BeaconView {
  readonly camX: number;
  readonly camY: number;
  readonly zoom: number;
  readonly w: number;
  readonly h: number;
  readonly seconds: number;
  readonly reduced: boolean;
}

/** Beacon radius, world px; never drawn under this many screen px. */
const BEACON_R = 18;
const BEACON_MIN_PX = 7;
const RING_SEGMENTS = 12;
/** A lit beacon flares this long, s. */
const FLARE_TIME = 1.4;
/** While feeding, light flies from you this many times a second, plus one per this much a second. */
const FEED_MOTES = 16;
const FEED_MOTES_PER = 25;
/** Seconds a fed mote takes to reach the beacon. */
const FEED_LIFE = 0.6;
/** A beacon counts as fed for this long after the last `BeaconFed`, s. */
const FEED_HOLD = 0.15;

const DEAD = 0x8c88aa;
const DEAD_CORE = 0x17152b;
const GOLD = 0xffd27a;
const WARM = 0xffe6b8;
const LIT = 0xfff3dc;

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

function glowTexture(): Texture {
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const c = size / 2;
    const g = ctx.createRadialGradient(c, c, 0, c, c, c);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.18, 'rgba(255,255,255,0.5)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.12)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  return Texture.from(canvas);
}

export function createBeaconsLayer(options: {
  readonly queries: SimQueries;
  readonly tuning: Tuning;
  /** The waves of energy, shared with home's (DEC-0120). */
  readonly waves: SmokeWaves;
}): BeaconsLayer {
  const { queries, tuning, waves } = options;
  const under = new Container({ label: 'beacons' });
  const glows = new Container({ label: 'beacon glows', blendMode: 'add' });
  const shapes = new Graphics({ label: 'beacon shapes' });
  under.addChild(glows, shapes);
  const over = new Container({ label: 'beacon light' });
  const fronts = new Graphics({ label: 'beacon fronts', blendMode: 'add' });
  over.addChild(fronts);
  const texture = glowTexture();
  const sprites: Sprite[] = [];
  let used = 0;
  const list = createBeaconList();
  /** Seconds since each beacon lit this session was lit, until its moment is over. */
  const since = new Map<number, number>();
  /** The beacon being fed and how long ago it was last fed. */
  let feeding = -1;
  let fedAgo = Infinity;
  const at = { x: 0, y: 0 };
  /** Light flying from you to the beacon: where it set off, its age and bow. */
  const motes: { x0: number; y0: number; age: number; bow: number }[] = [];
  let moteClock = 0;
  let clock = 0;

  const glow = (x: number, y: number, radius: number, alpha: number, tint: number): void => {
    if (alpha <= 0.002) return;
    let s = sprites[used];
    if (!s) {
      s = new Sprite({ texture, anchor: 0.5, blendMode: 'add' });
      sprites.push(s);
      glows.addChild(s);
    }
    used++;
    s.visible = true;
    s.position.set(x, y);
    s.width = s.height = radius * 2;
    s.alpha = Math.min(1, alpha);
    s.tint = tint;
  };

  /** How far a lit beacon's light has grown, 0 to 1, and how far through its time it is. */
  const shapeOf = (id: number, view: BeaconView): { scale: number; k: number } => {
    const t = since.get(id);
    if (t === undefined || view.reduced) return { scale: 1, k: 1 };
    const k = clamp01(t / Math.max(0.01, tuning.wave.time));
    return { scale: spread(tuning.wave, k), k };
  };

  const drawRing = (
    x: number,
    y: number,
    rad: number,
    fill: number,
    lit: boolean,
    reduced: boolean,
  ): void => {
    const core = rad * 0.5;
    shapes.circle(x, y, core).fill({ color: lit ? LIT : DEAD_CORE, alpha: 1 });
    if (!lit && fill > 0) {
      // A spark of light inside (WLD-12, DEC-0121): it grows and brightens as the beacon fills,
      // until it fills the whole middle as it lights.
      const f = Math.min(1, fill);
      const tw = reduced ? 1 : 0.88 + 0.12 * Math.sin(clock * 5 + f * 3);
      const glowR = core * (0.25 + 0.75 * f);
      shapes.circle(x, y, glowR).fill({ color: GOLD, alpha: (0.1 + 0.35 * f) * tw });
      shapes.circle(x, y, glowR * 0.62).fill({ color: WARM, alpha: (0.18 + 0.5 * f) * tw });
      shapes
        .circle(x, y, Math.max(1.3, core * (0.1 + 0.45 * f)))
        .fill({ color: LIT, alpha: Math.min(1, 0.65 + 0.45 * f) });
    }
    if (!lit) shapes.circle(x, y, core).stroke({ width: 1.2, color: DEAD, alpha: 0.6 });
    const ringR = rad * 1.05;
    const width = Math.max(2, rad * 0.22);
    if (lit) {
      shapes.circle(x, y, ringR).stroke({ width, color: GOLD, alpha: 1 });
      const a = reduced ? -Math.PI / 2 : clock * 0.6;
      shapes
        .circle(x + Math.cos(a) * ringR, y + Math.sin(a) * ringR, width * 0.9)
        .fill({ color: LIT, alpha: 1 });
      return;
    }
    const gap = 0.16;
    const per = (Math.PI * 2) / RING_SEGMENTS;
    const filled = fill * RING_SEGMENTS;
    for (let i = 0; i < RING_SEGMENTS; i++) {
      const a0 = -Math.PI / 2 + i * per + gap / 2;
      const a1 = a0 + per - gap;
      const part = clamp01(filled - i);
      shapes
        .moveTo(x + Math.cos(a0) * ringR, y + Math.sin(a0) * ringR)
        .arc(x, y, ringR, a0, a1)
        .stroke({ width, color: DEAD, alpha: 0.4 });
      if (part > 0) {
        const pulse = part < 1 && !reduced ? 0.7 + 0.3 * Math.sin(clock * 6) : 1;
        shapes
          .moveTo(x + Math.cos(a0) * ringR, y + Math.sin(a0) * ringR)
          .arc(x, y, ringR, a0, a0 + (a1 - a0) * part)
          .stroke({ width, color: GOLD, alpha: 0.95 * pulse });
      }
    }
  };

  const drawMotes = (
    view: BeaconView,
    sx: (x: number) => number,
    sy: (y: number) => number,
    youX: number,
    youY: number,
  ): void => {
    const on = feeding >= 0 && fedAgo < FEED_HOLD && queries.getBeaconAt(feeding, at);
    if (on && !view.reduced) {
      moteClock += view.seconds;
      const every = 1 / (FEED_MOTES + tuning.beacons.rate / FEED_MOTES_PER);
      while (moteClock > every) {
        moteClock -= every;
        motes.push({ x0: youX, y0: youY, age: 0, bow: (Math.random() - 0.5) * 0.6 });
      }
    } else moteClock = 0;
    for (let i = motes.length - 1; i >= 0; i--) {
      const m = motes[i];
      if (!m) continue;
      m.age += view.seconds;
      if (m.age > FEED_LIFE || feeding < 0) {
        motes.splice(i, 1);
        continue;
      }
      const t = m.age / FEED_LIFE;
      const e = t * t;
      const bow = m.bow * Math.sin(Math.PI * t);
      const dx = at.x - m.x0;
      const dy = at.y - m.y0;
      const wx = m.x0 + dx * e - dy * bow;
      const wy = m.y0 + dy * e + dx * bow;
      const size = Math.max(1, 1.5 * Math.min(1.4, view.zoom));
      fronts
        .circle(sx(wx), sy(wy), size)
        .fill({ color: LIT, alpha: Math.min(1, t * 6) * (1 - t * 0.4) });
    }
  };

  return {
    under,
    over,
    lit(id) {
      since.set(id, 0);
    },
    fed(id) {
      feeding = id;
      fedAgo = 0;
    },
    draw(view, sx, sy, youX, youY, light) {
      const { zoom, w, h, seconds, reduced } = view;
      clock += seconds;
      fedAgo += seconds;
      shapes.clear();
      fronts.clear();
      used = 0;
      const { radius } = tuning.beacons;
      const waveTime = tuning.wave.time;
      for (const [id, t] of since) {
        const next = t + seconds;
        if (next > Math.max(waveTime, FLARE_TIME)) since.delete(id);
        else since.set(id, next);
      }
      const reach = Math.max(0, radius);
      const halfW = w / 2 / zoom + reach;
      const halfH = h / 2 / zoom + reach;
      queries.getBeacons(
        view.camX - halfW,
        view.camY - halfH,
        view.camX + halfW,
        view.camY + halfH,
        list,
      );
      const rad = Math.max(BEACON_MIN_PX, BEACON_R * zoom);
      const padX = w / 2 / zoom + BEACON_R * 8;
      const padY = h / 2 / zoom + BEACON_R * 8;
      for (let k = 0; k < list.count; k++) {
        const id = list.id[k] ?? 0;
        const wx = list.x[k] ?? 0;
        const wy = list.y[k] ?? 0;
        const lit = list.lit[k] === 1;
        const fill = list.fill[k] ?? 0;
        if (lit) {
          const shape = shapeOf(id, view);
          if (shape.scale > 0) light(wx, wy, reach * shape.scale);
          if (shape.k < 1 && shape.scale > 0) {
            waves.draw(sx(wx), sy(wy), reach * shape.scale * zoom, shape.k, zoom, id);
          }
        }
        // Drawn only if it could be on screen.
        if (Math.abs(wx - view.camX) > padX || Math.abs(wy - view.camY) > padY) continue;
        const x = sx(wx);
        const y = sy(wy);
        const t = since.get(id);
        const flare = lit && t !== undefined && t < FLARE_TIME && !reduced ? 1 - t / FLARE_TIME : 0;
        const breathe = reduced ? 0 : Math.sin(clock * 1.6 + (id % 97) * 0.7);
        if (flare > 0) glow(x, y, rad * (8 + 30 * (1 - flare)), 0.9 * flare, LIT);
        if (id === feeding && fedAgo < FEED_HOLD) glow(x, y, rad * 3.2, 0.35 + 0.1 * breathe, GOLD);
        if (lit) glow(x, y, rad * (5.5 + 0.4 * breathe), 0.55, GOLD);
        else if (fill > 0) glow(x, y, rad * (2 + 2 * fill), 0.15 + 0.35 * fill, GOLD);
        else glow(x, y, rad * 2.2, 0.08, DEAD);
        drawRing(x, y, rad, fill, lit, reduced);
      }
      if (fedAgo >= FEED_HOLD + FEED_LIFE) feeding = -1;
      drawMotes(view, sx, sy, youX, youY);
      for (let i = used; i < sprites.length; i++) {
        const s = sprites[i];
        if (s) s.visible = false;
      }
    },
    destroy() {
      under.destroy({ children: true });
      over.destroy({ children: true });
      texture.destroy(true);
    },
  };
}

/**
 * The moment's zoom out (WLD-13, VIS-R03, DEC-0115, DEC-0120, UI-019 rev 7): as a beacon lights or
 * home is settled, the camera eases out with its light, keeping the light's edge just inside the
 * screen as it spreads (on the wave's curve, `spread`), holds `wave.hold` once it has spread and
 * eases back over `wave.back`, in log zoom so it feels even. A touch ends it early (it eases back
 * from there). Time never slows (DEC-0046). None with reduced motion (STD-12).
 */
export interface BeaconMoment {
  /** Whether the moment is under way. */
  readonly on: boolean;
  /**
   * Starts the moment from `zoom`, for a screen `w` × `h` CSS px and a light reaching `reach`
   * world px from where the camera is.
   */
  start(zoom: number, w: number, h: number, reach: number): void;
  /** A touch: ease back now. */
  cancel(): void;
  /** Moves the moment on by `seconds`; the zoom to draw at, or NaN when it is not on. */
  step(seconds: number): number;
}

export function createBeaconMoment(tuning: Tuning): BeaconMoment {
  let on = false;
  let t = 0;
  let from = 1;
  let to = 1;
  /** Where the zoom was when a touch cut the moment short, and when. */
  let cutAt = Number.NaN;
  let cutZoom = 1;
  const ease = (k: number): number => (k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) * (1 - k));
  const lerpLog = (a: number, b: number, k: number): number =>
    Math.exp(Math.log(a) + (Math.log(b) - Math.log(a)) * ease(clamp01(k)));
  const zoomAt = (time: number): number => {
    const { wave } = tuning;
    const out = Math.max(0.01, wave.time);
    // Out with the light: `to` fits its whole reach, so at each moment it fits what has spread.
    if (time < out) return Math.min(from, to / Math.max(1e-3, spread(wave, time / out)));
    if (time < out + wave.hold) return to;
    return lerpLog(to, from, (time - out - wave.hold) / Math.max(0.01, wave.back));
  };
  return {
    get on() {
      return on;
    },
    start(zoom, w, h, reach) {
      const fit = Math.min(w, h) / 2 / (Math.max(1, reach) * 1.1);
      if (!(fit < zoom)) return;
      on = true;
      t = 0;
      from = zoom;
      to = fit;
      cutAt = Number.NaN;
    },
    cancel() {
      if (!on || !Number.isNaN(cutAt)) return;
      cutAt = t;
      cutZoom = zoomAt(t);
    },
    step(seconds) {
      if (!on) return Number.NaN;
      t += seconds;
      const { wave } = tuning;
      if (!Number.isNaN(cutAt)) {
        const k = (t - cutAt) / Math.max(0.01, wave.back);
        if (k >= 1) on = false;
        return lerpLog(cutZoom, from, k);
      }
      if (t >= Math.max(0.01, wave.time) + wave.hold + wave.back) {
        on = false;
        return from;
      }
      return zoomAt(t);
    },
  };
}
