/**
 * Mockup UI-022 rev 2: the Gloom and the fight (PH5.1, VIS-06, DEC-0134, DEC-0135, DEC-0136).
 * The owner after rev 1: "Fights should be slower. When two things fight, there should be something
 * like electricity between them as they drain each other's light and then pop with a little puff of
 * light (slightly similar to expanding light) as one goes out. It should be slow enough that you
 * could send more reinforcements or retreat. There can be multiple sparks or gloom attacking a
 * single one if there is an outnumbering. The shades should look the same as sparks except be dark
 * instead of light. So maybe a purple core with blackness around. The shadow should be more like
 * the planet just being covered in dark smoke. But review how the background and expanding light
 * look cool. That's the vibe."
 *
 * Drawn with the game's own pieces: the display, the Aurora sky and its stars (effects.ts), the
 * Sharp sparks' textures and sizes (play-scene.ts), planet bodies, and the wave of energy
 * (smoke-wave.ts) as the freeing placeholder. The puff and the Gloom's smoke are built from the
 * wave's shader (look.ts, gloom.frag). The fight here is the mockup's own small sim:
 *
 * - A spark and a shade within `ENGAGE` lock together and drain each other's light at `drain` a
 *   second (your sparks times their worth) until one runs out and goes out in a puff, or they move
 *   more than `BREAK` apart. Each unit drains the one it is locked on; several can lock on one,
 *   so the outnumbered one drains faster. Shades are slower than a sent group, so you can pull back.
 * - A Gloom planet's shades rest inside its smoke and rise to meet sparks that come close.
 *
 * Built by build.mjs into prototypes/gloom-mockup.html.
 */
import { Container, Graphics, RendererType, Sprite, Text, type Texture } from 'pixi.js';
import { createTuning } from '../../src/config/tuning';
import { createDisplay } from '../../src/render/display';
import { createEffects } from '../../src/render/effects/effects';
import { createSmokeWaves, spread } from '../../src/render/effects/smoke-wave';
import { GROUP_COLOURS } from '../../src/render/group-colours';
import { lightDim, lightSize } from '../../src/render/light-look';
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
import { createGloomSmoke, createPuffs, type Puff, type SmokeStyle } from './look';

type Opt = typeof DEF;
const DEF = {
  shade: 'violet',
  zap: 'lightning',
  smoke: 'wisps' as SmokeStyle,
  warn: 'edge',
  react: 'little',
  drain: 5,
  dark: 40,
  light: 80,
  worth: 1,
  nB: 30,
  raid: 24,
  guards: 4,
  ramp: 0.3,
  size: 1,
  black: 0.85,
  murk: 0.92,
  violet: 0.8,
};
/** The electricity's strength (`zap` is its look). */
const OPT_K = { zapK: 1 };

const $ = (id: string): HTMLElement => document.getElementById(id) as HTMLElement;
const TAU = Math.PI * 2;
const GOLD = 0xffd89a;
const VIO = 0xa98bff;
const HELD_COL = 0xa79fc4;
const SAFE = 150;
/** World px: a spark and a shade this close lock together; this far apart, the fight ends. */
const ENGAGE = 30;
const BREAK = 60;
/** Locked units circle their foe this far from it. */
const HOVER = 22;
/** Units on one side keep about this far apart while they fight. */
const ROOM = 11;
const SHADE_SPEED = 70;
const CHASE = 110;
/** How long a puff lasts, s. */
const PUFF_LIFE = 0.9;
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const word = (n: number): string => WORDS[n] ?? String(n);
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
const ease = (k: number): number => 1 - (1 - clamp(k, 0, 1)) ** 3;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const css = (n: number): string => '#' + n.toString(16).padStart(6, '0');
function hash(a: number, b: number, c: number): number {
  const h = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453;
  return h - Math.floor(h);
}

interface Unit {
  side: 0 | 1;
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  shown: number;
  foe: Unit | null;
  /** How many are locked on this one this step. */
  n: number;
  out: number;
  ph: number;
  ang: number;
  rad: number;
  dir: number;
  sp: number;
  // Sparks.
  g: number;
  role: '' | 'attack' | 'guard' | 'home';
  tp: number;
  i: number;
  bound?: boolean;
  // Shades.
  p: number;
  mode: 'hold' | 'meet' | 'swarm' | 'raid' | 'turned' | 'back' | '';
  held?: boolean;
  t0: number;
}
interface Planet {
  name: string;
  x: number;
  y: number;
  r: number;
  owner: 'you' | 'gloom' | 'empty' | 'free';
  kind: 'home' | 'shades' | 'held';
  n0: number;
  held: number;
  held0: number;
  hb: number;
  mood: '' | 'wary' | 'friend';
  given: number;
  cover: number;
  lr: number;
  hue: readonly [number, number, number];
  light: number;
  attacking?: boolean;
  taking?: number;
  left?: boolean;
}
interface Group {
  name: string;
  col: number;
  cx: number;
  cy: number;
  at: number;
  tx: number;
  ty: number;
  state: 'idle' | 'going' | 'orbit';
}

