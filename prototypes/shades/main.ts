/**
 * Mockup UI-023 rev 2: the shades (PH5.1, VIS-06, DEC-0136, DEC-0137). The first of the pieces
 * UI-022 was split into, each approved before the next (the fight, then the smoke). The owner:
 * "the shades should orbit a planet they take exactly like we orbit our planets, and the taken
 * should also orbit but even closer to the planet and very slowly", and earlier: "The shades should
 * look the same as sparks except be dark instead of light. So maybe a purple core with blackness
 * around."
 *
 * Drawn with the game's own pieces: the display, the Aurora sky and stars, the Sharp sparks'
 * textures and sizes (play-scene.ts), planet bodies, and home's ring of sparks exactly as
 * home-layer.ts draws it (one ring `home.ringGap` above the surface, evenly spaced, turning at
 * `home.ringTurn`, each spark with its own tiny drift). Shades ring a Gloom planet the same way;
 * the Held ring theirs closer in and slower. A group of yours and a band of shades fly a slow loop
 * below. Nothing here fights.
 *
 * Rev 2 (the owner's settings as the defaults: Violet, darkness ×2.5 at full, no violet edge, ring
 * 6 px up turning at 0.34, 30 shades, the Held 1 px up, dim): a shade in flight's violet core fades
 * out softly toward its edge (`soft`), and a shade on a planet's ring has a slightly bigger core of
 * its own (`ringCore`).
 *
 * Built by build.mjs into prototypes/shades-mockup.html.
 */
import { Container, Graphics, Sprite, Text, type Texture } from 'pixi.js';
import { createTuning } from '../../src/config/tuning';
import { createDisplay } from '../../src/render/display';
import { createEffects } from '../../src/render/effects/effects';
import { GROUP_COLOURS } from '../../src/render/group-colours';
import {
  dotTexture,
  glowTexture,
  LEADER_GOLD,
  planetTexture,
  RING_PLANET_HUES,
  RING_PLANET_LIGHT,
  softGlowTexture,
  sparkDotTexture,
  START_PLANET_HUE,
} from '../../src/render/textures';
import { createGloomSmoke } from '../gloom/look';

const DEF = {
  look: 'violet',
  smoke: 'faint',
  hue: 266,
  bright: 0.2,
  /** Core size in flight, and on a planet's ring (rev 2: a little bigger there). */
  core: 0.55,
  ringCore: 1,
  /** How softly a core in flight fades to its edge: the share of its radius that fades (rev 2). */
  soft: 0.85,
  dark: 2.5,
  black: 1,
  fringe: 0,
  gap: 6,
  turn: 0.34,
  hgap: 1,
  hturn: 0.05,
  held: 0.25,
  count: 30,
};
type Opt = typeof DEF;

const $ = (id: string): HTMLElement => document.getElementById(id) as HTMLElement;
const TAU = Math.PI * 2;
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
const ease = (k: number): number => 1 - (1 - clamp(k, 0, 1)) ** 3;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Home's ring, as home-layer.ts draws it. */
const RING_GOLD = 0xffd27a;
const SPARK_CORE = 0xfff2d6;
const HELD_COL = 0xa79fc4;
function hash(a: number, b: number): number {
  const h = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return h - Math.floor(h);
}
/** HSL (h degrees, s and l 0 to 1) as a colour number. */
function hsl(h: number, s: number, l: number): number {
  const k = (n: number): number => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number): number => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return (Math.round(f(0) * 255) << 16) | (Math.round(f(8) * 255) << 8) | Math.round(f(4) * 255);
}

interface Planet {
  name: string;
  x: number;
  y: number;
  r: number;
  tex: Texture;
  kind: 'home' | 'gloom' | 'held';
  sparks: number;
  held: number;
}
interface Mover {
  x: number;
  y: number;
  vx: number;
  vy: number;
  i: number;
  ph: number;
}

