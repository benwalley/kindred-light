import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import type { Tuning } from '../config/tuning';
import {
  createGlowRockList,
  createGroupList,
  createRockSite,
  MAX_ROCKS,
  rockId as rockIdOf,
  siteOfRock,
  START_PLANET_ID,
  type GlowRockList,
  type RockSite,
  type SimQueries,
} from '../sim';
import { crystalLook } from './crystal-look';
import { groupColour } from './group-colours';

/**
 * Glowing rocks, their miners and the crystals found (PH4.7, DEC-0127, DEC-0128), as approved in
 * mockup UI-021 rev 2:
 *
 * - **Geodes:** dark rocks with pale facets that twinkle, in a faint cool glow, dimming and
 *   shrinking a little as they are mined. A placeholder until the planets and rocks are drawn
 *   properly (EP-047).
 * - **Peck:** each miner circles its rock slowly, darting in and out; each dart knocks off a chip.
 *   Sparks flying to a rock or between rocks are drawn on their way, in their group's colour.
 * - **Rise:** a mined rock's shell fades; a crystal rises out of it, turning slowly, with its name
 *   in its colour (or "Nothing", grey dust and no crystal), then flies to the Journal glyph.
 * - Crystals set in home turn slowly inside its ring of sparks.
 *
 * `under` goes under the dark, like the planets; `over` over it (the chips, the reveal, the flight
 * to the glyph). How it scales: the rocks in view (a few groups at most) and the miners, a handful
 * of jobs of sparks you have; the effects are a fixed pool.
 */
export interface RocksLayer {
  readonly under: Container;
  readonly over: Container;
  /** Rock `rockId` was just mined (a `RockMined` event): `kind` is what it held, or -1. */
  mined(rockId: number, kind: number): void;
  /** A crystal of kind `kind` was just set into home (a `CrystalSet` event): it flashes there. */
  set(kind: number): void;
  draw(
    sx: (x: number) => number,
    sy: (y: number) => number,
    view: { camX: number; camY: number; zoom: number; w: number; h: number },
    alpha: number,
    seconds: number,
    reduced: boolean,
  ): void;
  destroy(): void;
}

const TAU = Math.PI * 2;
const ROCK_FILL = 0x25242f;
const ROCK_EDGE = 0x4a4960;
const FACET = 0xe4f6ff;
const GEODE_GLOW = 0xbfe6ff;
const CHIP = 0xd9f3ff;
const DUST = 0x77748a;
const RISE_DUST = 0xffe2a8;
const SHELL = 0x3a302c;
const NOTHING = '#8f8ca8';
const GLOW_STRENGTH = 0.85;
/** The reveal: the shell fades in this long, the crystal rises for this long, then flies. */
const SHELL_TIME = 0.6;
const RISE_TIME = 1.9;
const FLY_TIME = 0.9;
const WORD_TIME = 2.2;
/** At most this many chips and dust motes at once, and reveals. */
const MAX_PARTS = 160;
const MAX_REVEALS = 12;

/** A steady random number for `a`, `b` (the same every frame). */
function hash(a: number, b: number): number {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const easeOut = (k: number): number => 1 - (1 - clamp01(k)) ** 3;
const smooth = (k: number): number => {
  const u = clamp01(k);
  return u * u * (3 - 2 * u);
};

interface Part {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  colour: number;
  size: number;
}

interface Reveal {
  rock: number;
  x: number;
  y: number;
  r: number;
  kind: number;
  ring: number;
  t: number;
  /** The flight to the glyph, screen px, once it starts. */
  fly?: { x0: number; y0: number; t: number };
  word?: HTMLSpanElement;
}

const WORD_CSS = `
.kl-rock-words { position: fixed; inset: 0; pointer-events: none; z-index: 4; font: 600 13px/1 Figtree, system-ui, sans-serif; }
.kl-rock-words span { position: absolute; left: 0; top: 0; white-space: nowrap; will-change: transform, opacity; text-shadow: 0 1px 6px rgba(5, 6, 15, 0.9); }
`;

/** The rock's outline: `n` corners at steady random distances, unit size. */
function shapeOf(id: number, out: Float64Array): void {
  const n = out.length / 2;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + hash(id, i) * 0.5;
    const d = 0.78 + hash(id, i + 20) * 0.32;
    out[i * 2] = Math.cos(a) * d;
    out[i * 2 + 1] = Math.sin(a) * d;
  }
}