async function main(): Promise<void> {
  const host = $('game');
  const display = await createDisplay(host);
  const { renderer, stage } = display;
  const tuning = createTuning();
  const webgl = renderer.type === RendererType.WEBGL;
  const opt: Opt & typeof OPT_K = { ...DEF, ...OPT_K };

  // ---------- Textures and layers (the play scene's) ----------
  const sharpDot = sparkDotTexture(0.6);
  const sharpGlow = softGlowTexture();
  const dot = dotTexture();
  const homeGlowTex = glowTexture(LEADER_GOLD);
  const violetGlowTex = glowTexture([169, 139, 255]);
  const sparkLayer = new Container({ label: 'sparks' });
  const fx = createEffects({ renderer, tuning, sparks: sparkLayer, starTexture: dot, glowTexture: sharpGlow });
  const waves = createSmokeWaves({ tuning, webgl, glow: sharpGlow });
  const smoke = createGloomSmoke();
  const puffs = createPuffs(sharpGlow, sharpDot);
  const lightZone = new Container({ label: 'light zone' });
  const bodies = new Container({ label: 'planets' });
  const outlines = new Graphics();
  const heldLayer = new Container({ label: 'held', blendMode: 'add' });
  const shadeFringe = new Container({ label: 'shade fringe', blendMode: 'add' });
  const shadeHalos = new Container({ label: 'shade halos' });
  const zap = new Graphics({ blendMode: 'add' });
  const shadeGlows = new Container({ label: 'shade glows', blendMode: 'add' });
  const shadeInk = new Container({ label: 'shade ink' });
  const shadeCores = new Container({ label: 'shade cores', blendMode: 'add' });
  const sparkGlows = new Container({ blendMode: 'add' });
  const sparkDots = new Container({ blendMode: 'add' });
  sparkLayer.addChild(sparkGlows, sparkDots);
  const motes = new Container({ label: 'motes', blendMode: 'add' });
  const marks = new Graphics();
  const edgeGlow = new Sprite({ texture: violetGlowTex, anchor: 0.5, blendMode: 'add', visible: false });
  const labels = new Container({ label: 'labels' });
  stage.addChild(
    fx.back,
    lightZone,
    bodies,
    outlines,
    smoke.layer,
    heldLayer,
    shadeFringe,
    shadeHalos,
    zap,
    shadeGlows,
    shadeInk,
    shadeCores,
    sparkLayer,
    motes,
    puffs.layer,
    waves.layer,
    marks,
    edgeGlow,
    labels,
    fx.glow,
  );

  /** A pool of sprites in `parent`, reused frame to frame. */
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
    zone: pool(lightZone, homeGlowTex),
    body: pool(bodies, sharpGlow),
    homeGlow: pool(bodies, homeGlowTex),
    held: pool(heldLayer, sharpDot),
    fringe: pool(shadeFringe, sharpGlow),
    halo: pool(shadeHalos, sharpGlow),
    sglow: pool(shadeGlows, sharpGlow),
    ink: pool(shadeInk, sharpDot),
    core: pool(shadeCores, sharpDot),
    glow: pool(sparkGlows, sharpGlow),
    dot: pool(sparkDots, sharpDot),
    mote: pool(motes, sharpDot),
  };
  const planetTex = {
    home: planetTexture(START_PLANET_HUE),
    a: planetTexture(RING_PLANET_HUES[0] ?? [225, 160, 120], RING_PLANET_LIGHT),
    b: planetTexture(RING_PLANET_HUES[6] ?? [165, 105, 215], RING_PLANET_LIGHT),
  };

  // ---------- The world ----------
  let planets: Planet[] = [];
  let groups: Group[] = [];
  let sparks: Unit[] = [];
  let shades: Unit[] = [];
  let puffList: Puff[] = [];
  let freedWaves: { x: number; y: number; r: number; t0: number; seed: number }[] = [];
  let parts: { x: number; y: number; to: Planet; t0: number; life: number; col: number }[] = [];
  let floaters: { x: number; y: number; text: string; col: number; t0: number }[] = [];
  let swarm: { x: number; y: number; t: number; acc: number; warned: boolean } | null = null;
  let now = 0;
  let sel = -1;
  let nextId = 1;

  function unit(side: 0 | 1, x: number, y: number, hp: number): Unit {
    return {
      side,
      id: nextId++,
      x,
      y,
      vx: 0,
      vy: 0,
      hp,
      shown: hp,
      foe: null,
      n: 0,
      out: 0,
      ph: Math.random() * TAU,
      ang: Math.random() * TAU,
      rad: Math.random(),
      dir: Math.random() < 0.5 ? -1 : 1,
      sp: 0.8 + Math.random() * 0.5,
      g: -1,
      role: '',
      tp: -1,
      i: 0,
      p: -1,
      mode: '',
      t0: 0,
    };
  }
  function mkSpark(g: number, x: number, y: number, i: number, role: Unit['role'] = ''): Unit {
    const s = unit(0, x, y, opt.light);
    s.g = g;
    s.i = i;
    s.role = role;
    return s;
  }
  function mkShade(pi: number, mode: Unit['mode'] = 'hold'): Unit {
    const p = planets[pi] as Planet;
    const a = Math.random() * TAU;
    const r = Math.random();
    const h = unit(1, p.x + Math.cos(a) * p.r * r, p.y + Math.sin(a) * p.r * r, opt.dark);
    h.p = pi;
    h.mode = mode;
    h.ang = a;
    h.rad = r;
    return h;
  }
  function planet(o: Partial<Planet> & Pick<Planet, 'name' | 'x' | 'y' | 'r' | 'owner' | 'kind' | 'hue'>): Planet {
    return { n0: 0, held: 0, held0: 0, hb: 0.15, mood: '', given: 0, cover: 0, lr: 0, light: 1, ...o };
  }
  function build(): void {
    planets = [
      planet({ name: 'Home', x: -330, y: 300, r: 52, owner: 'you', kind: 'home', lr: 300, hue: START_PLANET_HUE }),
      planet({ name: 'Gloom planet', x: 260, y: -330, r: 40, owner: 'gloom', kind: 'shades', n0: 12, hue: RING_PLANET_HUES[0] ?? [225, 160, 120], light: RING_PLANET_LIGHT, cover: 1 }),
      planet({ name: 'Gloom planet', x: 400, y: 250, r: 70, owner: 'gloom', kind: 'held', n0: opt.nB, held: 22, held0: 22, hue: RING_PLANET_HUES[6] ?? [165, 105, 215], light: RING_PLANET_LIGHT, cover: 1 }),
    ];
    groups = [
      { name: 'You', col: GROUP_COLOURS[0] ?? GOLD, cx: -90, cy: -40, at: -1, tx: 0, ty: 0, state: 'idle' },
      { name: 'Vega', col: GROUP_COLOURS[1] ?? 0x8fd3ff, cx: -250, cy: -300, at: -1, tx: 0, ty: 0, state: 'idle' },
    ];
    sparks = [];
    [34, 26].forEach((n, gi) => {
      const g = groups[gi] as Group;
      for (let i = 0; i < n; i++) sparks.push(mkSpark(gi, g.cx + (Math.random() - 0.5) * 40, g.cy + (Math.random() - 0.5) * 40, i));
    });
    const home = planets[0] as Planet;
    for (let i = 0; i < opt.guards; i++) sparks.push(mkSpark(-1, home.x, home.y - home.r - 20, i, 'guard'));
    for (let i = 0; i < 4; i++) {
      const s = mkSpark(-1, home.x, home.y, i, 'home');
      s.ang = (i / 4) * TAU;
      sparks.push(s);
    }
    shades = [];
    planets.forEach((p, i) => {
      if (p.owner === 'gloom') for (let k = 0; k < p.n0; k++) shades.push(mkShade(i));
    });
    puffList = [];
    freedWaves = [];
    parts = [];
    floaters = [];
    swarm = null;
    sel = -1;
    $('warnbar').classList.remove('on');
  }
  build();
  const alive = (u: Unit): boolean => !u.out;
  const fights = (h: Unit): boolean => !h.out && (!h.held || h.mode === 'turned');
  const liveShades = (pi: number): Unit[] => shades.filter((h) => h.p === pi && !h.out && !h.held);
  const groupSparks = (gi: number): Unit[] => sparks.filter((s) => s.g === gi && alive(s));
  const dist = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.hypot(a.x - b.x, a.y - b.y);
  const homeP = (): Planet => planets[0] as Planet;

  // ---------- Camera ----------
  let W = 0;
  let H = 0;
  let dockH = 190;
  let flight: { x0: number; y0: number; z0: number; x: number; y: number; z: number; t: number; dur: number } | null = null;
  const cam = { x: 0, y: 0, z: 0.4 };
  function resize(): void {
    W = display.size.cssWidth;
    H = display.size.cssHeight;
    dockH = $('dock').getBoundingClientRect().height + 10;
    document.documentElement.style.setProperty('--dock', dockH + 'px');
  }
  display.onResize(resize);
  const midY = (): number => (H - dockH) / 2 + 20;
  function fitAll(): void {
    cam.z = clamp(Math.min((W - 24) / 1180, (H - dockH - 80) / 1000), 0.22, 1.2);
    cam.x = 20;
    cam.y = 0;
  }
  const sx = (x: number): number => W / 2 + (x - cam.x) * cam.z;
  const sy = (y: number): number => midY() + (y - cam.y) * cam.z;
  const toScreen = (x: number, y: number): [number, number] => [sx(x), sy(y)];
  const toWorld = (px: number, py: number): { x: number; y: number } => ({ x: cam.x + (px - W / 2) / cam.z, y: cam.y + (py - midY()) / cam.z });
  function flyTo(x: number, y: number, z: number, dur = 1.3): void {
    flight = { x0: cam.x, y0: cam.y, z0: cam.z, x, y, z, t: 0, dur: reduced ? 0.01 : dur };
  }
  function zoomAt(f: number, px: number, py: number): void {
    const b = toWorld(px, py);
    cam.z = clamp(cam.z * f, 0.22, 4.4);
    const a = toWorld(px, py);
    cam.x += b.x - a.x;
    cam.y += b.y - a.y;
  }
  const fitZ = (span: number): number => clamp(Math.min((W - 30) / span, (H - dockH - 120) / span), 0.3, 2.2);

  // ---------- The fight ----------
  function puff(u: Unit): void {
    const kind = u.side === 0 ? 'spark' : u.held ? 'held' : 'shade';
    puffList.push({ x: u.x, y: u.y, t0: now, r: u.side === 0 ? 8 : 9, kind, seed: u.id });
  }
  function goOut(u: Unit): void {
    if (u.out) return;
    u.out = now;
    u.foe = null;
    puff(u);
    for (const v of u.side === 0 ? shades : sparks) if (v.foe === u) v.foe = null;
  }
  function free(pi: number): void {
    const p = planets[pi] as Planet;
    p.owner = p.kind === 'held' ? 'free' : 'empty';
    p.attacking = false;
    for (const s of sparks) if (s.tp === pi) {
      s.role = '';
      s.tp = -1;
    }
    freedWaves.push({ x: p.x, y: p.y, r: p.r, t0: now, seed: pi * 7 + Math.floor(now) });
    floaters.push({ x: p.x, y: p.y - p.r - 26, text: 'Freed', col: GOLD, t0: now + 0.3 });
    if (p.kind === 'held') {
      hint('The Held wait · tap the planet');
      setTimeout(() => {
        if (!pilotOn && planets[pi] === p) openCard(pi);
      }, 1800);
    } else hint('Empty now · tap it to settle');
  }
  function takeHome(): void {
    const p = homeP();
    p.owner = 'gloom';
    p.kind = 'shades';
    const left = shades.filter((h) => !h.out && !h.held && (h.mode === 'raid' || h.mode === 'swarm'));
    for (const h of left) {
      h.mode = 'hold';
      h.p = 0;
      h.foe = null;
      h.rad = Math.random();
      h.ang = Math.atan2(h.y - p.y, h.x - p.x);
    }
    p.n0 = Math.max(1, left.length);
    swarm = null;
    $('warnbar').classList.remove('on');
    toast('Home is taken. The crystals set in it are lost.');
    hint('Take it back: tap Home');
  }

  // ---------- Simulation ----------
  let failToast = 0;
  function steer(o: Unit, tx: number, ty: number, K: number, D: number, max: number, seek: boolean, dt: number): void {
    if (seek) {
      const dx = tx - o.x;
      const dy = ty - o.y;
      const d = Math.hypot(dx, dy) || 1;
      const want = Math.min(max, 10 + d * 4);
      const k = Math.min(1, 6 * dt);
      o.vx += ((dx / d) * want - o.vx) * k;
      o.vy += ((dy / d) * want - o.vy) * k;
    } else {
      o.vx += ((tx - o.x) * K - o.vx * D) * dt;
      o.vy += ((ty - o.y) * K - o.vy * D) * dt;
      const v = Math.hypot(o.vx, o.vy);
      if (v > max) {
        o.vx *= max / v;
        o.vy *= max / v;
      }
    }
    o.x += o.vx * dt;
    o.y += o.vy * dt;
  }
  function nearest(list: Unit[], x: number, y: number, reach: number, ok: (u: Unit) => boolean): Unit | null {
    let best: Unit | null = null;
    let bd = reach;
    for (const u of list) {
      if (u.out || !ok(u)) continue;
      const d = Math.hypot(u.x - x, u.y - y);
      if (d < bd) {
        bd = d;
        best = u;
      }
    }
    return best;
  }
  /** The best foe for `u` within reach: near, and not already outnumbered by others. */
  function pick(u: Unit, list: Unit[], reach: number, ok: (v: Unit) => boolean): Unit | null {
    let best: Unit | null = null;
    let bs = Infinity;
    for (const v of list) {
      if (v.out || !ok(v)) continue;
      const d = dist(u, v);
      if (d > reach) continue;
      const score = d + 16 * v.n;
      if (score < bs) {
        bs = score;
        best = v;
      }
    }
    return best;
  }
  const going = (s: Unit): boolean => s.g >= 0 && (groups[s.g] as Group).state === 'going';

  function update(dt: number): void {
    now += dt;
    const home = homeP();
    // Groups.
    for (const g of groups) {
      if (g.state !== 'going') continue;
      const at = planets[g.at];
      const tx = at ? at.x : g.tx;
      const ty = at ? at.y : g.ty;
      const dx = tx - g.cx;
      const dy = ty - g.cy;
      const d = Math.hypot(dx, dy);
      if (d < (at ? at.r + 70 : 6)) {
        g.state = at ? 'orbit' : 'idle';
        continue;
      }
      const v = Math.min(d, SAFE * dt);
      g.cx += (dx / d) * v;
      g.cy += (dy / d) * v;
    }
    for (const g of groups) if (g.state === 'orbit') {
      const p = planets[g.at] as Planet;
      g.cx = p.x;
      g.cy = p.y;
    }
    // Sparks.
    for (const s of sparks) {
      if (s.out) continue;
      const g = groups[s.g];
      const away = going(s);
      let tx: number | undefined;
      let ty = 0;
      let K = 6;
      let D = 4.6;
      let max = 230;
      let seek = false;
      if (s.foe && !away) {
        const a = s.ang + now * 0.9 * s.dir;
        tx = s.foe.x + Math.cos(a) * HOVER;
        ty = s.foe.y + Math.sin(a) * HOVER;
        seek = true;
        max = CHASE;
      } else if (s.role === 'attack' && !away) {
        const h = pick(s, shades, Infinity, (v) => v.p === s.tp && !v.held);
        if (h) {
          tx = h.x;
          ty = h.y;
          seek = true;
          max = CHASE;
        } else {
          s.role = '';
          s.tp = -1;
        }
      }
      if (tx === undefined) {
        if (s.role === 'home') {
          const a = s.ang + now * 0.15;
          tx = home.x + Math.cos(a) * home.r * 0.78;
          ty = home.y + Math.sin(a) * home.r * 0.78;
          K = 10;
          D = 6;
        } else if (s.role === 'guard') {
          const a = s.ang + now * 0.4;
          tx = home.x + Math.cos(a) * (home.r + 22);
          ty = home.y + Math.sin(a) * (home.r + 22);
        } else if (g) {
          if (g.state === 'orbit') {
            const p = planets[g.at] as Planet;
            const a = s.ang + now * 0.3 * s.sp;
            const rr = p.r + 42 + (s.i % 7) * 5;
            tx = p.x + Math.cos(a) * rr;
            ty = p.y + Math.sin(a) * rr;
          } else {
            const a = s.ang + now * 0.45 * s.sp;
            const rr = 6 + Math.sqrt(s.i) * 6.5 + 3 * Math.sin(now * 1.3 + s.ph);
            tx = g.cx + Math.cos(a) * rr;
            ty = g.cy + Math.sin(a) * rr;
            if (g.state === 'going') {
              K = 9;
              D = 5;
            }
          }
        } else {
          tx = s.x;
          ty = s.y;
        }
      }
      steer(s, tx, ty, K, D, max, seek, dt);
    }
    // The swarm coming for Home.
    if (swarm) {
      const dx = home.x - swarm.x;
      const dy = home.y - swarm.y;
      const d = Math.hypot(dx, dy);
      const stop = home.r + 170;
      if (d > stop) {
        const v = Math.min(d - stop, 60 * dt);
        swarm.x += (dx / d) * v;
        swarm.y += (dy / d) * v;
      }
      if (!swarm.warned && d < home.lr + 40) warn();
      if (swarm.warned) {
        swarm.t += dt;
        swarm.acc += 0.4 * (1 + opt.ramp * swarm.t) * dt;
        while (swarm.acc >= 1) {
          swarm.acc -= 1;
          const h = shades.find((q) => q.mode === 'swarm' && !q.out);
          if (h) h.mode = 'raid';
        }
      }
      if (!shades.some((h) => !h.out && (h.mode === 'swarm' || h.mode === 'raid'))) {
        swarm = null;
        $('warnbar').classList.remove('on');
        if (home.owner === 'you') {
          toast('Home held');
          hint('');
        }
      }
    }
    // Shades.
    for (const h of shades) {
      if (h.out) continue;
      let tx: number | undefined;
      let ty = 0;
      let K = 8;
      let D = 5;
      let max = SHADE_SPEED;
      let seek = false;
      if (h.foe) {
        const a = h.ang + now * 0.9 * h.dir;
        tx = h.foe.x + Math.cos(a) * HOVER;
        ty = h.foe.y + Math.sin(a) * HOVER;
        seek = true;
      } else if (h.held) {
        const p = planets[h.p] as Planet;
        if (h.mode === 'turned' && now - h.t0 < 8) {
          const s = nearest(sparks, h.x, h.y, 220, (q) => q.g >= 0 || q.role === 'guard');
          if (s) {
            tx = s.x;
            ty = s.y;
            seek = true;
          } else h.mode = 'back';
        } else h.mode = 'back';
        if (h.mode === 'back') {
          tx = p.x;
          ty = p.y;
          K = 6;
          if (dist(h, p) < p.r * 0.7) h.out = now;
        }
      } else if (h.mode === 'swarm' && swarm) {
        const a = h.ang + now * 0.5 * h.dir;
        const rr = 14 + h.rad * 70;
        tx = swarm.x + Math.cos(a) * rr;
        ty = swarm.y + Math.sin(a) * rr;
        K = 5;
        max = 140;
      } else if (h.mode === 'raid') {
        const s = nearest(sparks, h.x, h.y, 160, () => true);
        if (s) {
          tx = s.x;
          ty = s.y;
        } else {
          tx = home.x;
          ty = home.y;
        }
        seek = true;
        if (home.owner === 'you' && dist(h, home) < home.r + 4) {
          const defended = sparks.some(
            (q) => !q.out && dist(q, home) < home.r + 90 && (q.role === 'home' || q.role === 'guard' || (q.g >= 0 && (groups[q.g] as Group).at === 0)),
          );
          if (!defended) {
            takeHome();
            break;
          }
        }
      } else if (h.p >= 0) {
        const p = planets[h.p] as Planet;
        if (h.mode === 'meet') {
          const s = dist(h, p) < p.r + 170 ? nearest(sparks, h.x, h.y, 150, (q) => dist(q, p) < p.r + 160) : null;
          if (s) {
            tx = s.x;
            ty = s.y;
            seek = true;
          } else h.mode = 'hold';
        } else {
          // Rest in the smoke; rise to meet a spark that comes close.
          const s = nearest(sparks, h.x, h.y, p.r + 80, () => true);
          if (s && (dist(s, h) < 50 || Math.random() < dt * 0.7)) h.mode = 'meet';
        }
        if (h.mode === 'hold') {
          const a = h.ang + now * (0.15 + 0.2 * h.rad) * h.dir;
          const rr = p.r * (0.2 + 0.75 * h.rad);
          tx = p.x + Math.cos(a) * rr;
          ty = p.y + Math.sin(a) * rr;
          K = 4;
          D = 4;
          max = 60;
        }
      }
      if (tx === undefined) continue;
      steer(h, tx, ty, K, D, max, seek, dt);
    }
    // Room: those fighting or chasing ease apart from their own side, so a fight is pairs, not a clump.
    for (const list of [sparks, shades]) {
      for (let a = 0; a < list.length; a++) {
        const u = list[a] as Unit;
        if (u.out || !(u.foe || u.mode === 'meet' || u.mode === 'raid' || u.role === 'attack')) continue;
        for (let b = a + 1; b < list.length; b++) {
          const v = list[b] as Unit;
          if (v.out) continue;
          const dx = v.x - u.x;
          const dy = v.y - u.y;
          if (Math.abs(dx) > ROOM || Math.abs(dy) > ROOM) continue;
          const d = Math.hypot(dx, dy) || 0.01;
          if (d >= ROOM) continue;
          const push = ((ROOM - d) / d) * 0.5 * Math.min(1, dt * 8);
          u.x -= dx * push;
          u.y -= dy * push;
          v.x += dx * push;
          v.y += dy * push;
        }
      }
    }
    // Locks: who drains whom.
    for (const u of sparks) u.n = 0;
    for (const u of shades) u.n = 0;
    for (const list of [sparks, shades]) {
      for (const u of list) {
        if (u.out || !u.foe) continue;
        if (u.foe.out || dist(u, u.foe) > BREAK) u.foe = null;
        else u.foe.n++;
      }
    }
    for (const s of sparks) {
      if (s.out || s.foe || going(s)) continue;
      const h = pick(s, shades, ENGAGE, (v) => fights(v) && v.mode !== 'swarm');
      if (h) {
        s.foe = h;
        h.n++;
        if (h.mode === 'hold') h.mode = 'meet';
      }
    }
    for (const h of shades) {
      if (!fights(h) || h.foe || h.mode === 'swarm') continue;
      const s = pick(h, sparks, ENGAGE, () => true);
      if (s) {
        h.foe = s;
        s.n++;
        if (h.mode === 'hold') h.mode = 'meet';
      }
    }
    for (const s of sparks) if (!s.out && s.foe) s.foe.hp -= opt.drain * opt.worth * dt;
    for (const h of shades) if (!h.out && h.foe) h.foe.hp -= opt.drain * (h.held ? 0.6 : 1) * dt;
    for (const u of sparks) if (!u.out && u.hp <= 0) goOut(u);
    for (const u of shades) if (!u.out && u.hp <= 0) goOut(u);
    for (const u of sparks) u.shown += (u.hp - u.shown) * Math.min(1, dt * 5);
    for (const u of shades) u.shown += (u.hp - u.shown) * Math.min(1, dt * 5);
    sparks = sparks.filter((u) => !u.out);
    shades = shades.filter((u) => !u.out);
    // Planets freed, attacks spent, the Held's choices playing out, the smoke thinning.
    planets.forEach((p, i) => {
      if (p.owner === 'gloom' && !liveShades(i).length && !(i === 0 && swarm)) free(i);
      const want = p.owner === 'gloom' ? clamp(liveShades(i).length / Math.max(1, p.n0), 0.25, 1) : 0;
      p.cover += (want - p.cover) * Math.min(1, dt * (want ? 1.2 : 0.8));
      if (p.attacking && !sparks.some((s) => s.tp === i) && liveShades(i).length && now > failToast) {
        p.attacking = false;
        failToast = now + 3;
        toast('Your attackers are spent. The shadow holds.');
      }
      if (p.taking && p.held > 0 && now - p.taking > 0.25) {
        p.taking = now;
        p.held--;
        const a = (p.held / p.held0) * TAU + now * 0.05;
        puffList.push({ x: p.x + Math.cos(a) * p.r * 0.72, y: p.y + Math.sin(a) * p.r * 0.72, t0: now, r: 18, kind: 'held', seed: p.held + 900 });
        if (!p.held) joinBound(i);
      }
      if (p.left && p.hb < 0.42) p.hb += dt * 0.01;
    });
    puffList = puffList.filter((q) => now - q.t0 < PUFF_LIFE);
    freedWaves = freedWaves.filter((w) => now - w.t0 < tuning.wave.time);
    parts = parts.filter((q) => now - q.t0 < q.life);
    floaters = floaters.filter((l) => now - l.t0 < 2.4);
  }
  function joinBound(pi: number): void {
    const p = planets[pi] as Planet;
    p.taking = 0;
    p.owner = 'you';
    p.mood = '';
    const gi = groups.findIndex((g) => g.state === 'orbit' && g.at === pi);
    const to = gi >= 0 ? gi : 0;
    const n = Math.max(1, Math.round(p.held0 * 0.3));
    const base = sparks.filter((s) => s.g === to).length;
    for (let k = 0; k < n; k++) {
      const s = mkSpark(to, p.x, p.y, base + k);
      s.hp = s.shown = 50;
      s.bound = true;
      sparks.push(s);
    }
    toast(`The planet is yours. ${cap(word(n))} join you, Bound.`);
    hint('');
    if (cardAt === pi) renderCard();
  }

  // ---------- Drawing ----------
  const T = (): number => (reduced ? 0 : now);
  const textStyle = { fontFamily: 'Figtree, system-ui, sans-serif', fontSize: 13, fontWeight: '600' as const, fill: 0xffffff };
  const groupText = [0, 1].map(() => new Text({ text: '', style: textStyle, anchor: 0.5, resolution: 2 }));
  const homeText = new Text({ text: 'Home', style: textStyle, anchor: 0.5, resolution: 2 });
  const floatText: Text[] = [];
  labels.addChild(...groupText, homeText);

  /** A spark's size on screen at this zoom (the play scene's Sharp look, ~60 in a flock). */
  const sparkHalf = (z: number): number => 8.7 * Math.max(z, 2.6 / 4.4);

  function drawSpark(s: Unit, z: number): void {
    const lit = clamp(s.shown / 100, 0, 1);
    const sizeBy = lightSize(lit, 0.4);
    const dimBy = lightDim(lit, 0.68);
    const size = sparkHalf(z) * 0.9;
    const col = s.g >= 0 ? (groups[s.g] as Group).col : GOLD;
    const X = sx(s.x);
    const Y = sy(s.y);
    const g = P.glow.get();
    g.position.set(X, Y);
    g.width = g.height = size * 1.8 * sizeBy;
    g.tint = col;
    g.alpha = 0.32 * lit + 0.08;
    const d = P.dot.get();
    d.position.set(X, Y);
    d.width = d.height = Math.max(0.9, size * 0.3) * sizeBy * 2;
    d.tint = s.bound ? 0xffb08a : col;
    d.alpha = 0.6 * dimBy + 0.3;
  }
  function drawShade(h: Unit, z: number): void {
    const X = sx(h.x);
    const Y = sy(h.y);
    const t = T();
    if (h.held) {
      // A Held spark that turned on you: lilac, no dark round it.
      const d = P.core.get();
      d.position.set(X, Y);
      d.width = d.height = Math.max(1.8, sparkHalf(z) * 0.55);
      d.tint = 0xd8c6ee;
      d.alpha = 0.9;
      return;
    }
    const lit = clamp(h.shown / Math.max(10, opt.dark), 0, 1);
    const sizeBy = lightSize(lit, 0.4);
    const size = sparkHalf(z) * 0.9 * opt.size;
    const resting = h.mode === 'hold';
    const flick = 0.75 + 0.25 * Math.sin(t * 7 + h.ph * 3) * Math.sin(t * 3.1 + h.ph);
    if (resting) {
      // In the smoke: only its core glints.
      const c = P.core.get();
      c.position.set(X, Y);
      c.width = c.height = Math.max(1.4, size * 0.45) * sizeBy;
      c.tint = 0x9d7bff;
      c.alpha = (0.35 + 0.25 * Math.sin(t * 1.7 + h.ph * 5)) * opt.violet;
      return;
    }
    const style = opt.shade;
    // A faint violet fringe just past the blackness, so it shows against dark space.
    const fr = P.fringe.get();
    fr.position.set(X, Y);
    fr.width = fr.height = size * (style === 'eclipse' ? 3.9 : 3.5) * sizeBy;
    fr.tint = 0x5a3aa8;
    fr.alpha = 0.22 * opt.black;
    const halo = P.halo.get();
    halo.position.set(X, Y);
    halo.width = halo.height = size * (style === 'eclipse' ? 3.2 : 2.8) * sizeBy;
    halo.tint = 0x000000;
    halo.alpha = opt.black;
    if (style === 'ember') {
      // A trail of dark smoke behind it as it moves.
      for (let k = 1; k <= 3; k++) {
        const tr = P.halo.get();
        tr.position.set(X - h.vx * 0.05 * k * z, Y - h.vy * 0.05 * k * z);
        tr.width = tr.height = size * (2.6 - k * 0.4) * sizeBy;
        tr.tint = 0x000000;
        tr.alpha = opt.black * (0.55 - k * 0.12);
      }
    }
    const gl = P.sglow.get();
    gl.position.set(X, Y);
    if (style === 'eclipse') {
      // A black core with a violet corona: a spark turned inside out.
      gl.width = gl.height = size * 2.1 * sizeBy;
      gl.tint = 0x8a62ff;
      gl.alpha = 0.75 * lit + 0.15;
      const ink = P.ink.get();
      ink.position.set(X, Y);
      ink.width = ink.height = Math.max(2.2, size * 0.95) * sizeBy;
      ink.tint = 0x000000;
      ink.alpha = 1;
      return;
    }
    gl.width = gl.height = size * 1.7 * sizeBy;
    gl.tint = 0x7448ff;
    gl.alpha = (0.3 * lit + 0.1) * (style === 'ember' ? flick : 1);
    const c = P.core.get();
    c.position.set(X, Y);
    c.width = c.height = Math.max(0.9, size * 0.3) * sizeBy * (style === 'ember' ? 1.5 : 1.8);
    c.tint = style === 'ember' ? 0xa266ff : 0x9a72ff;
    c.alpha = (0.5 + 0.4 * lit) * (style === 'ember' ? flick : 1);
  }

  /** The electricity between two locked units: `a` the spark's end, `b` the shade's. */
  function drawZap(a: Unit, b: Unit, seed: number, z: number): void {
    const ax = sx(a.x);
    const ay = sy(a.y);
    const bx = sx(b.x);
    const by = sy(b.y);
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy);
    if (len < 1) return;
    const nx = -dy / len;
    const ny = dx / len;
    const w = clamp(z, 0.6, 1.5) * opt.zapK;
    const t = T();
    const bucket = reduced ? 0 : Math.floor(t * 16);
    const flick = 0.55 + 0.45 * hash(seed, bucket, 99);
    const warm = a.side === 0 && a.g >= 0 ? (groups[a.g] as Group).col : GOLD;
    const coldEnd = b.held ? 0xe2d6f0 : 0xc9b2ff;
    const at = (k: number, off: number): [number, number] => [ax + dx * k + nx * off, ay + dy * k + ny * off];
    if (opt.zap === 'lightning') {
      const segs = clamp(Math.round(len / 7), 3, 9);
      const amp = Math.min(6, len * 0.18) * w;
      const pts: [number, number][] = [];
      for (let i = 0; i <= segs; i++) {
        const off = i === 0 || i === segs ? 0 : (hash(seed, bucket, i) - 0.5) * 2 * amp;
        pts.push(at(i / segs, off));
      }
      const path = (from: number, to: number): Graphics => {
        const p0 = pts[from] as [number, number];
        zap.moveTo(p0[0], p0[1]);
        for (let i = from + 1; i <= to; i++) {
          const p = pts[i] as [number, number];
          zap.lineTo(p[0], p[1]);
        }
        return zap;
      };
      path(0, segs).stroke({ width: 4 * w, color: 0x7f5cff, alpha: 0.16 * flick });
      const mid = Math.floor(segs / 2);
      path(0, mid).stroke({ width: 1.1 * w, color: warm, alpha: 0.75 * flick });
      path(mid, segs).stroke({ width: 1.1 * w, color: coldEnd, alpha: 0.75 * flick });
      // A fork now and then.
      if (hash(seed, bucket, 50) > 0.55) {
        const k = 1 + Math.floor(hash(seed, bucket, 51) * (segs - 1));
        const p = pts[k] as [number, number];
        const side = hash(seed, bucket, 52) > 0.5 ? 1 : -1;
        zap
          .moveTo(p[0], p[1])
          .lineTo(p[0] + (dx / len) * 5 * w + nx * side * 6 * w, p[1] + (dy / len) * 5 * w + ny * side * 6 * w)
          .stroke({ width: 1 * w, color: 0xe6dcff, alpha: 0.6 * flick });
      }
    } else if (opt.zap === 'filament') {
      const bend = Math.sin(t * 3 + seed) * len * 0.25;
      const [cx, cy] = at(0.5, bend);
      zap.moveTo(ax, ay).quadraticCurveTo(cx, cy, bx, by).stroke({ width: 3.5 * w, color: 0x7f5cff, alpha: 0.18 });
      zap.moveTo(ax, ay).quadraticCurveTo(cx, cy, bx, by).stroke({ width: 1 * w, color: 0xe2d6ff, alpha: 0.55 });
      const onCurve = (k: number): [number, number] => {
        const u = 1 - k;
        return [u * u * ax + 2 * u * k * cx + k * k * bx, u * u * ay + 2 * u * k * cy + k * k * by];
      };
      // Light flows both ways: the spark's to the shade, the shade's dark to the spark.
      for (let i = 0; i < 3; i++) {
        const k = (t * 0.9 + i / 3 + hash(seed, 0, i) * 0.1) % 1;
        const [px, py] = onCurve(k);
        zap.circle(px, py, 1.7 * w).fill({ color: warm, alpha: 0.9 * Math.sin(k * Math.PI) });
        const [qx, qy] = onCurve(1 - k);
        zap.circle(qx, qy, 1.5 * w).fill({ color: 0xb08cff, alpha: 0.8 * Math.sin(k * Math.PI) });
      }
    } else {
      // Crackle: short broken arcs flicking on and off along the way.
      for (let i = 0; i < 4; i++) {
        if (hash(seed, bucket, i * 7) < 0.4) continue;
        const c = hash(seed, bucket, i * 7 + 1);
        const span = 0.12 + 0.1 * hash(seed, bucket, i * 7 + 2);
        const k0 = clamp(c - span, 0, 1);
        const k1 = clamp(c + span, 0, 1);
        const amp = Math.min(6, len * 0.2) * w;
        const [p0x, p0y] = at(k0, (hash(seed, bucket, i * 7 + 3) - 0.5) * amp);
        const [p1x, p1y] = at((k0 + k1) / 2, (hash(seed, bucket, i * 7 + 4) - 0.5) * 2 * amp);
        const [p2x, p2y] = at(k1, (hash(seed, bucket, i * 7 + 5) - 0.5) * amp);
        const col = c < 0.5 ? warm : coldEnd;
        zap.moveTo(p0x, p0y).lineTo(p1x, p1y).lineTo(p2x, p2y).stroke({ width: 1.2 * w, color: col, alpha: 0.85 * flick });
      }
      zap.moveTo(ax, ay).lineTo(bx, by).stroke({ width: 3 * w, color: 0x7f5cff, alpha: 0.12 });
    }
    // Where it touches each: a small glow.
    zap.circle(ax, ay, 3.2 * w).fill({ color: warm, alpha: 0.28 * flick });
    zap.circle(bx, by, 3.2 * w).fill({ color: 0x9d7bff, alpha: 0.32 * flick });
  }

  function drawWarning(home: Planet, z: number): void {
    edgeGlow.visible = false;
    if (!swarm || !swarm.warned || home.owner !== 'you' || opt.warn === 'line') return;
    const X = sx(home.x);
    const Y = sy(home.y);
    const LR = home.lr * z;
    const t = T();
    const pulse = 0.55 + 0.45 * Math.sin(t * 5);
    const sa = Math.atan2(swarm.y - home.y, swarm.x - home.x);
    if (opt.warn === 'edge') {
      marks.arc(X, Y, LR, sa - 0.6, sa + 0.6).stroke({ width: 3, color: VIO, alpha: 0.65 * pulse });
    } else {
      const fl = Math.random() < 0.15 && !reduced ? 0.3 : pulse;
      marks.circle(X, Y, LR).stroke({ width: 2.2, color: VIO, alpha: 0.25 + 0.5 * fl });
    }
    const on = X > 20 && X < W - 20 && Y > 20 && Y < H - dockH - 10;
    if (on) return;
    const cx = W / 2;
    const cy = (H - dockH) / 2;
    const a = Math.atan2(Y - cy, X - cx);
    const k = Math.min(Math.abs((W / 2 - 14) / Math.cos(a)), Math.abs(((H - dockH) / 2 - 14) / Math.sin(a)));
    const ex = cx + Math.cos(a) * k;
    const ey = cy + Math.sin(a) * k;
    if (opt.warn === 'edge') {
      edgeGlow.visible = true;
      edgeGlow.position.set(ex, ey);
      edgeGlow.width = edgeGlow.height = 200;
      edgeGlow.alpha = 0.5 * pulse;
    } else {
      const c = Math.cos(a);
      const s = Math.sin(a);
      const pt = (px: number, py: number): [number, number] => [ex + px * c - py * s, ey + px * s + py * c];
      marks
        .poly([...pt(8, 0), ...pt(-6, -7), ...pt(-3, 0), ...pt(-6, 7)])
        .fill({ color: VIO, alpha: 0.6 + 0.4 * pulse });
    }
  }

  function draw(dt: number): void {
    const z = cam.z;
    const t = T();
    fx.begin(cam.x, cam.y, z, W, H, dt);
    for (const p of Object.values(P)) p.end();
    outlines.clear();
    zap.clear();
    marks.clear();
    const home = homeP();
    // Home's light, then the planets.
    if (home.owner === 'you') {
      const zs = P.zone.get();
      zs.position.set(sx(home.x), sy(home.y));
      zs.width = zs.height = home.lr * z * 2.2;
      zs.alpha = 0.08;
      outlines.circle(sx(home.x), sy(home.y), home.lr * z).stroke({ width: 1, color: GOLD, alpha: 0.1 });
    }
    smoke.begin();
    planets.forEach((p, i) => {
      const X = sx(p.x);
      const Y = sy(p.y);
      const R = p.r * z;
      if (p.owner === 'you') {
        const hg = P.homeGlow.get();
        hg.position.set(X, Y);
        hg.width = hg.height = R * 2 * 1.4;
        hg.alpha = 0.3;
      }
      const b = P.body.get();
      b.texture = i === 0 ? planetTex.home : i === 1 ? planetTex.a : planetTex.b;
      b.position.set(X, Y);
      b.width = b.height = R * 2;
      b.alpha = 1;
      const rim = p.owner === 'you' ? [GOLD, 1.6, 0.6] : p.owner === 'gloom' ? [VIO, 1.2, 0.25] : p.owner === 'empty' ? [0x8f8ca8, 1.2, 0.5] : [p.mood === 'friend' ? 0xffe3b0 : HELD_COL, 1.2, 0.6];
      outlines.circle(X, Y, R).stroke({ width: rim[1] as number, color: rim[0] as number, alpha: rim[2] as number });
      if (p.cover > 0.002) smoke.draw(X, Y, R, p.cover, { time: t, seed: i * 3.1 + 1, style: opt.smoke, dark: opt.murk, violet: opt.violet });
      // The Held: dim lilac sparks on the planet, faint under the smoke.
      for (let k = 0; k < p.held; k++) {
        const a = (k / Math.max(1, p.held0)) * TAU + t * 0.05;
        const tremble = p.owner === 'gloom' ? Math.sin(t * 9 + k) * 0.6 : 0;
        const d = P.held.get();
        d.position.set(X + Math.cos(a) * R * 0.72 + tremble, Y + Math.sin(a) * R * 0.72);
        const warmth = p.mood === 'friend' ? 0xffe3b0 : p.mood === 'wary' ? 0xd8c6c8 : HELD_COL;
        d.tint = warmth;
        d.width = d.height = Math.max(1.6, sparkHalf(z) * 0.45) * (0.6 + 0.4 * p.hb);
        d.alpha = (p.owner === 'gloom' ? 0.35 : 1) * (0.25 + 0.75 * p.hb);
      }
      if (i === 0 && p.owner === 'you') {
        // The crystals set in Home.
        [0x7fe3ff, 0xff9b7a].forEach((c, k) => {
          const a = k * Math.PI - now * 0.12;
          outlines.circle(X + Math.cos(a) * R * 0.45, Y + Math.sin(a) * R * 0.45, Math.max(2, 3.6 * z)).fill({ color: c, alpha: 0.85 });
        });
      }
    });
    smoke.end();
    drawWarning(home, z);
    // Shades, sparks, and the electricity between those locked together.
    for (const h of shades) drawShade(h, z);
    for (const s of sparks) drawSpark(s, z);
    for (const s of sparks) if (s.foe) drawZap(s, s.foe, s.id * 31 + s.foe.id, z);
    for (const h of shades) if (h.foe && h.foe.foe !== h) drawZap(h.foe, h, h.id * 31 + h.foe.id, z);
    // Light given to the Held, flowing in.
    for (const q of parts) {
      const k = ease((now - q.t0) / q.life);
      const m = P.mote.get();
      m.position.set(sx(q.x + (q.to.x - q.x) * k), sy(q.y + (q.to.y - q.y) * k));
      m.width = m.height = 3.2;
      m.tint = q.col;
      m.alpha = 1 - k * 0.6;
    }
    puffs.draw(puffList, now, PUFF_LIFE, toScreen, z);
    waves.begin(dt);
    for (const w of freedWaves) {
      const k = (now - w.t0) / tuning.wave.time;
      waves.draw(sx(w.x), sy(w.y), (w.r + spread(tuning.wave, k) * 300) * z, k, z, w.seed);
    }
    waves.end();
    // Selection and names.
    groups.forEach((g, gi) => {
      const txt = groupText[gi] as Text;
      const n = groupSparks(gi).length;
      txt.visible = n > 0 && g.state !== 'orbit';
      if (!txt.visible) return;
      const X = sx(g.cx);
      const Y = sy(g.cy);
      const rr = 52 * Math.max(0.6, z);
      if (gi === sel) marks.circle(X, Y, rr).stroke({ width: 1.4, color: g.col, alpha: 0.8 });
      txt.text = g.name;
      txt.style.fill = g.col;
      txt.alpha = 0.75;
      txt.position.set(X, Y + rr + 10);
    });
    homeText.style.fill = home.owner === 'you' ? GOLD : VIO;
    homeText.alpha = 0.75;
    homeText.position.set(sx(home.x), sy(home.y) + home.r * z + 22);
    floaters.forEach((l, k) => {
      let txt = floatText[k];
      if (!txt) {
        txt = new Text({ text: '', style: { ...textStyle }, anchor: 0.5, resolution: 2 });
        floatText.push(txt);
        labels.addChild(txt);
      }
      const a = now - l.t0;
      txt.visible = a >= 0;
      txt.text = l.text;
      txt.style.fill = l.col;
      txt.alpha = a < 0.3 ? a / 0.3 : 1 - clamp((a - 1.4) / 0.8, 0, 1);
      txt.position.set(sx(l.x), sy(l.y) - a * 10);
    });
    for (let k = floaters.length; k < floatText.length; k++) (floatText[k] as Text).visible = false;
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

  // ---------- Touch ----------
  const pts = new Map<number, { x: number; y: number }>();
  let drag: { x: number; y: number; cx: number; cy: number } | null = null;
  let pinch: { d: number; z: number } | null = null;
  let moved = false;
  host.addEventListener('pointerdown', (e) => {
    host.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    flight = null;
    if (pts.size === 1) {
      drag = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y };
      moved = false;
    } else if (pts.size === 2) {
      const [a, b] = [...pts.values()] as [{ x: number; y: number }, { x: number; y: number }];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, z: cam.z };
      moved = true;
    }
  });
  host.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && pts.size >= 2) {
      const [a, b] = [...pts.values()] as [{ x: number; y: number }, { x: number; y: number }];
      zoomAt((pinch.z * Math.hypot(a.x - b.x, a.y - b.y)) / pinch.d / cam.z, (a.x + b.x) / 2, (a.y + b.y) / 2);
    } else if (drag) {
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      if (Math.hypot(dx, dy) > 8) moved = true;
      if (moved) {
        cam.x = drag.cx - dx / cam.z;
        cam.y = drag.cy - dy / cam.z;
      }
    }
  });
  const up = (e: PointerEvent): void => {
    if (!pts.has(e.pointerId)) return;
    if (!moved && pts.size === 1 && e.type === 'pointerup') tap(e.clientX, e.clientY);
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
  const goes = (gi: number): string => ((groups[gi] as Group).name === 'You' ? 'You go' : (groups[gi] as Group).name + ' goes');
  function sendTo(gi: number, x: number, y: number, at: number): void {
    const g = groups[gi] as Group;
    g.tx = x;
    g.ty = y;
    g.at = at;
    g.state = 'going';
    // Sending a group anywhere calls its attackers back to it.
    for (const s of sparks) if (s.g === gi) {
      s.role = '';
      s.tp = -1;
    }
  }
  function tap(px: number, py: number): void {
    const w = toWorld(px, py);
    const pad = 22 / cam.z;
    const pi = planets.findIndex((p) => Math.hypot(w.x - p.x, w.y - p.y) < p.r + pad);
    if (pi >= 0) {
      const p = planets[pi] as Planet;
      if (sel >= 0 && p.owner !== 'gloom') {
        sendTo(sel, 0, 0, pi);
        toast(`${goes(sel)} to ${pi === 0 ? 'guard Home' : 'orbit it'}`);
        sel = -1;
        return;
      }
      if (sel >= 0 && p.owner === 'gloom' && p.attacking) {
        // Reinforcements: straight in to help.
        const gi = sel;
        sendTo(gi, 0, 0, pi);
        for (const s of groupSparks(gi)) {
          s.role = 'attack';
          s.tp = pi;
        }
        toast(`${goes(gi)} to help`);
        sel = -1;
        return;
      }
      const pre = sel;
      sel = -1;
      openCard(pi, pre);
      return;
    }
    const gi = groups.findIndex((g, i) => groupSparks(i).length && g.state !== 'orbit' && Math.hypot(w.x - g.cx, w.y - g.cy) < 60 / Math.min(1, cam.z));
    const orb = groups.findIndex(
      (g, i) => groupSparks(i).length && g.state === 'orbit' && Math.abs(Math.hypot(w.x - g.cx, w.y - g.cy) - (planets[g.at] as Planet).r - 50) < 40,
    );
    const hit = gi >= 0 ? gi : orb;
    if (hit >= 0) {
      sel = sel === hit ? -1 : hit;
      closeCard();
      return;
    }
    if (sel >= 0) {
      sendTo(sel, w.x, w.y, -1);
      toast(`${goes(sel)} there`);
      sel = -1;
      return;
    }
    closeCard();
  }

  // ---------- Cards ----------
  let cardAt = -1;
  let giving = false;
  const card = { pick: new Set([0]), n: 0, give: 0 };
  const closeBtn = '<button data-close aria-label="Close">✕</button>';
  function closeCard(): void {
    $('pc').classList.remove('on');
    cardAt = -1;
    giving = false;
  }
  function openCard(pi: number, pre = -1): void {
    cardAt = pi;
    giving = false;
    card.pick = new Set(pre >= 0 ? [pre] : groups.map((_, i) => i).filter((i) => groupSparks(i).length && ((groups[i] as Group).at === pi || i === 0)));
    card.n = 0;
    renderCard();
    $('pc').classList.add('on');
    const p = planets[pi] as Planet;
    const want = H * 0.2;
    if (sy(p.y) > H * 0.32) flyTo(p.x, p.y - (want - midY()) / cam.z, cam.z, 0.6);
  }
  const shadowWord = (c: number): string => (c > 40 ? 'A deep shadow' : c > 20 ? 'A thick shadow' : c > 8 ? 'A shadow' : 'A thin shadow');
  const chosen = (): Unit[] => [...card.pick].flatMap((i) => groupSparks(i)).sort((a, b) => b.hp - a.hp);
  const nearLight = (p: Planet): Unit[] => sparks.filter((s) => s.g >= 0 && s.role === '' && dist(s, p) < p.r + 160);
  function duel(): string {
    const shadeT = opt.dark / Math.max(0.1, opt.drain * opt.worth);
    const sparkT = opt.light / Math.max(0.1, opt.drain);
    return shadeT <= sparkT
      ? `the shade goes out in ${shadeT.toFixed(1)} s; the spark keeps ${Math.round(opt.light - opt.drain * shadeT)} light`
      : `the spark goes out in ${sparkT.toFixed(1)} s`;
  }
  function renderCard(): void {
    const pi = cardAt;
    const p = planets[pi];
    if (!p) return;
    let html = '';
    if (p.owner === 'gloom') {
      const a = attackNumbers();
      html =
        `<div class="hd"><b><i style="background:${css(VIO)}"></i>${pi === 0 ? 'Home, taken' : 'Gloom planet'}</b>${closeBtn}</div><p class="sub" id="csub">${a.sub}</p>` +
        `<div class="pick" role="group" aria-label="Who goes">${groups
          .map((g, i) => {
            const k = groupSparks(i).length;
            return `<button data-pick="${i}" aria-pressed="${card.pick.has(i) && k > 0}" ${k ? '' : 'disabled'}><i style="background:${css(g.col)}"></i>${g.name} · ${k}</button>`;
          })
          .join('')}</div>` +
        (a.S
          ? `<div class="cnt"><input id="cn" type="range" min="1" max="${a.S}" value="${a.n}" aria-label="How many attack"><output id="cout"></output></div><div class="quick"><button data-q=".25">¼</button><button data-q=".5">½</button><button data-q=".75">¾</button><button data-q="1">All</button></div>` +
            `<div class="bal" aria-hidden="true"><i id="cbar" style="background:${css(GOLD)}"></i><i style="flex:1;background:#4a3590"></i></div><p class="verdict"><b id="cverd"></b><span>your light · their dark</span></p>` +
            `<button class="go" id="cgo" data-attack></button><p class="small" id="csmall"></p>`
          : '<p class="small">Pick who goes.</p>');
    } else if (p.owner === 'empty') {
      html = `<div class="hd"><b><i style="background:#8f8ca8"></i>Empty planet</b>${closeBtn}</div><p class="sub">Freed. Settle it from here, as you did Home.</p><button class="go" data-settle>Settle</button>`;
    } else if (p.owner === 'free') {
      const mood = p.mood === 'friend' ? 'They trust you' : p.mood === 'wary' ? 'They trust you a little' : p.left ? 'Free, and slowly brightening' : 'The Gloom is gone. What now?';
      html = `<div class="hd"><b><i style="background:${p.mood === 'friend' ? '#ffe3b0' : css(HELD_COL)}"></i>The Held</b>${closeBtn}</div><p class="sub">${p.held} sparks${p.hb < 0.5 ? ', dim' : ''} · ${mood}</p>`;
      if (!giving) {
        html +=
          `<div class="opts"><button data-take><b>Take it</b><small class="bad">Destroy them. The planet is yours and some join you, Bound. Their kin will remember.</small></button>` +
          `<button data-leave><b>Leave them</b><small>They stay free and dim. The Gloom may come back for them.</small></button>` +
          `<button data-giving><b>Give them light</b><small>They brighten with what you give. They may trust you, a little or a lot, or turn on you.</small></button></div>`;
      } else {
        const avail = Math.floor(nearLight(p).reduce((a, s) => a + Math.max(0, s.hp - 15), 0) / 10) * 10;
        if (!avail) html += '<p class="small">Bring a group to orbit them first: light is given from sparks nearby.</p><button class="go" data-back>Back</button>';
        else {
          if (!card.give || card.give > avail) card.give = Math.round(avail / 20) * 10 || 10;
          html +=
            `<div class="cnt"><input id="gv" type="range" min="10" max="${avail}" step="10" value="${card.give}" aria-label="How much light"><output>${card.give} light</output></div><div class="quick"><button data-g=".25">¼</button><button data-g=".5">½</button><button data-g=".75">¾</button><button data-g="1">All</button></div>` +
            `<button class="go" data-give>Give ${card.give} light</button><p class="small">From the sparks orbiting them, the fullest first. How they take it is built with trust (PH6); here the Reaction switch in More decides.</p>`;
        }
      }
    } else {
      const on = sparks.filter((s) => s.role === 'home').length;
      const guards = sparks.filter((s) => s.role === 'guard' || (s.g >= 0 && (groups[s.g] as Group).at === 0 && (groups[s.g] as Group).state === 'orbit')).length;
      html = `<div class="hd"><b><i style="background:${css(GOLD)}"></i>${pi === 0 ? 'Home' : 'Your planet'}</b>${closeBtn}</div><p class="sub">${on} on it · ${guards ? word(guards) + ' guard it' : 'no one guards it'}</p><p class="small">Tap a group, then this planet, to send it to guard. Shades that reach a planet with no sparks on it or near it take it.</p>`;
    }
    $('pc').innerHTML = html;
    if (p.owner === 'gloom') updAttack();
  }
  function attackNumbers(): { c: number; S: number; n: number; share: number; verdict: string; sub: string } {
    const pi = cardAt;
    const p = planets[pi] as Planet;
    const live = liveShades(pi);
    const c = live.length;
    const all = chosen();
    const S = all.length;
    if (!card.n || card.n > S) card.n = S;
    const n = card.n;
    const light = all.slice(0, n).reduce((a, s) => a + s.hp, 0) * opt.worth;
    const dark = live.reduce((a, h) => a + h.hp, 0);
    const r = light / Math.max(1, dark);
    const verdict = r >= 2.2 ? 'Enough, with light to spare' : r >= 1.5 ? 'Just enough' : r >= 1.1 ? 'Close: it may not be enough' : 'Not enough';
    return { c, S, n, share: clamp(light / (light + dark), 0.04, 0.96), verdict, sub: shadowWord(c) + (p.held ? ' · the Held live under it' : '') };
  }
  function updAttack(): void {
    const a = attackNumbers();
    const set = (id: string, t: string): void => {
      const e = document.getElementById(id);
      if (e) e.textContent = t;
    };
    set('csub', a.sub);
    set('cout', `${a.n} of ${a.S}`);
    set('cverd', a.verdict);
    set('cgo', `Attack with ${a.n}`);
    set('csmall', (a.n < a.S ? 'The rest stay in orbit and fight what comes out at them. ' : '') + 'Fights take time: send help, or pull back.');
    const bar = document.getElementById('cbar');
    if (bar) bar.style.width = a.share * 100 + '%';
  }
  function updGive(): void {
    const o = $('pc').querySelector('.cnt output');
    const b = $('pc').querySelector('[data-give]');
    if (o) o.textContent = card.give + ' light';
    if (b) b.textContent = `Give ${card.give} light`;
  }
  function attack(): void {
    const pi = cardAt;
    const p = planets[pi] as Planet;
    const all = chosen();
    if (!all.length) return;
    for (const gi of card.pick) if (groupSparks(gi).length) sendTo(gi, 0, 0, pi);
    for (const s of all.slice(0, card.n)) {
      s.role = 'attack';
      s.tp = pi;
    }
    p.attacking = true;
    closeCard();
    hint('');
    flyTo(p.x - 40, p.y, fitZ(p.r * 2 + 300));
  }
  function give(): void {
    const p = planets[cardAt] as Planet;
    let left = card.give;
    const near = nearLight(p).sort((a, b) => b.hp - a.hp);
    while (left > 0 && near.some((s) => s.hp > 15)) {
      for (const s of near) {
        if (left <= 0) break;
        if (s.hp <= 15) continue;
        const d = Math.min(5, s.hp - 15, left);
        s.hp -= d;
        left -= d;
      }
    }
    const given = card.give - left;
    for (const s of near.slice(0, 24)) parts.push({ x: s.x, y: s.y, to: p, t0: now + Math.random() * 0.4, life: 1.2, col: 0xfff1c8 });
    p.given += given;
    p.hb = Math.min(1, 0.15 + p.given / (p.held * 45));
    giving = false;
    renderCard();
    const pi = cardAt;
    setTimeout(() => react(pi), 1600);
  }
  function react(pi: number): void {
    const p = planets[pi] as Planet;
    if (p.owner !== 'free') return;
    if (opt.react === 'little') {
      p.mood = 'wary';
      toast('They trust you a little');
    } else if (opt.react === 'lot') {
      p.mood = 'friend';
      toast('They trust you');
    } else {
      const n = Math.ceil(p.held * 0.45);
      for (let k = 0; k < n; k++) {
        const a = (k / p.held0) * TAU;
        const h = unit(1, p.x + Math.cos(a) * p.r * 0.72, p.y + Math.sin(a) * p.r * 0.72, 30);
        h.p = pi;
        h.mode = 'turned';
        h.held = true;
        h.t0 = now;
        shades.push(h);
      }
      toast('They turned on you!');
      setTimeout(() => {
        if (planets[pi] === p && p.owner === 'free') {
          p.mood = 'wary';
          toast('They went back. In time, they may still side with you.');
          if (cardAt === pi) renderCard();
        }
      }, 8000);
    }
    if (cardAt === pi) renderCard();
  }
  document.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button') as HTMLButtonElement | null;
    if (!b || !b.closest('.card')) return;
    const p = planets[cardAt] as Planet;
    if (b.hasAttribute('data-close')) closeCard();
    else if (b.dataset['pick']) {
      const i = Number(b.dataset['pick']);
      if (card.pick.has(i)) card.pick.delete(i);
      else card.pick.add(i);
      card.n = 0;
      renderCard();
    } else if (b.dataset['q']) {
      card.n = Math.max(1, Math.round(chosen().length * Number(b.dataset['q'])));
      renderCard();
    } else if (b.hasAttribute('data-attack')) attack();
    else if (b.hasAttribute('data-settle')) toast('Settling works as built (UI-019)');
    else if (b.hasAttribute('data-take')) {
      p.taking = now;
      p.left = false;
      closeCard();
      hint('');
    } else if (b.hasAttribute('data-leave')) {
      p.left = true;
      toast('Left free. The Gloom may come back for them.');
      closeCard();
      hint('');
    } else if (b.hasAttribute('data-giving')) {
      giving = true;
      card.give = 0;
      renderCard();
    } else if (b.hasAttribute('data-back')) {
      giving = false;
      renderCard();
    } else if (b.dataset['g']) {
      const avail = Math.floor(nearLight(p).reduce((a, s) => a + Math.max(0, s.hp - 15), 0) / 10) * 10;
      card.give = Math.max(10, Math.round((avail * Number(b.dataset['g'])) / 10) * 10);
      renderCard();
    } else if (b.hasAttribute('data-give')) give();
  });
  $('pc').addEventListener('input', (e) => {
    const el = e.target as HTMLInputElement;
    if (el.id === 'cn') {
      card.n = Number(el.value);
      updAttack();
    }
    if (el.id === 'gv') {
      card.give = Number(el.value);
      updGive();
    }
  });
  for (const c of [$('pc'), $('more'), $('dock'), $('warnbar')]) for (const t of ['pointerdown', 'wheel']) c.addEventListener(t, (e) => e.stopPropagation());
  setInterval(() => {
    if (cardAt >= 0 && planets[cardAt]?.owner === 'gloom') updAttack();
  }, 700);

  // ---------- The swarm at Home ----------
  function raid(): void {
    const home = homeP();
    if (home.owner !== 'you') {
      toast('Home is taken: Reset first');
      return;
    }
    if (swarm) return;
    swarm = { x: home.x - 640, y: home.y - 340, t: 0, acc: 0, warned: false };
    for (let k = 0; k < opt.raid; k++) {
      const a = Math.random() * TAU;
      const h = unit(1, swarm.x + Math.cos(a) * 40, swarm.y + Math.sin(a) * 40, opt.dark);
      h.mode = 'swarm';
      shades.push(h);
    }
    hint('A swarm of shades is out there…');
  }
  function warn(): void {
    if (!swarm) return;
    swarm.warned = true;
    hint('');
    if (opt.warn === 'line') $('warnbar').classList.add('on');
  }
  $('warnGo').addEventListener('click', () => {
    const h = homeP();
    flyTo(h.x, h.y - 40, fitZ(h.lr * 2 + 80));
    $('warnbar').classList.remove('on');
  });

  // ---------- Mockup controls ----------
  let toastTimer = 0;
  function toast(text: string): void {
    const t = $('toast');
    t.textContent = text;
    t.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => t.classList.remove('on'), 2600);
  }
  function hint(text: string): void {
    const h = $('hint');
    if (text) h.textContent = text;
    h.style.opacity = text ? '1' : '0';
  }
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
      if (k === 'warn') $('warnbar').classList.toggle('on', v === 'line' && !!swarm && swarm.warned);
    }),
  );
  const pct = (v: number): string => Math.round(v * 100) + '%';
  const SL: Record<string, (v: number) => string> = {
    drain: (v) => v + '/s',
    dark: (v) => String(v),
    light: (v) => String(v),
    worth: (v) => '×' + v,
    nB: (v) => String(v),
    raid: (v) => String(v),
    guards: (v) => String(v),
    ramp: pct,
    size: (v) => '×' + v,
    black: pct,
    murk: pct,
    violet: pct,
    zapK: pct,
  };
  const ids: Record<string, string> = { zapK: 'zap' };
  const duelOut = (): void => {
    $('o-duel').textContent = duel();
  };
  for (const [k, f] of Object.entries(SL)) {
    const id = ids[k] ?? k;
    const s = $('s-' + id) as HTMLInputElement;
    const out = $('o-' + id);
    s.value = String(o[k]);
    out.textContent = f(Number(o[k]));
    s.addEventListener('input', () => {
      o[k] = Number(s.value);
      out.textContent = f(Number(o[k]));
      duelOut();
      if (cardAt >= 0) renderCard();
    });
  }
  duelOut();
  function reset(): void {
    stopPilot();
    build();
    closeCard();
    fitAll();
    hint('Tap a Gloom planet');
  }
  $('resetBtn').addEventListener('click', reset);
  $('raidBtn').addEventListener('click', () => {
    stopPilot();
    raid();
  });
  $('moreBtn').addEventListener('click', () => {
    const on = $('more').classList.toggle('on');
    $('moreBtn').setAttribute('aria-expanded', String(on));
  });

  // ---------- Show me ----------
  let pilotOn = false;
  let run = 0;
  const sleep = (ms: number, id: number): Promise<void> =>
    new Promise((res, rej) => setTimeout(() => (id === run && pilotOn ? res() : rej(new Error('stopped'))), ms));
  async function until(cond: () => boolean, maxMs: number, id: number): Promise<void> {
    for (let t = 0; t < maxMs && !cond(); t += 250) await sleep(250, id);
  }
  function stopPilot(): void {
    pilotOn = false;
    run++;
    $('pilot').setAttribute('aria-pressed', 'false');
  }
  async function autopilot(): Promise<void> {
    const id = ++run;
    pilotOn = true;
    $('pilot').setAttribute('aria-pressed', 'true');
    try {
      build();
      closeCard();
      $('more').classList.remove('on');
      fitAll();
      hint('');
      await sleep(1400, id);
      // 1. A small Gloom planet with only shades: close in on the fight.
      const p1 = planets[1] as Planet;
      openCard(1, 0);
      card.n = 10;
      renderCard();
      await sleep(2000, id);
      attack();
      await until(() => groups[0]?.state === 'orbit', 12000, id);
      flyTo(p1.x - 10, p1.y + 10, 1.5, 1.6);
      await until(() => p1.owner !== 'gloom', 60000, id);
      await sleep(2200, id);
      // 2. The large one, where the Held live: Vega alone is not enough, so You go to help.
      const p2 = planets[2] as Planet;
      flyTo(p2.x - 60, p2.y - 40, fitZ(700), 1.4);
      await sleep(1500, id);
      openCard(2, 1);
      card.n = 12;
      renderCard();
      await sleep(2400, id);
      attack();
      await until(() => groups[1]?.state === 'orbit', 15000, id);
      flyTo(p2.x, p2.y, 1.1, 1.4);
      await sleep(7000, id);
      if (p2.owner === 'gloom' && groupSparks(0).length) {
        sel = 0;
        await sleep(500, id);
        sendTo(0, 0, 0, 2);
        for (const s of groupSparks(0)) {
          s.role = 'attack';
          s.tp = 2;
        }
        sel = -1;
        toast('You go to help');
        flyTo(p2.x - 120, p2.y - 80, fitZ(560), 1.6);
        await until(() => groups[0]?.state === 'orbit', 15000, id);
        flyTo(p2.x, p2.y, 1, 1.2);
      }
      await until(() => p2.owner !== 'gloom', 90000, id);
      await sleep(2000, id);
      if (p2.owner === 'free') {
        if (!groups.some((g, i) => g.at === 2 && g.state === 'orbit' && groupSparks(i).length)) {
          const gi = groups.findIndex((_, i) => groupSparks(i).length);
          if (gi >= 0) sendTo(gi, 0, 0, 2);
          await sleep(2500, id);
        }
        flyTo(p2.x, p2.y, fitZ(500), 0.8);
        openCard(2);
        await sleep(2400, id);
        giving = true;
        card.give = 0;
        renderCard();
        await sleep(2000, id);
        if ($('pc').querySelector('[data-give]')) give();
        await sleep(6500, id);
        closeCard();
      }
      // 3. A swarm comes for Home.
      const h = homeP();
      flyTo(h.x - 140, h.y - 150, fitZ(h.lr * 2 + 420), 1.4);
      await sleep(1500, id);
      raid();
      await until(() => !!swarm && swarm.warned, 25000, id);
      await sleep(2600, id);
      const gi = groups.findIndex((_, i) => groupSparks(i).length);
      if (gi >= 0) {
        sendTo(gi, 0, 0, 0);
        toast(`${goes(gi)} to guard Home`);
      }
      await sleep(3500, id);
      flyTo(h.x - 90, h.y - 60, 1.1, 1.6);
      await until(() => !swarm, 60000, id);
      await sleep(2500, id);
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
  fitAll();
  syncSegs();
  requestAnimationFrame(loop);
  (window as unknown as { __ui022: unknown }).__ui022 = {
    opt,
    planets: () => planets,
    shades: () => shades,
    sparks: () => sparks,
    groups: () => groups,
    cam,
    autopilot: () => void autopilot(),
    raid,
    openCard,
    reset,
    now: () => now,
  };
}

void main();