async function main(): Promise<void> {
  const host = $('game');
  const display = await createDisplay(host);
  const { renderer, stage } = display;
  const tuning = createTuning();
  const opt: Opt = { ...DEF };

  const sharpDot = sparkDotTexture(0.6);
  const sharpGlow = softGlowTexture();
  const dot = dotTexture();
  const homeGlowTex = glowTexture(LEADER_GOLD);
  /** Core dots by how softly they fade to their edge, made as asked for. */
  const coreTex = new Map<number, Texture>();
  const coreTexture = (edge: number): Texture => {
    const k = Math.round(clamp(edge, 0.3, 0.9) * 20) / 20;
    let tex = coreTex.get(k);
    if (!tex) {
      tex = sparkDotTexture(k);
      coreTex.set(k, tex);
    }
    return tex;
  };
  const sparkLayer = new Container();
  const fx = createEffects({ renderer, tuning, sparks: sparkLayer, starTexture: dot, glowTexture: sharpGlow });
  const smoke = createGloomSmoke();
  const bodies = new Container();
  const outlines = new Graphics();
  const fringeL = new Container({ blendMode: 'add' });
  const haloL = new Container();
  const glowL = new Container({ blendMode: 'add' });
  const inkL = new Container();
  const coreL = new Container({ blendMode: 'add' });
  const crisp = new Graphics();
  const sparkGlowL = new Container({ blendMode: 'add' });
  const sparkDotL = new Container({ blendMode: 'add' });
  const dots = new Graphics();
  sparkLayer.addChild(sparkGlowL, sparkDotL, dots);
  const labels = new Container();
  stage.addChild(fx.back, bodies, outlines, smoke.layer, fringeL, haloL, glowL, inkL, coreL, crisp, sparkLayer, labels, fx.glow);

  function pool(parent: Container, texture: Texture): { get(): Sprite; end(): void } {
    const list: Sprite[] = [];
    let used = 0;
    return {
      get() {
        let s = list[used];
        if (!s) {
          s = new Sprite({ texture, anchor: 0.5 });
          list.push(s);
          parent.addChild(s);
        }
        used++;
        s.visible = true;
        return s;
      },
      end() {
        for (let k = used; k < list.length; k++) {
          const s = list[k];
          if (s) s.visible = false;
        }
        used = 0;
      },
    };
  }
  const P = {
    body: pool(bodies, sharpGlow),
    homeGlow: pool(bodies, homeGlowTex),
    fringe: pool(fringeL, sharpGlow),
    halo: pool(haloL, sharpGlow),
    glow: pool(glowL, sharpGlow),
    ink: pool(inkL, sharpDot),
    core: pool(coreL, sharpDot),
    sglow: pool(sparkGlowL, sharpGlow),
    sdot: pool(sparkDotL, sharpDot),
  };

  // ---------- The world ----------
  const planets: Planet[] = [
    { name: 'Home', x: -200, y: -40, r: 52, tex: planetTexture(START_PLANET_HUE), kind: 'home', sparks: 16, held: 0 },
    { name: 'Gloom planet', x: 60, y: -60, r: 44, tex: planetTexture(RING_PLANET_HUES[0] ?? [225, 160, 120], RING_PLANET_LIGHT), kind: 'gloom', sparks: opt.count, held: 0 },
    { name: 'The Held', x: 330, y: -20, r: 60, tex: planetTexture(RING_PLANET_HUES[6] ?? [165, 105, 215], RING_PLANET_LIGHT), kind: 'held', sparks: 16, held: 12 },
  ];
  const LOOP = { x: 70, y: 200, rx: 300, ry: 55, speed: 0.11 };
  const mk = (n: number): Mover[] => Array.from({ length: n }, (_, i) => ({ x: LOOP.x, y: LOOP.y, vx: 0, vy: 0, i, ph: Math.random() * TAU }));
  const yours = mk(24);
  const band = mk(16);
  let now = 0;

  // ---------- Camera ----------
  let W = 0;
  let H = 0;
  let dockH = 170;
  let flight: { x0: number; y0: number; z0: number; x: number; y: number; z: number; t: number; dur: number } | null = null;
  const cam = { x: 0, y: 0, z: 1 };
  function resize(): void {
    W = display.size.cssWidth;
    H = display.size.cssHeight;
    dockH = $('dock').getBoundingClientRect().height + 10;
    document.documentElement.style.setProperty('--dock', dockH + 'px');
  }
  display.onResize(resize);
  const midY = (): number => (H - dockH) / 2;
  const sx = (x: number): number => W / 2 + (x - cam.x) * cam.z;
  const sy = (y: number): number => midY() + (y - cam.y) * cam.z;
  const toWorld = (px: number, py: number): { x: number; y: number } => ({ x: cam.x + (px - W / 2) / cam.z, y: cam.y + (py - midY()) / cam.z });
  function flyTo(x: number, y: number, z: number, dur = 1.2): void {
    flight = { x0: cam.x, y0: cam.y, z0: cam.z, x, y, z, t: 0, dur: reduced ? 0.01 : dur };
  }
  function zoomAt(f: number, px: number, py: number): void {
    const b = toWorld(px, py);
    cam.z = clamp(cam.z * f, 0.22, 4.4);
    const a = toWorld(px, py);
    cam.x += b.x - a.x;
    cam.y += b.y - a.y;
  }
  const fit = (span: number): number => clamp(Math.min((W - 24) / span, (H - dockH - 60) / span), 0.22, 4.4);
  const bandAt = (): Mover => band[0] as Mover;
  /** The views: the whole scene, Home beside the Gloom planet, and close on whatever is in the middle. */
  function view(v: string): void {
    if (v === 'map') flyTo(80, 60, fit(820));
    else if (v === 'mid') flyTo(-70, -50, fit(440));
    else {
      const targets = [...planets.map((p) => ({ x: p.x, y: p.y })), { x: ((yours[0]?.x ?? 0) + bandAt().x) / 2, y: bandAt().y }];
      let best = targets[1] as { x: number; y: number };
      let bd = Infinity;
      for (const t of targets) {
        const d = Math.hypot(t.x - cam.x, t.y - cam.y);
        if (d < bd) {
          bd = d;
          best = t;
        }
      }
      flyTo(best.x, best.y, 3.2);
    }
  }

  // ---------- Movement ----------
  function steer(o: Mover, tx: number, ty: number, dt: number): void {
    o.vx += ((tx - o.x) * 7 - o.vx * 4.8) * dt;
    o.vy += ((ty - o.y) * 7 - o.vy * 4.8) * dt;
    o.x += o.vx * dt;
    o.y += o.vy * dt;
  }
  function update(dt: number): void {
    now += dt;
    const fly = (list: Mover[], lag: number): void => {
      const a = now * LOOP.speed - lag;
      const cx = LOOP.x + Math.cos(a) * LOOP.rx;
      const cy = LOOP.y + Math.sin(a) * LOOP.ry;
      for (const m of list) {
        const b = m.ph + now * (0.4 + hash(m.i, 3) * 0.3);
        const rr = 5 + Math.sqrt(m.i) * 6 + 2.5 * Math.sin(now * 1.2 + m.ph);
        steer(m, cx + Math.cos(b) * rr, cy + Math.sin(b) * rr, dt);
      }
    };
    fly(yours, 0);
    fly(band, 0.55);
    (planets[1] as Planet).sparks = opt.count;
  }

  // ---------- Drawing ----------
  const coreCol = (): number => hsl(opt.hue, 0.85, 0.32 + 0.38 * opt.bright);
  const fringeCol = (): number => hsl(opt.hue, 0.7, 0.3);
  /**
   * One shade at screen `X`, `Y`: `d` the spark's dot radius there, `gs` its glow's width; `ring`
   * when it is on a planet's ring (its own core size, the spark's own edge).
   */
  function shade(X: number, Y: number, d: number, gs: number, seed: number, ring: boolean): void {
    const col = coreCol();
    const core = ring ? opt.ringCore : opt.core;
    const t = reduced ? 0 : now;
    const breathe = 1 + 0.06 * Math.sin(t * 1.3 + seed * 2.1);
    const fr = P.fringe.get();
    fr.position.set(X, Y);
    fr.width = fr.height = gs * opt.dark * 1.5 * breathe;
    fr.tint = fringeCol();
    fr.alpha = 0.45 * opt.fringe;
    if (opt.look === 'eclipse') {
      const g = P.glow.get();
      g.position.set(X, Y);
      g.width = g.height = gs * opt.dark * breathe;
      g.tint = col;
      g.alpha = 0.8 * opt.bright;
      const ink = P.ink.get();
      ink.position.set(X, Y);
      ink.width = ink.height = d * 2 * core * 1.3;
      ink.tint = 0x000000;
      ink.alpha = opt.black;
      return;
    }
    const halo = P.halo.get();
    halo.position.set(X, Y);
    halo.width = halo.height = gs * opt.dark * breathe;
    halo.tint = 0x000000;
    halo.alpha = opt.black;
    if (opt.look === 'violet') {
      const g = P.glow.get();
      g.position.set(X, Y);
      g.width = g.height = gs * 0.7;
      g.tint = col;
      g.alpha = 0.35 * opt.bright;
      const c = P.core.get();
      c.position.set(X, Y);
      c.texture = ring ? sharpDot : coreTexture(opt.soft);
      // A softer core spreads its light further out: a little wider, so its middle keeps its size.
      c.width = c.height = d * 2 * core * (ring ? 1 : 1 + (opt.soft - 0.6) * 0.8);
      c.tint = col;
      c.alpha = 0.5 + 0.5 * opt.bright;
    } else if (opt.look === 'inverse') {
      // The spark's own shapes, its colours swapped: a crisp dot, a dark glow.
      crisp.circle(X, Y, Math.max(0.8, d * core * 0.6)).fill({ color: col, alpha: 1 });
    } else {
      const rr = Math.max(1.2, d * core * 0.9);
      crisp.circle(X, Y, rr).fill({ color: 0x000000, alpha: opt.black }).stroke({ width: Math.max(0.8, d * 0.3), color: col, alpha: 0.6 + 0.4 * opt.bright });
    }
  }
  /** One of your sparks in flight: the play scene's Sharp look. */
  function spark(X: number, Y: number, size: number, col: number): void {
    const g = P.sglow.get();
    g.position.set(X, Y);
    g.width = g.height = size * 1.8;
    g.tint = col;
    g.alpha = 0.4;
    const s = P.sdot.get();
    s.position.set(X, Y);
    s.width = s.height = Math.max(0.9, size * 0.3) * 2;
    s.tint = col;
    s.alpha = 0.9;
  }
  const textStyle = { fontFamily: 'Figtree, system-ui, sans-serif', fontSize: 13, fontWeight: '600' as const, fill: 0xffffff };
  const names = planets.map((p) => {
    const t = new Text({ text: p.name, style: { ...textStyle, fill: p.kind === 'home' ? RING_GOLD : p.kind === 'held' ? 0xc9bde6 : 0xa98bff }, anchor: 0.5, resolution: 2 });
    t.alpha = 0.7;
    labels.addChild(t);
    return t;
  });

  function draw(dt: number): void {
    const zoom = cam.z;
    const t = reduced ? 0 : now;
    fx.begin(cam.x, cam.y, zoom, W, H, dt);
    for (const p of Object.values(P)) p.end();
    outlines.clear();
    crisp.clear();
    dots.clear();
    smoke.begin();
    // home-layer.ts's sizes for a ring's sparks.
    const z = Math.min(1.6, Math.max(0.35, zoom));
    const ringDot = Math.max(0.7, 1.0 * z);
    const ringGlow = Math.max(4, 6.5 * z);
    planets.forEach((p, i) => {
      const X = sx(p.x);
      const Y = sy(p.y);
      const R = p.r * zoom;
      if (p.kind === 'home') {
        const hg = P.homeGlow.get();
        hg.position.set(X, Y);
        hg.width = hg.height = R * 2 * 1.4;
        hg.alpha = 0.3;
      }
      const b = P.body.get();
      b.texture = p.tex;
      b.position.set(X, Y);
      b.width = b.height = R * 2;
      outlines.circle(X, Y, R).stroke({ width: 1.2, color: p.kind === 'home' ? RING_GOLD : 0xa98bff, alpha: p.kind === 'home' ? 0.5 : 0.25 });
      if (p.kind !== 'home' && opt.smoke !== 'off') {
        smoke.draw(X, Y, R, opt.smoke === 'full' ? 1 : 0.55, { time: t, seed: i * 3.1 + 1, style: 'wisps', dark: opt.smoke === 'full' ? 0.92 : 0.55, violet: 0.6 });
      }
      const nameT = names[i] as Text;
      nameT.position.set(X, Y + R + 26);
      // The Held: closer in, turning very slowly, dim.
      for (let k = 0; k < p.held; k++) {
        const a = t * opt.hturn + (TAU * k) / p.held + 0.03 * Math.sin(t * (0.06 + hash(k, 9) * 0.1) + hash(k, 8) * TAU);
        const rr = R + opt.hgap * zoom;
        const hx = X + Math.cos(a) * rr;
        const hy = Y + Math.sin(a) * rr;
        const g = P.sglow.get();
        g.position.set(hx, hy);
        g.width = g.height = ringGlow;
        g.tint = HELD_COL;
        g.alpha = 0.45 * opt.held;
        dots.circle(hx, hy, ringDot * 0.9).fill({ color: HELD_COL, alpha: 0.35 + 0.6 * opt.held });
      }
      // The ring: evenly spaced, turning, each with its own tiny drift (home-layer.ts).
      const n = p.sparks;
      const spacing = TAU / Math.max(1, n);
      const wobble = Math.min(0.06, spacing * 0.07);
      const home = p.kind === 'home';
      const spin = t * (home ? tuning.home.ringTurn : opt.turn);
      const ringR = R + (home ? tuning.home.ringGap : opt.gap) * zoom;
      for (let k = 0; k < n; k++) {
        const pace = 0.08 + hash(k + i * 50, 11) * 0.14;
        const a = spin + spacing * k + wobble * Math.sin(t * pace + hash(k + i * 50, 12) * TAU);
        const px = X + Math.cos(a) * ringR;
        const py = Y + Math.sin(a) * ringR;
        if (home) {
          const g = P.sglow.get();
          g.position.set(px, py);
          g.width = g.height = ringGlow;
          g.tint = RING_GOLD;
          g.alpha = 0.65;
          dots.circle(px, py, ringDot).fill({ color: SPARK_CORE, alpha: 1 });
        } else shade(px, py, ringDot, ringGlow, k + i * 50, true);
      }
    });
    smoke.end();
    // In flight: the play scene's spark size at this zoom (~25 in a group).
    const size = 4.4 * (1000 / 100) ** 0.2 * 1.25 * Math.max(zoom, 2.6 / 4.4) * 0.9;
    for (const m of yours) spark(sx(m.x), sy(m.y), size, GROUP_COLOURS[0] ?? 0xffd89a);
    for (const m of band) shade(sx(m.x), sy(m.y), Math.max(0.9, size * 0.3), size * 1.8, m.i + 500, false);
    fx.end();
  }
  let lastT = performance.now();
  function loop(tm: number): void {
    const dt = Math.min(0.05, (tm - lastT) / 1000);
    lastT = tm;
    if (flight) {
      flight.t += dt / flight.dur;
      const k = ease(flight.t);
      cam.x = flight.x0 + (flight.x - flight.x0) * k;
      cam.y = flight.y0 + (flight.y - flight.y0) * k;
      cam.z = Math.exp(Math.log(flight.z0) + (Math.log(flight.z) - Math.log(flight.z0)) * k);
      if (flight.t >= 1) flight = null;
    }
    update(dt);
    draw(dt);
    display.render();
    requestAnimationFrame(loop);
  }

  // ---------- Touch: pan and pinch ----------
  const pts = new Map<number, { x: number; y: number }>();
  let drag: { x: number; y: number; cx: number; cy: number } | null = null;
  let pinch: { d: number; z: number } | null = null;
  host.addEventListener('pointerdown', (e) => {
    host.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    flight = null;
    if (pts.size === 1) drag = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y };
    else if (pts.size === 2) {
      const [a, b] = [...pts.values()] as [{ x: number; y: number }, { x: number; y: number }];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, z: cam.z };
    }
  });
  host.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && pts.size >= 2) {
      const [a, b] = [...pts.values()] as [{ x: number; y: number }, { x: number; y: number }];
      zoomAt((pinch.z * Math.hypot(a.x - b.x, a.y - b.y)) / pinch.d / cam.z, (a.x + b.x) / 2, (a.y + b.y) / 2);
    } else if (drag) {
      cam.x = drag.cx - (e.clientX - drag.x) / cam.z;
      cam.y = drag.cy - (e.clientY - drag.y) / cam.z;
    }
  });
  const up = (e: PointerEvent): void => {
    pts.delete(e.pointerId);
    if (pts.size < 2) pinch = null;
    if (pts.size === 1) {
      const [p] = [...pts.values()] as [{ x: number; y: number }];
      drag = { x: p.x, y: p.y, cx: cam.x, cy: cam.y };
    }
    if (!pts.size) drag = null;
  };
  host.addEventListener('pointerup', up);
  host.addEventListener('pointercancel', up);
  host.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      flight = null;
      zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY);
    },
    { passive: false },
  );

  // ---------- Controls ----------
  const o = opt as unknown as Record<string, string | number>;
  function syncSegs(): void {
    for (const b of document.querySelectorAll<HTMLElement>('[data-o]')) {
      const [k, v] = (b.dataset['o'] ?? '').split(':') as [string, string];
      b.setAttribute('aria-pressed', String(o[k] === v));
    }
  }
  document.querySelectorAll<HTMLElement>('[data-o]').forEach((b) =>
    b.addEventListener('click', () => {
      const [k, v] = (b.dataset['o'] ?? '').split(':') as [string, string];
      o[k] = v;
      syncSegs();
    }),
  );
  document.querySelectorAll<HTMLElement>('[data-v]').forEach((b) =>
    b.addEventListener('click', () => {
      stopPilot();
      view(b.dataset['v'] ?? 'mid');
    }),
  );
  for (const c of [$('more'), $('dock')]) for (const t of ['pointerdown', 'wheel']) c.addEventListener(t, (e) => e.stopPropagation());
  const pct = (v: number): string => Math.round(v * 100) + '%';
  const SL: Record<string, (v: number) => string> = {
    hue: (v) => (v < 258 ? 'indigo' : v < 280 ? 'violet' : v < 296 ? 'purple' : 'magenta'),
    bright: pct,
    core: (v) => '×' + v,
    ringCore: (v) => '×' + v,
    soft: pct,
    dark: (v) => '×' + v,
    black: pct,
    fringe: pct,
    gap: (v) => v + ' px',
    turn: (v) => String(v),
    hgap: (v) => v + ' px',
    hturn: (v) => String(v),
    held: pct,
    count: (v) => String(v),
  };
  for (const [k, f] of Object.entries(SL)) {
    const s = $('s-' + k) as HTMLInputElement;
    const out = $('o-' + k);
    s.value = String(o[k]);
    out.textContent = f(Number(o[k]));
    s.addEventListener('input', () => {
      o[k] = Number(s.value);
      out.textContent = f(Number(o[k]));
    });
  }
  $('moreBtn').addEventListener('click', () => {
    const on = $('more').classList.toggle('on');
    $('moreBtn').setAttribute('aria-expanded', String(on));
  });

  // ---------- Show me ----------
  let pilotOn = false;
  let run = 0;
  const sleep = (ms: number, id: number): Promise<void> =>
    new Promise((res, rej) => setTimeout(() => (id === run && pilotOn ? res() : rej(new Error('stopped'))), ms));
  function stopPilot(): void {
    pilotOn = false;
    run++;
    $('pilot').setAttribute('aria-pressed', 'false');
  }
  const setLook = (v: string): void => {
    opt.look = v;
    syncSegs();
  };
  async function autopilot(): Promise<void> {
    const id = ++run;
    pilotOn = true;
    $('pilot').setAttribute('aria-pressed', 'true');
    $('more').classList.remove('on');
    try {
      view('map');
      await sleep(2500, id);
      view('mid');
      await sleep(3000, id);
      const a = planets[1] as Planet;
      flyTo(a.x - a.r * 0.6, a.y, 3.2, 1.6);
      await sleep(2000, id);
      for (const l of ['eclipse', 'inverse', 'hollow', 'violet']) {
        setLook(l);
        await sleep(2600, id);
      }
      setLook('violet');
      const b = planets[2] as Planet;
      flyTo(b.x - b.r * 0.5, b.y - b.r * 0.4, 2.8, 1.8);
      await sleep(5000, id);
      const m = bandAt();
      flyTo((m.x + (yours[0]?.x ?? m.x)) / 2, m.y, 2.4, 1.8);
      for (let k = 0; k < 30; k++) {
        await sleep(200, id);
        if (!flight) {
          cam.x += ((m.x + (yours[0]?.x ?? m.x)) / 2 - cam.x) * 0.2;
          cam.y += (m.y - cam.y) * 0.2;
        }
      }
      view('mid');
      await sleep(2000, id);
      stopPilot();
    } catch {
      /* stopped by a touch */
    }
  }
  $('pilot').addEventListener('click', () => (pilotOn ? stopPilot() : void autopilot()));
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (pilotOn && e.isTrusted && !(e.target as HTMLElement).closest('#pilot')) stopPilot();
    },
    true,
  );

  resize();
  cam.z = fit(440);
  cam.x = -70;
  cam.y = -50;
  syncSegs();
  requestAnimationFrame(loop);
  (window as unknown as { __ui023: unknown }).__ui023 = { opt, cam, view, autopilot: () => void autopilot(), syncSegs };
}

void main();