export function createRocksLayer(options: {
  readonly queries: SimQueries;
  readonly tuning: Tuning;
  /** A soft round glow, white, tinted per use. */
  readonly glow: Texture;
  /** Where words are shown over the canvas. */
  readonly host: HTMLElement;
  /** The Journal glyph's middle on screen, CSS px, which found crystals fly to; or undefined. */
  readonly glyphAt?: () => { x: number; y: number } | undefined;
}): RocksLayer {
  const { queries, tuning, glow, host } = options;
  const under = new Container({ label: 'glowing rocks' });
  const halos = new Container({ label: 'rock glows', blendMode: 'add' });
  const rocksG = new Graphics({ label: 'rocks' });
  const homeGems = new Graphics({ label: 'crystals set in home' });
  under.addChild(halos, rocksG, homeGems);
  const over = new Container({ label: 'glowing rocks over' });
  const overGlows = new Container({ label: 'crystal glows', blendMode: 'add' });
  const sparksG = new Graphics({ label: 'miners' });
  const fxG = new Graphics({ label: 'rock reveal' });
  over.addChild(sparksG, overGlows, fxG);
  const style = document.createElement('style');
  style.textContent = WORD_CSS;
  document.head.append(style);
  const words = document.createElement('div');
  words.className = 'kl-rock-words';
  words.setAttribute('aria-hidden', 'true');
  host.append(words);

  const list: GlowRockList = createGlowRockList();
  const groups = createGroupList();
  const site: RockSite = createRockSite();
  /** Each job's group of rocks, by its ID, looked up once. */
  const sites = new Map<number, RockSite>();
  /** Miners on each rock of a job, and how many have been placed this frame. */
  const onRock = new Uint16Array(MAX_ROCKS);
  const seenOnRock = new Uint16Array(MAX_ROCKS);
  const shape = new Float64Array(14);
  const glowSprites: Sprite[] = [];
  const overSprites: Sprite[] = [];
  const parts: Part[] = [];
  const reveals: Reveal[] = [];
  /** When each miner last darted in, so it knocks a chip off once each time. */
  const lastPhase = new Map<number, number>();
  /** The flash as a crystal is set into home: its colour and age. */
  let setFlash: { colour: number; t: number } | undefined;
  let clock = 0;

  const pooled = (pool: Sprite[], parent: Container, k: number): Sprite => {
    let s = pool[k];
    if (!s) {
      s = new Sprite({ texture: glow, anchor: 0.5, blendMode: 'add' });
      pool[k] = s;
      parent.addChild(s);
    }
    s.visible = true;
    return s;
  };
  const hideFrom = (pool: Sprite[], k: number): void => {
    for (let i = k; i < pool.length; i++) {
      const s = pool[i];
      if (s) s.visible = false;
    }
  };
  const burst = (
    x: number,
    y: number,
    n: number,
    colour: number,
    speed: number,
    life: number,
    size: number,
  ): void => {
    for (let i = 0; i < n && parts.length < MAX_PARTS; i++) {
      const a = Math.random() * TAU;
      const v = speed * (0.4 + Math.random() * 0.8);
      parts.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life,
        max: life,
        colour,
        size: size * (0.6 + Math.random() * 0.8),
      });
    }
  };
  /**
   * The outline of rock `id` at screen `x`, `y`, radius `r`: a new list each time, as Pixi keeps
   * the list it is given until it draws.
   */
  const outline = (id: number, x: number, y: number, r: number, turn: number): number[] => {
    shapeOf(id, shape);
    const pts: number[] = [];
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    for (let i = 0; i < shape.length; i += 2) {
      const px = shape[i] ?? 0;
      const py = shape[i + 1] ?? 0;
      pts.push(x + (px * c - py * s) * r, y + (px * s + py * c) * r);
    }
    return pts;
  };
  /** A crystal of kind `kind` at screen `x`, `y`, `size` px, turned `rot`, with its glow. */
  const crystal = (
    g: Graphics,
    glows: Sprite[],
    parent: Container,
    used: number,
    x: number,
    y: number,
    size: number,
    kind: number,
    rot: number,
    a: number,
  ): number => {
    const look = crystalLook(kind);
    const halo = pooled(glows, parent, used);
    halo.position.set(x, y);
    halo.width = halo.height = size * 5.2;
    halo.tint = look.colour;
    halo.alpha = 0.35 * a;
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    const at = (px: number, py: number): [number, number] => [
      x + px * c - py * s,
      y + px * s + py * c,
    ];
    const p: number[] = [];
    if (look.swarm) {
      for (const [px, py] of [
        [0, -size],
        [size * 0.62, -size * 0.3],
        [0, size],
        [-size * 0.62, -size * 0.3],
      ] as const)
        p.push(...at(px, py));
    } else {
      for (let i = 0; i < 6; i++) {
        const q = (i / 6) * TAU - Math.PI / 2;
        p.push(...at(Math.cos(q) * size * 0.8, Math.sin(q) * size * 0.8));
      }
    }
    g.poly(p)
      .fill({ color: look.colour, alpha: a })
      .stroke({ width: 1.2, color: 0xffffff, alpha: 0.85 * a });
    if (look.swarm) {
      const [ax, ay] = at(-size * 0.62, -size * 0.3);
      const [bx, by] = at(size * 0.62, -size * 0.3);
      const [cx, cy] = at(0, -size);
      const [dx, dy] = at(0, size);
      g.moveTo(ax, ay)
        .lineTo(bx, by)
        .moveTo(cx, cy)
        .lineTo(dx, dy)
        .stroke({ width: 1, color: 0xffffff, alpha: 0.4 * a });
    } else {
      const q: number[] = [];
      for (let i = 0; i < 6; i++) {
        const t = (i / 6) * TAU - Math.PI / 2;
        q.push(...at(Math.cos(t) * size * 0.4, Math.sin(t) * size * 0.4));
      }
      g.poly(q).stroke({ width: 1, color: 0xffffff, alpha: 0.4 * a });
    }
    return used + 1;
  };
  const siteFor = (id: number): RockSite => {
    let s = sites.get(id);
    if (!s) {
      s = queries.getRockSite(id, createRockSite());
      sites.set(id, s);
    }
    return s;
  };
  const wordFor = (r: Reveal): HTMLSpanElement => {
    const span = document.createElement('span');
    span.textContent = r.kind >= 0 ? crystalLook(r.kind).name : 'Nothing';
    span.style.color = r.kind >= 0 ? crystalLook(r.kind).css : NOTHING;
    span.style.opacity = '0';
    words.append(span);
    return span;
  };

  return {
    under,
    over,
    mined(rockId, kind) {
      const s = queries.getRockSite(siteOfRock(rockId), site);
      const k = rockId - rockIdOf(s.id, 0);
      if (k < 0 || k >= s.count) return;
      if (reveals.length >= MAX_REVEALS) reveals.shift()?.word?.remove();
      reveals.push({
        rock: rockId,
        x: s.rx[k] ?? 0,
        y: s.ry[k] ?? 0,
        r: s.rr[k] ?? 0,
        kind,
        ring: s.ring,
        t: 0,
      });
    },
    set(kind) {
      setFlash = { colour: crystalLook(kind).colour, t: 0 };
    },
    draw(sx, sy, view, alpha, seconds, reduced) {
      clock += seconds;
      const { zoom, w, h } = view;
      const z = Math.min(1.8, Math.max(0.35, zoom));
      rocksG.clear();
      sparksG.clear();
      fxG.clear();
      homeGems.clear();
      let halosUsed = 0;
      let overUsed = 0;
      const crystals = queries.getCrystals();
      const { crystals: ct, sim } = tuning;

      // The rocks in view, with what each job has done.
      const margin = (ct.spread + ct.size * 3) * 2;
      const halfW = w / 2 / zoom + margin;
      const halfH = h / 2 / zoom + margin;
      queries.getRockSites(
        view.camX - halfW,
        view.camY - halfH,
        view.camX + halfW,
        view.camY + halfH,
        list,
      );
      for (let i = 0; i < list.count; i++) {
        if (list.mined[i]) continue;
        const id = list.id[i] ?? 0;
        if (reveals.some((r) => r.rock === id)) continue;
        const p = list.progress[i] ?? 0;
        const x = sx(list.x[i] ?? 0);
        const y = sy(list.y[i] ?? 0);
        const r = (list.r[i] ?? 0) * (1 - 0.28 * p) * zoom;
        const ph = hash(id, 7) * TAU;
        const g =
          GLOW_STRENGTH *
          (1 - 0.65 * p) *
          (0.86 + (reduced ? 0 : 0.14 * Math.sin(clock * 1.6 + ph)));
        const halo = pooled(glowSprites, halos, halosUsed++);
        halo.position.set(x, y);
        halo.width = halo.height = r * 4.4;
        halo.tint = GEODE_GLOW;
        halo.alpha = 0.13 * g * 2;
        rocksG
          .poly(outline(id, x, y, r, ph))
          .fill({ color: ROCK_FILL })
          .stroke({ width: 1, color: ROCK_EDGE });
        for (let f = 0; f < 4; f++) {
          const tw =
            g *
            (0.45 +
              0.55 * Math.max(0, reduced ? 0.5 : Math.sin(clock * 2.2 + hash(id, 40 + f) * TAU)));
          const fx0 = x + (hash(id, 50 + f) - 0.5) * r * 0.9;
          const fy0 = y + (hash(id, 60 + f) - 0.5) * r * 0.9;
          const fs = (0.22 + hash(id, 70 + f) * 0.16) * r;
          const fa = hash(id, 80 + f) * TAU;
          rocksG
            .poly([
              fx0 + Math.cos(fa) * fs,
              fy0 + Math.sin(fa) * fs,
              fx0 + Math.cos(fa + TAU / 3) * fs,
              fy0 + Math.sin(fa + TAU / 3) * fs,
              fx0 + Math.cos(fa + (2 * TAU) / 3) * fs,
              fy0 + Math.sin(fa + (2 * TAU) / 3) * fs,
            ])
            .fill({ color: FACET, alpha: tw });
        }
      }

      // The miners (Peck): flying in, then circling their rock and darting at it.
      const tick = queries.getTick() + alpha;
      const now = tick / sim.hz;
      const rs = Math.min(3.4, Math.max(1.6, 2.5 * zoom ** 0.55));
      if (crystals.jobs.length > 0) queries.getGroups(groups);
      for (const key of sites.keys())
        if (!crystals.jobs.some((j) => j.site === key)) sites.delete(key);
      const colourOf = (group: number): number => {
        for (let k = 0; k < groups.count; k++)
          if (groups.id[k] === group) return groupColour(groups.colour[k] ?? 0);
        return groupColour(0);
      };
      for (const job of crystals.jobs) {
        const js = siteFor(job.site);
        // Each rock's miners spread evenly round it (UI-021 rev 2).
        onRock.fill(0);
        for (const m of job.miners) onRock[m.rock] = (onRock[m.rock] ?? 0) + 1;
        seenOnRock.fill(0);
        for (const m of job.miners) {
          const k = m.rock;
          const slot = seenOnRock[k] ?? 0;
          seenOnRock[k] = slot + 1;
          const rx = js.rx[k] ?? 0;
          const ry = js.ry[k] ?? 0;
          const R = (js.rr[k] ?? 0) * (1 - 0.28 * (job.progress[k] ?? 0));
          const sp = 0.8 + hash(m.spark, 3) * 0.5;
          const ang =
            ((slot + 0.3 * hash(m.spark, 4)) / Math.max(1, onRock[k] ?? 1)) * TAU +
            hash(job.site, k) * TAU +
            now * 0.3;
          const period = Math.max(0.2, ct.peckTime) / sp;
          const ph = (((now / period + hash(m.spark, 5)) % 1) + 1) % 1;
          const pulse = reduced ? 0 : ph < 0.36 ? Math.sin((ph / 0.36) * Math.PI) : 0;
          const rr = R + 4 + Math.max(0, ct.peckReach) * (1 - pulse);
          let wx = rx + Math.cos(ang) * rr;
          let wy = ry + Math.sin(ang) * rr;
          if (tick < m.to) {
            const u = smooth((tick - m.from) / Math.max(1, m.to - m.from));
            wx = m.x + (wx - m.x) * u;
            wy = m.y + (wy - m.y) * u;
          } else if (!reduced) {
            const last = lastPhase.get(m.spark) ?? ph;
            if (last < 0.18 && ph >= 0.18 && parts.length < MAX_PARTS - 2) {
              const cx = rx + Math.cos(ang) * R;
              const cy = ry + Math.sin(ang) * R;
              for (let c = 0; c < 2; c++) {
                const a = ang + (Math.random() - 0.5);
                parts.push({
                  x: cx,
                  y: cy,
                  vx: Math.cos(a) * 40,
                  vy: Math.sin(a) * 40,
                  life: 0.5,
                  max: 0.5,
                  colour: CHIP,
                  size: 1.3,
                });
              }
            }
            lastPhase.set(m.spark, ph);
          }
          const colour = colourOf(m.group);
          const x = sx(wx);
          const y = sy(wy);
          sparksG.circle(x, y, rs * 2.3).fill({ color: colour, alpha: 0.14 });
          sparksG.circle(x, y, rs).fill({ color: colour, alpha: 0.95 });
        }
      }
      if (lastPhase.size > 512) lastPhase.clear();

      // Chips and dust.
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i] as Part;
        p.life -= seconds;
        if (p.life <= 0) {
          parts.splice(i, 1);
          continue;
        }
        p.x += p.vx * seconds;
        p.y += p.vy * seconds;
        const drag = Math.max(0, 1 - 1.6 * seconds);
        p.vx *= drag;
        p.vy *= drag;
        fxG
          .circle(sx(p.x), sy(p.y), p.size)
          .fill({ color: p.colour, alpha: clamp01(p.life / p.max) });
      }

      // Rise: the shell fades, the crystal rises with its name, then flies to the glyph.
      let glyph: { x: number; y: number } | undefined;
      let glyphAsked = false;
      for (let i = reveals.length - 1; i >= 0; i--) {
        const rv = reveals[i] as Reveal;
        if (rv.t === 0) {
          if (rv.kind >= 0) burst(rv.x, rv.y, 18, RISE_DUST, 26, 1.5, 1.8);
          else burst(rv.x, rv.y, 16, DUST, 22, 1.7, 1.7);
          rv.word = wordFor(rv);
        }
        rv.t += reduced && rv.t > 0.2 ? seconds * 2 : seconds;
        const a = rv.t;
        const x = sx(rv.x);
        const y = sy(rv.y);
        const r = rv.r * zoom;
        if (a < SHELL_TIME) {
          fxG
            .poly(outline(rv.rock, x, y, r * (1 - a * 0.5), hash(rv.rock, 7) * TAU))
            .fill({ color: SHELL, alpha: 1 - a / SHELL_TIME });
        }
        if (rv.word) {
          const wa = a - (rv.kind >= 0 ? 0.35 : 0.2);
          const op = wa < 0 ? 0 : wa < 0.3 ? wa / 0.3 : 1 - clamp01((wa - 1.4) / 0.8);
          rv.word.style.opacity = op.toFixed(3);
          rv.word.style.transform = `translate(${x.toFixed(1)}px, ${(y - r - 16 * z - Math.max(0, wa) * 10).toFixed(1)}px) translate(-50%, -100%)`;
          if (a > WORD_TIME + 0.4) {
            rv.word.remove();
            delete rv.word;
          }
        }
        if (rv.kind < 0) {
          if (a > WORD_TIME + 0.4) reveals.splice(i, 1);
          continue;
        }
        const size = 9 + 2 * (rv.ring - 1);
        if (!rv.fly && a < RISE_TIME) {
          const dy = -12 * easeOut((a - 0.2) / 1.2);
          const al = clamp01((a - 0.25) / 0.9);
          overUsed = crystal(
            fxG,
            overSprites,
            overGlows,
            overUsed,
            x,
            y + dy * zoom,
            size * Math.max(0.7, zoom),
            rv.kind,
            reduced ? 0 : Math.sin(clock * 1.5) * 0.25,
            al,
          );
        } else {
          rv.fly ??= { x0: x, y0: y - 12 * zoom, t: 0 };
          rv.fly.t += seconds / (reduced ? 0.01 : FLY_TIME);
          const k = easeOut(rv.fly.t);
          if (!glyphAsked) {
            glyph = options.glyphAt?.();
            glyphAsked = true;
          }
          const gx = glyph?.x ?? 24;
          const gy = glyph?.y ?? 24;
          const fx = rv.fly.x0 + (gx - rv.fly.x0) * k;
          const fy = rv.fly.y0 + (gy - rv.fly.y0) * k - Math.sin(k * Math.PI) * 60;
          if (rv.fly.t < 1)
            overUsed = crystal(
              fxG,
              overSprites,
              overGlows,
              overUsed,
              fx,
              fy,
              size * (1 - 0.5 * k),
              rv.kind,
              k * 3,
              1,
            );
          else if (!rv.word) reveals.splice(i, 1);
        }
      }

      // The crystals set in home, turning slowly inside its ring of sparks.
      const { field } = tuning;
      const set = crystals.set.filter((c) => c.planet === START_PLANET_ID);
      if (set.length > 0 && field.startPlanetRadius > 0) {
        const hx = sx(field.startPlanetX);
        const hy = sy(field.startPlanetY);
        const hr = field.startPlanetRadius * zoom;
        const turn = reduced ? 0 : clock * 0.12;
        let used = halosUsed;
        set.forEach((c, i) => {
          const a = (i / set.length) * TAU - turn - Math.PI / 2;
          used = crystal(
            homeGems,
            glowSprites,
            halos,
            used,
            hx + Math.cos(a) * hr * 0.62,
            hy + Math.sin(a) * hr * 0.62,
            Math.max(4, 6 * zoom),
            c.kind,
            0,
            1,
          );
        });
        halosUsed = used;
        if (setFlash) {
          setFlash.t += seconds;
          const f = setFlash.t / 0.9;
          if (f >= 1) setFlash = undefined;
          else {
            const flash = pooled(overSprites, overGlows, overUsed++);
            flash.position.set(hx, hy);
            flash.width = flash.height = hr * (2.4 + 3 * f);
            flash.tint = setFlash.colour;
            flash.alpha = (reduced ? 0.4 : 0.8) * (1 - f);
          }
        }
      }
      hideFrom(glowSprites, halosUsed);
      hideFrom(overSprites, overUsed);
    },
    destroy() {
      under.destroy({ children: true });
      over.destroy({ children: true });
      words.remove();
      style.remove();
    },
  };
}
