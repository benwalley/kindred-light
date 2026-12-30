/**
 * Mockup UI-024 rev 1: the fight (PH5.1, VIS-06, LGT-33, GLM-44, DEC-0136, DEC-0137). The second
 * piece UI-022 was split into, after the shades (UI-023, approved, DEC-0138); the smoke is next.
 * The owner after UI-022 rev 2: "Any time an attacking force gets close to a planet the defenders
 * should come out and fight rather than waiting to get attacked. Fights should take even longer
 * and be more obvious who's winning. So the defenders should stay closer to the planet for
 * instance."
 *
 * Drawn with the game's own pieces (display, Aurora sky, spark textures and sizes, home's ring,
 * the wave of energy) and UI-023's approved shades. The fight is the mockup's own small sim, the
 * same rules on both sides:
 *
 * - A planet's defenders (its ring, and any group guarding it) come out when enemy attackers come
 *   within `alert` of its surface, and hold a line `post` above it, spread across the side the
 *   attackers come from. They never chase; with no attackers near for a while they go back.
 * - Attackers each pick a defender (the least outnumbered, then the nearest) and stand just outside
 *   it. Within `ENGAGE` the two lock together and drain each other at `drain` light a second, until
 *   one runs out and goes out in a puff, or they are more than `BREAK` apart.
 * - Who is winning (any mix): Tug (on each bolt the two colours meet where the light left on each
 *   side puts them), Front (the defenders' line pushed in or out by how the fight goes), Arc (a thin
 *   arc round the planet, your light against theirs).
 *
 * Built by build.mjs into prototypes/fight-mockup.html.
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
import { createGloomSmoke, createPuffs, type Puff } from '../gloom/look';

const DEF = {
  zap: 'ribbon',
  pop: 'burst',
  smoke: 'faint',
  drain: 1.5,
  dark: 60,
  light: 80,
  post: 24,
  alert: 200,
  nG: 16,
  nYou: 20,
  nVega: 14,
  nHome: 16,
  nSwarm: 24,
  zapK: 0.4,
  /** Glitter thrown off where two beams meet: how many a second, per duel. */
  glit: 48,
  /** How long each of those lasts on average, s. */
  glitLife: 0.35,
};
type Opt = typeof DEF;
/** The owner chose Tug for who is winning (UI-024 rev 1); Front and Arc stay off. */
const SHOW = { tug: true, front: false, arc: false };

const $ = (id: string): HTMLElement => document.getElementById(id) as HTMLElement;
const TAU = Math.PI * 2;
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
const ease = (k: number): number => 1 - (1 - clamp(k, 0, 1)) ** 3;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const RING_GOLD = 0xffd27a;
const SPARK_CORE = 0xfff2d6;
const GOLD = 0xffd89a;
const VIO = 0xa98bff;
/** World px: lock within this; a lock breaks past this; attackers stand this far outside their foe. */
const ENGAGE = 48;
const BREAK = 80;
/** How far apart two duellists stand, so the beams between them read. */
const DUEL = 32;
/** How long a pop lasts, s. */
const POP_LIFE = 0.65;
/** Defenders along their line stand about this far apart, world px. */
/** The defenders' line (the owner: bunched on the attackers' side, a bit of a line): gap along it and between rows. */
const LINE_GAP = 12;
const ROW_GAP = 10;
const GROUP_SPEED = 120;
const ATTACK_SPEED = 80;
const PUFF_LIFE = 0.6;
/** UI-023 rev 2, approved (DEC-0138). */
const SHADE = { hue: 266, bright: 0.2, core: 0.55, ringCore: 1, soft: 0.85, dark: 2.5, black: 1, ringGap: 6, ringTurn: 0.34 };
function hash(a: number, b: number, c = 0): number {
  const h = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453;
  return h - Math.floor(h);
}
function hsl(h: number, s: number, l: number): number {
  const k = (n: number): number => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number): number => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return (Math.round(f(0) * 255) << 16) | (Math.round(f(8) * 255) << 8) | Math.round(f(4) * 255);
}
const SHADE_COL = hsl(SHADE.hue, 0.85, 0.32 + 0.38 * SHADE.bright);
const angDiff = (a: number, b: number): number => Math.atan2(Math.sin(a - b), Math.cos(a - b));

type Mode = 'ring' | 'guard' | 'post' | 'group' | 'attack';
interface Unit {
  side: 0 | 1;
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  hp0: number;
  shown: number;
  foe: Unit | null;
  /** The defender an attacker has picked to duel, before it is near enough to lock. */
  tgt: Unit | null;
  n: number;
  out: number;
  ph: number;
  mode: Mode;
  /** The planet it defends (ring, guard, post), or attacks (attack); -1 none. */
  p: number;
  /** Where it goes back to when the fight is over: its ring or guarding in orbit. */
  rest: 'ring' | 'guard';
  g: number;
  i: number;
}
interface Planet {
  name: string;
  x: number;
  y: number;
  r: number;
  side: 0 | 1 | -1;
  tex: Texture;
  /** When enemies were last near, and from which way. */
  seen: number;
  adir: number;
  shift: number;
  cover: number;
}
interface Group {
  name: string;
  side: 0 | 1;
  col: number;
  cx: number;
  cy: number;
  tx: number;
  ty: number;
  at: number;
  state: 'idle' | 'going' | 'there';
  hx: number;
  hy: number;
}

async function main(): Promise<void> {
  const host = $('game');
  const display = await createDisplay(host);
  const { renderer, stage } = display;
  const tuning = createTuning();
  const webgl = renderer.type === RendererType.WEBGL;
  const opt: Opt = { ...DEF };

  const sharpDot = sparkDotTexture(0.6);
  const softCore = sparkDotTexture(SHADE.soft);
  const sharpGlow = softGlowTexture();
  const dot = dotTexture();
  const sparkLayer = new Container();
  const fx = createEffects({ renderer, tuning, sparks: sparkLayer, starTexture: dot, glowTexture: sharpGlow });
  const waves = createSmokeWaves({ tuning, webgl, glow: sharpGlow });
  const smoke = createGloomSmoke();
  const puffs = createPuffs(sharpGlow, sharpDot);
  const bodies = new Container();
  const outlines = new Graphics();
  const haloL = new Container();
  const zap = new Graphics({ blendMode: 'add' });
  const knotL = new Container({ blendMode: 'add' });
  const pop = new Graphics({ blendMode: 'add' });
  const glowL = new Container({ blendMode: 'add' });
  const coreL = new Container({ blendMode: 'add' });
  const sparkGlowL = new Container({ blendMode: 'add' });
  const sparkDotL = new Container({ blendMode: 'add' });
  const dots = new Graphics();
  sparkLayer.addChild(sparkGlowL, sparkDotL, dots);
  const marks = new Graphics();
  const labels = new Container();
  stage.addChild(fx.back, bodies, outlines, smoke.layer, haloL, glowL, coreL, sparkLayer, zap, knotL, puffs.layer, pop, waves.layer, marks, labels, fx.glow);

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
    homeGlow: pool(bodies, glowTexture(LEADER_GOLD)),
    halo: pool(haloL, sharpGlow),
    sglow: pool(glowL, sharpGlow),
    core: pool(coreL, softCore),
    glow: pool(sparkGlowL, sharpGlow),
    dot: pool(sparkDotL, sharpDot),
    knot: pool(knotL, sharpGlow),
    cloud: pool(knotL, sharpGlow),
  };
  const texHome = planetTexture(START_PLANET_HUE);
  const texGloom = planetTexture(RING_PLANET_HUES[0] ?? [225, 160, 120], RING_PLANET_LIGHT);

  // ---------- The world ----------
  let planets: Planet[] = [];
  let groups: Group[] = [];
  let units: Unit[] = [];
  let puffList: Puff[] = [];
  let freed: { x: number; y: number; r: number; t0: number }[] = [];
  let floaters: { x: number; y: number; text: string; col: number; t0: number }[] = [];
  /** Glitter thrown off where beams meet and when one goes out: world px, world px a second. */
  let glitter: { x: number; y: number; vx: number; vy: number; t0: number; life: number; col: number; size: number }[] = [];
  /** Tiny pops as one goes out (the owner: "tiny pops that still look cool"). */
  let pops: { x: number; y: number; t0: number; col: number; seed: number }[] = [];
  let now = 0;
  let nextId = 1;
  function unit(side: 0 | 1, x: number, y: number, mode: Mode, p: number, g: number, i: number): Unit {
    const hp0 = side === 0 ? opt.light : opt.dark;
    // Some carry more light than others, so they go out one by one, not all at once.
    const hp = hp0 * (0.7 + 0.6 * Math.random());
    return { side, id: nextId++, x, y, vx: 0, vy: 0, hp, hp0, shown: hp, foe: null, tgt: null, n: 0, out: 0, ph: Math.random() * TAU, mode, p, rest: mode === 'guard' ? 'guard' : 'ring', g, i };
  }
  const HOME = 0;
  const GLOOM = 1;
  function build(): void {
    planets = [
      { name: 'Home', x: -300, y: 170, r: 52, side: 0, tex: texHome, seen: -99, adir: 0, shift: 0, cover: 0 },
      { name: 'Gloom planet', x: 170, y: -60, r: 48, side: 1, tex: texGloom, seen: -99, adir: Math.PI, shift: 0, cover: 1 },
    ];
    groups = [
      { name: 'You', side: 0, col: GROUP_COLOURS[0] ?? GOLD, cx: -120, cy: -50, tx: 0, ty: 0, at: -1, state: 'idle', hx: -120, hy: -50 },
      { name: 'Vega', side: 0, col: GROUP_COLOURS[1] ?? 0x8fd3ff, cx: -170, cy: -250, tx: 0, ty: 0, at: -1, state: 'idle', hx: -170, hy: -250 },
      { name: 'Swarm', side: 1, col: VIO, cx: -820, cy: 520, tx: 0, ty: 0, at: -1, state: 'idle', hx: -820, hy: 520 },
    ];
    units = [];
    const ring = (pi: number, side: 0 | 1, n: number): void => {
      const p = planets[pi] as Planet;
      for (let k = 0; k < n; k++) {
        const a = (TAU * k) / n;
        const u = unit(side, p.x + Math.cos(a) * p.r, p.y + Math.sin(a) * p.r, 'ring', pi, -1, k);
        units.push(u);
      }
    };
    ring(HOME, 0, opt.nHome);
    ring(GLOOM, 1, opt.nG);
    const grp = (gi: number, n: number): void => {
      const g = groups[gi] as Group;
      for (let i = 0; i < n; i++) units.push(unit(g.side, g.cx + (Math.random() - 0.5) * 30, g.cy + (Math.random() - 0.5) * 30, 'group', -1, gi, i));
    };
    grp(0, opt.nYou);
    grp(1, opt.nVega);
    puffList = [];
    pops = [];
    glitter = [];
    freed = [];
    floaters = [];
  }
  build();
  const live = (): Unit[] => units.filter((u) => !u.out);
  const dist = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.hypot(a.x - b.x, a.y - b.y);
  const defenders = (pi: number): Unit[] =>
    units.filter((u) => !u.out && u.p === pi && (u.mode === 'ring' || u.mode === 'guard' || u.mode === 'post'));

  // ---------- Camera ----------
  let W = 0;
  let H = 0;
  let dockH = 220;
  let flight: { x0: number; y0: number; z0: number; x: number; y: number; z: number; t: number; dur: number } | null = null;
  const cam = { x: 0, y: 0, z: 1 };
  function resize(): void {
    W = display.size.cssWidth;
    H = display.size.cssHeight;
    dockH = $('dock').getBoundingClientRect().height + 10;
    document.documentElement.style.setProperty('--dock', dockH + 'px');
  }
  display.onResize(resize);
  const midY = (): number => (H - dockH) / 2 + 10;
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
  const fit = (span: number): number => clamp(Math.min((W - 24) / span, (H - dockH - 70) / span), 0.22, 4.4);
  const viewGloom = (): void => {
    const p = planets[GLOOM] as Planet;
    flyTo(p.x - 70, p.y + 10, fit(330));
  };
  const viewHome = (): void => {
    const p = planets[HOME] as Planet;
    flyTo(p.x - 40, p.y - 30, fit(380));
  };

  // ---------- Orders ----------
  function sendTo(gi: number, at: number, x = 0, y = 0): void {
    const g = groups[gi] as Group;
    g.at = at;
    g.tx = x;
    g.ty = y;
    g.state = 'going';
    for (const u of units) if (u.g === gi && !u.out) {
      u.mode = 'group';
      u.p = -1;
    }
  }
  function attack(): void {
    if ((planets[GLOOM] as Planet).side !== 1) {
      toast('Freed already: Reset to try again');
      return;
    }
    sendTo(0, GLOOM);
    toast('You go');
    hint('');
  }
  /** Vega goes into the nearest fight: Home if it is under attack, else the Gloom planet. */
  function help(): void {
    const home = planets[HOME] as Planet;
    const raided = home.side === 0 && units.some((u) => !u.out && u.side === 1 && u.p === HOME && u.mode === 'attack');
    const target = raided ? HOME : (planets[GLOOM] as Planet).side === 1 ? GLOOM : HOME;
    const gi = units.some((u) => !u.out && u.g === 1) ? 1 : 0;
    sendTo(gi, target);
    toast(`${(groups[gi] as Group).name} goes to help`);
  }
  function pullBack(): void {
    let any = false;
    for (const [gi, g] of groups.entries()) {
      if (g.side !== 0 || !units.some((u) => !u.out && u.g === gi)) continue;
      sendTo(gi, -1, g.hx, g.hy);
      any = true;
    }
    if (any) toast('Pulling back');
  }
  function raid(): void {
    const home = planets[HOME] as Planet;
    if (home.side !== 0) {
      toast('Home is taken: Reset to try again');
      return;
    }
    if (units.some((u) => !u.out && u.g === 2)) return;
    const g = groups[2] as Group;
    g.cx = g.hx;
    g.cy = g.hy;
    for (let i = 0; i < opt.nSwarm; i++) units.push(unit(1, g.cx + (Math.random() - 0.5) * 50, g.cy + (Math.random() - 0.5) * 50, 'group', -1, 2, i));
    sendTo(2, HOME);
    hint('A swarm is coming for Home');
  }

  // ---------- Simulation ----------
  function steer(o: Unit, tx: number, ty: number, K: number, D: number, max: number, dt: number): void {
    o.vx += ((tx - o.x) * K - o.vx * D) * dt;
    o.vy += ((ty - o.y) * K - o.vy * D) * dt;
    const v = Math.hypot(o.vx, o.vy);
    if (v > max) {
      o.vx *= max / v;
      o.vy *= max / v;
    }
    o.x += o.vx * dt;
    o.y += o.vy * dt;
  }
  function goOut(u: Unit): void {
    if (u.out) return;
    u.out = now;
    u.foe = null;
    const col = u.side === 0 ? (u.g >= 0 ? (groups[u.g] as Group).col : RING_GOLD) : 0xc9b2ff;
    if (opt.pop === 'puff') puffList.push({ x: u.x, y: u.y, t0: now, r: 7, kind: u.side === 0 ? 'spark' : 'shade', seed: u.id });
    pops.push({ x: u.x, y: u.y, t0: now, col, seed: u.id });
    if (!reduced && opt.pop === 'burst') sprinkle(u.x, u.y, 9, 45, [0xffffff, col, col], 0, 0, 0.5);
    for (const v of units) if (v.foe === u) v.foe = null;
  }
  /** Light left on each side round planet `pi`: its defenders', and the attackers'. */
  function balance(pi: number): { def: number; att: number } {
    let def = 0;
    let att = 0;
    for (const u of units) {
      if (u.out) continue;
      if (u.p === pi && u.mode === 'post') def += u.hp;
      else if (u.p === pi && u.mode === 'attack') att += u.hp;
    }
    return { def, att };
  }
  function update(dt: number): void {
    now += dt;
    // Groups travel; near an enemy planet they attack it, near their own they guard it.
    for (const [gi, g] of groups.entries()) {
      if (g.state !== 'going') continue;
      const p = planets[g.at];
      const tx = p ? p.x : g.tx;
      const ty = p ? p.y : g.ty;
      const d = Math.hypot(tx - g.cx, ty - g.cy);
      const stop = p ? p.r + (p.side === g.side ? 50 : opt.alert + 60) : 4;
      if (d < stop) {
        g.state = p ? 'there' : 'idle';
        if (p) {
          for (const u of units) if (u.g === gi && !u.out) {
            u.p = g.at;
            if (p.side === g.side) {
              u.mode = 'guard';
              u.rest = 'guard';
            } else u.mode = 'attack';
          }
        }
        continue;
      }
      const v = Math.min(d, GROUP_SPEED * dt);
      g.cx += ((tx - g.cx) / d) * v;
      g.cy += ((ty - g.cy) / d) * v;
    }
    // Each planet: are enemy attackers near? Which way?
    for (const [pi, p] of planets.entries()) {
      let cx = 0;
      let cy = 0;
      let n = 0;
      for (const u of units) {
        if (u.out || u.side === p.side || p.side < 0) continue;
        if (u.mode !== 'attack' && u.mode !== 'group') continue;
        if (dist(u, p) - p.r > opt.alert) continue;
        cx += u.x;
        cy += u.y;
        n++;
      }
      if (n) {
        p.seen = now;
        const want = Math.atan2(cy / n - p.y, cx / n - p.x);
        p.adir += angDiff(want, p.adir) * Math.min(1, dt * 1.5);
      }
      const alert = now - p.seen < 2.5;
      for (const u of units) {
        if (u.out || u.p !== pi || u.side !== p.side) continue;
        if (alert && (u.mode === 'ring' || u.mode === 'guard')) u.mode = 'post';
        else if (!alert && u.mode === 'post') u.mode = u.rest;
      }
      // Front: the line moves out when the defenders are winning, in when they are losing.
      const b = balance(pi);
      const want = SHOW.front && b.att + b.def > 0 ? ((b.def - b.att) / (b.def + b.att)) * 20 : 0;
      p.shift += (want - p.shift) * Math.min(1, dt * 0.6);
    }
    // Movement.
    const ringOf = new Map<number, Unit[]>();
    const postOf = new Map<number, Unit[]>();
    for (const u of units) {
      if (u.out) continue;
      if (u.mode === 'ring') (ringOf.get(u.p) ?? ringOf.set(u.p, []).get(u.p))?.push(u);
      if (u.mode === 'post') (postOf.get(u.p) ?? postOf.set(u.p, []).get(u.p))?.push(u);
    }
    const t = now;
    for (const [pi, list] of ringOf) {
      const p = planets[pi] as Planet;
      const shade = p.side === 1;
      const n = list.length;
      const spacing = TAU / Math.max(1, n);
      const wobble = Math.min(0.06, spacing * 0.07);
      const turn = shade ? SHADE.ringTurn : tuning.home.ringTurn;
      const rr = p.r + (shade ? SHADE.ringGap : tuning.home.ringGap);
      list.sort((a, b) => a.i - b.i);
      list.forEach((u, k) => {
        const a = t * turn + spacing * k + wobble * Math.sin(t * (0.08 + hash(u.id, 11) * 0.14) + hash(u.id, 12) * TAU);
        steer(u, p.x + Math.cos(a) * rr, p.y + Math.sin(a) * rr, 10, 6.5, 90, dt);
      });
    }
    for (const [pi, list] of postOf) {
      const p = planets[pi] as Planet;
      const R = Math.max(p.r + 8, p.r + opt.post + p.shift);
      const n = list.length;
      // A short line of two or three rows facing the attackers, not spread round the planet.
      const rows = n > 18 ? 3 : n > 7 ? 2 : 1;
      const cols = Math.ceil(n / rows);
      const ox = Math.cos(p.adir);
      const oy = Math.sin(p.adir);
      const vx = -oy;
      const vy = ox;
      // Keep their order along the line, so no one crosses another to reach its place.
      list.sort((a, b) => (a.x - p.x) * vx + (a.y - p.y) * vy - ((b.x - p.x) * vx + (b.y - p.y) * vy));
      list.forEach((u, k) => {
        const col = Math.floor(k / rows);
        const row = k % rows;
        const along = (col - (cols - 1) / 2) * LINE_GAP + (row % 2 ? LINE_GAP / 2 : 0);
        const out = Math.max(p.r + 6, R - row * ROW_GAP);
        let tx = p.x + ox * out + vx * along;
        let ty = p.y + oy * out + vy * along;
        if (u.foe) {
          // Near its place, it leans in and pulls back from the one it drains, and shifts along the line.
          const d = dist(u, u.foe) || 1;
          const fq = 0.3 + 0.35 * hash(u.id, 9);
          const ph = hash(u.id, 8) * TAU;
          const lean = reduced ? 4 : 2 + 7 * Math.sin(now * fq + ph);
          const slide = reduced ? 0 : 4 * Math.sin(now * fq * 0.8 + ph * 2);
          tx += ((u.foe.x - u.x) / d) * Math.min(lean, d) + vx * slide;
          ty += ((u.foe.y - u.y) / d) * Math.min(lean, d) + vy * slide;
        }
        steer(u, tx, ty, 5, 4.2, 55, dt);
      });
    }
    // Attackers share out the defenders: each picks the one with fewest others on it, then the nearest.
    const claims = new Map<Unit, number>();
    for (const u of units) {
      const c = u.mode === 'attack' ? (u.foe ?? u.tgt) : null;
      if (c && !u.out) claims.set(c, (claims.get(c) ?? 0) + 1);
    }
    for (const u of units) {
      if (u.out) continue;
      if (u.mode === 'guard') {
        const p = planets[u.p] as Planet;
        const a = u.ph + now * 0.3;
        const rr = p.r + 40 + (u.i % 5) * 5;
        steer(u, p.x + Math.cos(a) * rr, p.y + Math.sin(a) * rr, 6, 4.6, 120, dt);
      } else if (u.mode === 'group') {
        const g = groups[u.g] as Group;
        const a = u.ph + now * 0.45;
        const rr = 6 + Math.sqrt(u.i) * 6.5 + 3 * Math.sin(now * 1.3 + u.ph);
        steer(u, g.cx + Math.cos(a) * rr, g.cy + Math.sin(a) * rr, 9, 5, 200, dt);
      } else if (u.mode === 'attack') {
        const p = planets[u.p] as Planet;
        if (u.tgt && (u.tgt.out || u.tgt.side === u.side)) u.tgt = null;
        let foe = u.foe ?? u.tgt;
        if (!foe) {
          // The one already draining it, if any; else the defender with fewest attackers on it, then the nearest.
          let best: Unit | null = null;
          let bs = Infinity;
          for (const v of units) {
            if (v.out || v.side === u.side) continue;
            const mine = v.foe === u;
            if (!mine && !(v.p === u.p && (v.mode === 'post' || v.mode === 'ring' || v.mode === 'guard'))) continue;
            const s = mine ? -1e6 : dist(u, v) + 400 * (claims.get(v) ?? 0);
            if (s < bs) {
              bs = s;
              best = v;
            }
          }
          foe = best;
          u.tgt = best;
          if (best) claims.set(best, (claims.get(best) ?? 0) + 1);
        }
        if (foe) {
          // Stand off from it, outward from the planet and a little to one side, as duellists do;
          // once locked, keep moving (the owner): pressing in, backing off, circling a little.
          const fq = 0.3 + 0.35 * hash(u.id, 9);
          const ph = hash(u.id, 8) * TAU;
          const move = u.foe && !reduced ? 1 : 0;
          const dd = DUEL * (1 + move * (0.4 * Math.sin(now * fq + ph) + 0.12 * Math.sin(now * fq * 2.6 + ph * 2)));
          const face = foe.mode === 'post' ? p.adir : Math.atan2(foe.y - p.y, foe.x - p.x);
          const a = face + (hash(u.id, 5) - 0.5) * 0.6 + move * 0.4 * Math.sin(now * fq * 0.7 + ph * 3);
          steer(u, foe.x + Math.cos(a) * dd, foe.y + Math.sin(a) * dd, 5, 4.2, ATTACK_SPEED, dt);
          if (!u.foe && dist(u, foe) < ENGAGE) {
            u.foe = foe;
            u.tgt = null;
          }
        } else {
          const a = u.ph + now * 0.3;
          steer(u, p.x + Math.cos(a) * (p.r + 45), p.y + Math.sin(a) * (p.r + 45), 6, 4.6, 120, dt);
        }
      }
    }
    // Room: units of one side ease apart.
    const L = live();
    for (let a = 0; a < L.length; a++) {
      const u = L[a] as Unit;
      if (u.mode === 'ring') continue;
      for (let b = a + 1; b < L.length; b++) {
        const v = L[b] as Unit;
        if (v.side !== u.side || v.mode === 'ring') continue;
        const dx = v.x - u.x;
        const dy = v.y - u.y;
        if (Math.abs(dx) > 10 || Math.abs(dy) > 10) continue;
        const d = Math.hypot(dx, dy) || 0.01;
        if (d >= 10) continue;
        const push = ((10 - d) / d) * 0.5 * Math.min(1, dt * 6);
        u.x -= dx * push;
        u.y -= dy * push;
        v.x += dx * push;
        v.y += dy * push;
      }
    }
    // Locks: defenders take the nearest attacker in reach; break past BREAK.
    for (const u of L) u.n = 0;
    for (const u of L) {
      if (!u.foe) continue;
      if (u.foe.out || dist(u, u.foe) > BREAK) u.foe = null;
      else u.foe.n++;
    }
    // A defender answers the one already beaming at it, so each pair shares one beam.
    for (const u of L) {
      if (u.mode !== 'post' || (u.foe && u.foe.foe === u)) continue;
      const back = L.find((v) => v.foe === u && dist(u, v) <= ENGAGE);
      if (back) {
        if (u.foe) u.foe.n--;
        u.foe = back;
        back.n++;
      }
    }
    for (const u of L) {
      if (u.foe || u.mode !== 'post') continue;
      let best: Unit | null = null;
      let bs = Infinity;
      for (const v of L) {
        if (v.side === u.side || (v.mode !== 'attack' && v.mode !== 'group')) continue;
        const d = dist(u, v);
        if (d > ENGAGE) continue;
        const s = d + 20 * v.n + (v.foe && v.foe !== u ? 60 : 0);
        if (s < bs) {
          bs = s;
          best = v;
        }
      }
      if (best) {
        u.foe = best;
        best.n++;
      }
    }
    for (const u of L) if (u.foe) u.foe.hp -= opt.drain * dt;
    for (const u of L) if (u.hp <= 0) goOut(u);
    for (const u of units) u.shown += (u.hp - u.shown) * Math.min(1, dt * 4);
    units = units.filter((u) => !u.out);
    // Planets freed or taken.
    for (const [pi, p] of planets.entries()) {
      if (p.side < 0) continue;
      const attackers = units.filter((u) => u.p === pi && u.mode === 'attack');
      if (!attackers.length || defenders(pi).length) continue;
      if (p.side === 1) {
        p.side = -1;
        freed.push({ x: p.x, y: p.y, r: p.r, t0: now });
        floaters.push({ x: p.x, y: p.y - p.r - 26, text: 'Freed', col: GOLD, t0: now + 0.3 });
        for (const u of attackers) {
          u.mode = 'guard';
          u.rest = 'guard';
        }
        hint('');
      } else if (attackers.some((u) => dist(u, p) < p.r + 70)) {
        p.side = 1;
        p.cover = 0;
        attackers.forEach((u, k) => {
          u.mode = 'ring';
          u.rest = 'ring';
          u.foe = null;
          u.i = k;
          u.g = -1;
        });
        toast('Home is taken');
        hint('');
      }
    }
    for (const p of planets) p.cover += ((p.side === 1 ? 1 : 0) - p.cover) * Math.min(1, dt * 0.8);
    if (!units.some((u) => u.g === 2) && hintText === 'A swarm is coming for Home') hint('');
    puffList = puffList.filter((q) => now - q.t0 < PUFF_LIFE);
    pops = pops.filter((q) => now - q.t0 < POP_LIFE);
    for (const gl of glitter) {
      gl.x += gl.vx * dt;
      gl.y += gl.vy * dt;
      gl.vx *= 1 - 2.5 * dt;
      gl.vy *= 1 - 2.5 * dt;
    }
    glitter = glitter.filter((gl) => now - gl.t0 < gl.life);
    freed = freed.filter((w) => now - w.t0 < tuning.wave.time);
    floaters = floaters.filter((l) => now - l.t0 < 2.4);
  }

  // ---------- Drawing ----------
  const z0 = (): number => Math.min(1.6, Math.max(0.35, cam.z));
  /** The play scene's spark size at this zoom (~25 in a group). */
  const flySize = (): number => 4.4 * (1000 / 100) ** 0.2 * 1.25 * Math.max(cam.z, 2.6 / 4.4) * 0.9;
  function drawSpark(u: Unit, col: number): void {
    const X = sx(u.x);
    const Y = sy(u.y);
    const lit = clamp(u.shown / u.hp0, 0, 1);
    const sizeBy = lightSize(lit, 0.4);
    const dimBy = lightDim(lit, 0.68);
    if (u.mode === 'ring') {
      // home-layer.ts's ring spark.
      const g = P.glow.get();
      g.position.set(X, Y);
      g.width = g.height = Math.max(4, 6.5 * z0());
      g.tint = RING_GOLD;
      g.alpha = 0.65;
      dots.circle(X, Y, Math.max(0.7, z0())).fill({ color: SPARK_CORE, alpha: 1 });
      return;
    }
    const size = flySize();
    const g = P.glow.get();
    g.position.set(X, Y);
    g.width = g.height = size * 1.8 * sizeBy;
    g.tint = col;
    g.alpha = 0.4 * dimBy * (0.4 + 0.6 * lit);
    const d = P.dot.get();
    d.position.set(X, Y);
    d.width = d.height = Math.max(0.9, size * 0.3) * 2 * sizeBy;
    d.tint = col;
    d.alpha = 0.9 * dimBy;
  }
  /** UI-023 rev 2's shade, shrinking and dimming as its light drains. */
  function drawShade(u: Unit): void {
    const X = sx(u.x);
    const Y = sy(u.y);
    const lit = clamp(u.shown / u.hp0, 0, 1);
    const sizeBy = lightSize(lit, 0.4);
    const dimBy = lightDim(lit, 0.68);
    const ring = u.mode === 'ring';
    const d = ring ? Math.max(0.7, z0()) : Math.max(0.9, flySize() * 0.3);
    const gs = ring ? Math.max(4, 6.5 * z0()) : flySize() * 1.8;
    const breathe = 1 + 0.06 * Math.sin(now * 1.3 + u.id * 2.1);
    const halo = P.halo.get();
    halo.position.set(X, Y);
    halo.width = halo.height = gs * SHADE.dark * breathe * sizeBy;
    halo.tint = 0x000000;
    halo.alpha = SHADE.black;
    const g = P.sglow.get();
    g.position.set(X, Y);
    g.width = g.height = gs * 0.7 * sizeBy;
    g.tint = SHADE_COL;
    g.alpha = 0.35 * SHADE.bright * dimBy;
    const c = P.core.get();
    c.texture = ring ? sharpDot : softCore;
    c.position.set(X, Y);
    c.width = c.height = d * 2 * (ring ? SHADE.ringCore : SHADE.core * (1 + (SHADE.soft - 0.6) * 0.8)) * sizeBy;
    c.tint = SHADE_COL;
    c.alpha = (0.5 + 0.5 * SHADE.bright) * dimBy;
  }
  function sprinkle(x: number, y: number, n: number, speed: number, cols: readonly number[], dirX = 0, dirY = 0, linger = 0, avg = 0): void {
    if (glitter.length > 1500) return;
    const z = Math.max(0.3, cam.z);
    for (let i = 0; i < n; i++) {
      let a = Math.random() * TAU;
      // Thrown mostly across the beams, as sparks fly sideways off a meeting point.
      if (dirX || dirY) a = Math.atan2(dirY, dirX) + Math.PI / 2 + (Math.random() < 0.5 ? 0 : Math.PI) + (Math.random() - 0.5) * 1.6;
      const v = (speed * (0.4 + Math.random() * 0.9)) / z;
      glitter.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t0: now, life: avg > 0 ? avg * (0.5 + Math.random()) : 0.3 + linger + Math.random() * 0.45, col: cols[Math.floor(Math.random() * cols.length)] ?? 0xffffff, size: 0.6 + Math.random() * 0.8 });
    }
  }
  const mix = (a: number, b: number, k: number): number => {
    const c = (sh: number): number => Math.round(((a >> sh) & 255) * (1 - k) + ((b >> sh) & 255) * k);
    return (c(16) << 16) | (c(8) << 8) | c(0);
  };
  /** A spark's beam: its own colour, deepened so it holds against the white of the knot. */
  const beamCol = (c: number): number => (c === GOLD || c === RING_GOLD ? mix(c, 0xffa030, 0.35) : mix(c, 0x3a8cff, 0.4));
  /**
   * The fight between spark `a` and shade `b` (the owner: "a mix between a laser and harry potter
   * fights"): a beam from each, in its own colour, turning white-hot as they meet at a bright knot
   * that throws off glitter. With Tug the knot sits where their light puts it: it slides toward the
   * side that is losing.
   */
  function drawZap(a: Unit, b: Unit, seed: number, dt: number): void {
    const ax = sx(a.x);
    const ay = sy(a.y);
    const bx = sx(b.x);
    const by = sy(b.y);
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy);
    if (len < 1) return;
    const ux = dx / len;
    const uy = dy / len;
    const nx = -uy;
    const ny = ux;
    const w = clamp(cam.z, 0.55, 1.6) * opt.zapK;
    const t = reduced ? 0 : now;
    const bucket = reduced ? 0 : Math.floor(t * 20);
    const flick = 0.85 + 0.15 * hash(seed, bucket, 99);
    const warm = beamCol(a.g >= 0 ? (groups[a.g] as Group).col : RING_GOLD);
    const cold = 0xa87bff;
    const la = clamp(a.hp / a.hp0, 0, 1);
    const lb = clamp(b.hp / b.hp0, 0, 1);
    const split = SHOW.tug ? clamp(la / Math.max(0.01, la + lb), 0.1, 0.9) : 0.5;
    // The knot shivers a little along the beam as they push.
    const knotK = clamp(split + (reduced ? 0 : 0.025 * Math.sin(t * 9 + seed)), 0.06, 0.94);
    const kx = ax + dx * knotK;
    const ky = ay + dy * knotK;
    /**
     * Ribbons (the owner liked them, with more variety): each duel has its own twist, width and
     * speed from its seed, and its twist breathes over time. Braid has three strands; Wild swells in
     * surges and carries a second, faster ripple. Strands pinch together at the caster and the knot.
     */
    const strands = opt.zap === 'braid' ? 3 : 2;
    const wild = opt.zap === 'wild';
    const rib = [0, 1].map((sd) => {
      const h = (n: number): number => hash(seed + sd * 13, 7 + n);
      const breathe = 0.7 + 0.4 * Math.sin(t * (0.5 + h(3)) + seed);
      const surge = wild ? 1 + 0.9 * Math.max(0, Math.sin(t * (1.2 + h(5)) + seed * 3)) ** 4 : 1;
      return {
        lam: (opt.zap === 'braid' ? 4 + 3 * h(1) : 5 + 6 * h(1)) * w,
        amp: (opt.zap === 'braid' ? 1.3 + 1.1 * h(2) : 1.5 + 2 * h(2)) * w * breathe * surge,
        speed: (8 + 11 * h(4)) * (sd ? -1 : 1),
        phase: h(6) * TAU,
      };
    });
    /** Sideways offset of `strand` of a side's beam, `k` of the way from its caster to the knot (-1: the centre line). */
    const offAt = (sd: number, k: number, strand: number): number => {
      if (strand < 0) return 0;
      const q = rib[sd] as (typeof rib)[number];
      const along = k * (sd === 0 ? knotK : 1 - knotK) * len;
      const ph = q.phase + (strand * TAU) / strands;
      const env = Math.sin(k * Math.PI) ** 0.8;
      let o = Math.sin(along / q.lam - t * q.speed + ph);
      if (wild) o += 0.45 * Math.sin(along / (q.lam * 0.43) + t * q.speed * 1.7 + ph * 2);
      return o * q.amp * env;
    };
    const pt = (sd: number, k: number, strand: number): [number, number] => {
      const f = sd === 0 ? k * knotK : 1 - k * (1 - knotK);
      const off = offAt(sd, k, strand);
      return [ax + dx * f + nx * off, ay + dy * f + ny * off];
    };
    const side = (sd: number, col: number): void => {
      const steps = 14;
      const stroke = (from: number, to: number, width: number, color: number, alpha: number, strand: number): void => {
        const [x0, y0] = pt(sd, from, strand);
        zap.moveTo(x0, y0);
        for (let i = 1; i <= steps; i++) {
          const [x, y] = pt(sd, from + ((to - from) * i) / steps, strand);
          zap.lineTo(x, y);
        }
        zap.stroke({ width, color, alpha, cap: 'round', join: 'round' });
      };
      // A soft glow along the middle, the strands twisting through it.
      stroke(0, 1, 6 * w * flick, col, 0.12, -1);
      stroke(0, 1, 2.4 * w * flick, col, 0.28, -1);
      for (let j = 0; j < strands; j++) stroke(0, 1, (j === 0 ? 1.1 : 0.8) * w, mix(col, 0xffffff, j === 0 ? 0.2 : 0.35), j === 0 ? 0.95 : 0.75, j);
      // White-hot only just before the knot.
      stroke(0.8, 1, 1.3 * w, mix(col, 0xffffff, 0.75), 0.9, -1);
    };
    side(0, warm);
    side(1, cold);
    // The knot: white heat, the two colours round it, glitter thrown off across the beams.
    const pulse = reduced ? 1 : 1 + 0.25 * Math.sin(t * 23 + seed) * hash(seed, bucket, 5);
    const k1 = P.knot.get();
    k1.position.set(kx, ky);
    k1.width = k1.height = 11 * w * pulse;
    k1.tint = 0xffffff;
    k1.alpha = 0.9;
    const k2 = P.knot.get();
    k2.position.set(kx - ux * 3 * w, ky - uy * 3 * w);
    k2.width = k2.height = 20 * w * pulse;
    k2.tint = warm;
    k2.alpha = 0.35;
    const k3 = P.knot.get();
    k3.position.set(kx + ux * 3 * w, ky + uy * 3 * w);
    k3.width = k3.height = 20 * w * pulse;
    k3.tint = cold;
    k3.alpha = 0.35;
    if (!reduced) {
      const n = Math.floor(opt.glit * dt + Math.random());
      if (n > 0) {
        const wx = a.x + (b.x - a.x) * knotK;
        const wy = a.y + (b.y - a.y) * knotK;
        sprinkle(wx, wy, n, 45 * clamp(cam.z, 0.55, 1.6), [0xffffff, 0xffffff, warm, cold], ux, uy, 0, opt.glitLife);
      }
    }
    // Where each beam leaves its caster: a small glow.
    const s0 = P.knot.get();
    s0.position.set(ax, ay);
    s0.width = s0.height = 9 * w;
    s0.tint = warm;
    s0.alpha = 0.5;
    const s1 = P.knot.get();
    s1.position.set(bx, by);
    s1.width = s1.height = 9 * w;
    s1.tint = cold;
    s1.alpha = 0.45;
  }
  /** Tiny pops as one goes out (the owner: "tiny pops that still look cool"): a flash, glitter, and a crisp ring (Ring). */
  function drawPops(): void {
    const w = clamp(cam.z, 0.55, 1.6);
    for (const q of pops) {
      const age = now - q.t0;
      const X = sx(q.x);
      const Y = sy(q.y);
      if (age < 0.16) {
        // The pop: a quick white flash in a breath of its own colour.
        const k = age / 0.16;
        const f = P.knot.get();
        f.position.set(X, Y);
        f.width = f.height = 13 * w * (0.7 + k * 0.7);
        f.tint = 0xffffff;
        f.alpha = 1 - k;
        const c = P.knot.get();
        c.position.set(X, Y);
        c.width = c.height = 24 * w * (0.6 + k * 0.6);
        c.tint = q.col;
        c.alpha = 0.5 * (1 - k);
      }
      if (opt.pop === 'poof' || opt.pop === 'burst') {
        // A little cloud bursting out: soft puffs flung out fast, swelling as they slow and fade.
        const k = age / POP_LIFE;
        const out = 1 - (1 - clamp(k, 0, 1)) ** 4;
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * TAU + hash(q.seed, i) * 0.8;
          const d = (5 + 6 * hash(q.seed, i, 3)) * out * w;
          const b = P.cloud.get();
          b.position.set(X + Math.cos(a) * d, Y + Math.sin(a) * d);
          b.width = b.height = (9 + 6 * hash(q.seed, i, 4)) * w * (0.6 + 0.8 * out);
          b.tint = mix(q.col, 0xffffff, 0.15);
          b.alpha = 0.85 * (1 - k) ** 1.3;
        }
      }
    }
    for (const gl of glitter) {
      const k = (now - gl.t0) / gl.life;
      pop.circle(sx(gl.x), sy(gl.y), gl.size * w * (1 - k * 0.5)).fill({ color: gl.col, alpha: (1 - k) * 0.95 });
    }
  }
  const textStyle = { fontFamily: 'Figtree, system-ui, sans-serif', fontSize: 13, fontWeight: '600' as const, fill: 0xffffff };
  const planetText = [0, 1].map(() => new Text({ text: '', style: { ...textStyle }, anchor: 0.5, resolution: 2 }));
  const groupText = [0, 1].map(() => new Text({ text: '', style: { ...textStyle }, anchor: 0.5, resolution: 2 }));
  const floatText: Text[] = [];
  labels.addChild(...planetText, ...groupText);

  function draw(dt: number): void {
    const z = cam.z;
    const t = reduced ? 0 : now;
    fx.begin(cam.x, cam.y, z, W, H, dt);
    for (const p of Object.values(P)) p.end();
    outlines.clear();
    zap.clear();
    pop.clear();
    dots.clear();
    marks.clear();
    smoke.begin();
    planets.forEach((p, i) => {
      const X = sx(p.x);
      const Y = sy(p.y);
      const R = p.r * z;
      if (p.side === 0) {
        const hg = P.homeGlow.get();
        hg.position.set(X, Y);
        hg.width = hg.height = R * 2 * 1.4;
        hg.alpha = 0.3;
      }
      const b = P.body.get();
      b.texture = p.tex;
      b.position.set(X, Y);
      b.width = b.height = R * 2;
      outlines.circle(X, Y, R).stroke({ width: 1.2, color: p.side === 0 ? RING_GOLD : p.side === 1 ? VIO : 0x8f8ca8, alpha: p.side === 0 ? 0.5 : 0.3 });
      if (opt.smoke !== 'off' && p.cover > 0.01) smoke.draw(X, Y, R, (opt.smoke === 'full' ? 1 : 0.55) * p.cover, { time: t, seed: i * 3.1 + 1, style: 'wisps', dark: opt.smoke === 'full' ? 0.92 : 0.55, violet: 0.6 });
      const txt = planetText[i] as Text;
      txt.text = p.side === -1 ? 'Freed planet' : p.side === 1 && i === HOME ? 'Home, taken' : p.name;
      txt.style.fill = p.side === 0 ? RING_GOLD : p.side === 1 ? VIO : 0xb8b4cc;
      txt.alpha = 0.7;
      txt.position.set(X, Y + R + 28);
      // Arc: your light against theirs, round the planet, while they fight.
      if (SHOW.arc && p.side >= 0 && now - p.seen < 2.5) {
        const bal = balance(i);
        const tot = bal.att + bal.def;
        if (tot > 0) {
          const yours = p.side === 0 ? bal.def : bal.att;
          const share = yours / tot;
          const AR = (p.r + opt.post + 60) * z;
          const half = share * Math.PI;
          const c = p.adir;
          marks.arc(X, Y, AR, c - half, c + half).stroke({ width: 2.4, color: GOLD, alpha: 0.75 });
          if (share < 0.999) marks.arc(X, Y, AR, c + half, c - half + TAU).stroke({ width: 2.4, color: VIO, alpha: 0.6 });
        }
      }
    });
    smoke.end();
    for (const u of units) {
      if (u.side === 1) drawShade(u);
      else drawSpark(u, u.g >= 0 ? (groups[u.g] as Group).col : GOLD);
    }
    const drawn = new Set<number>();
    for (const u of units) {
      if (!u.foe) continue;
      const a = u.side === 0 ? u : u.foe;
      const b = u.side === 0 ? u.foe : u;
      const key = a.id * 100000 + b.id;
      if (drawn.has(key)) continue;
      drawn.add(key);
      drawZap(a, b, a.id * 31 + b.id, dt);
    }
    drawPops();
    // Front-loaded, so the smoke poofs out at once and then thins away.
    puffs.draw(
      puffList.map((q) => ({ ...q, t0: now - ease((now - q.t0) / PUFF_LIFE) * PUFF_LIFE * 0.999 })),
      now,
      PUFF_LIFE,
      toScreen,
      z,
    );
    waves.begin(dt);
    for (const w of freed) {
      const k = (now - w.t0) / tuning.wave.time;
      waves.draw(sx(w.x), sy(w.y), (w.r + spread(tuning.wave, k) * 300) * z, k, z, 3);
    }
    waves.end();
    groups.slice(0, 2).forEach((g, gi) => {
      const txt = groupText[gi] as Text;
      const n = units.filter((u) => u.g === gi && u.mode === 'group').length;
      txt.visible = n > 0;
      txt.text = g.name;
      txt.style.fill = g.col;
      txt.alpha = 0.7;
      txt.position.set(sx(g.cx), sy(g.cy) + 46 * Math.max(0.6, z));
    });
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
  let toastTimer = 0;
  function toast(text: string): void {
    const el = $('toast');
    el.textContent = text;
    el.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => el.classList.remove('on'), 2200);
  }
  let hintText = '';
  function hint(text: string): void {
    hintText = text;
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
    for (const b of document.querySelectorAll<HTMLElement>('[data-t]')) {
      b.setAttribute('aria-pressed', String(SHOW[(b.dataset['t'] ?? 'tug') as keyof typeof SHOW]));
    }
  }
  document.querySelectorAll<HTMLElement>('[data-o]').forEach((b) =>
    b.addEventListener('click', () => {
      const [k, v] = (b.dataset['o'] ?? '').split(':') as [string, string];
      o[k] = v;
      syncSegs();
    }),
  );
  document.querySelectorAll<HTMLElement>('[data-t]').forEach((b) =>
    b.addEventListener('click', () => {
      const k = (b.dataset['t'] ?? 'tug') as keyof typeof SHOW;
      SHOW[k] = !SHOW[k];
      syncSegs();
    }),
  );
  for (const c of [$('more'), $('dock')]) for (const t of ['pointerdown', 'wheel']) c.addEventListener(t, (e) => e.stopPropagation());
  const duel = (): string => {
    const shadeT = opt.dark / opt.drain;
    const sparkT = opt.light / opt.drain;
    return shadeT <= sparkT
      ? `the shade goes out in ${Math.round(shadeT)} s and the spark keeps ${Math.round(((opt.light - opt.dark) / opt.light) * 100)}% of its light`
      : `the spark goes out in ${Math.round(sparkT)} s and the shade keeps ${Math.round(((opt.dark - opt.light) / opt.dark) * 100)}% of its dark`;
  };
  const SL: Record<string, (v: number) => string> = {
    drain: (v) => v + '/s',
    dark: (v) => String(v),
    light: (v) => String(v),
    post: (v) => v + ' px',
    alert: (v) => v + ' px',
    nG: (v) => String(v),
    nYou: (v) => String(v),
    nVega: (v) => String(v),
    nHome: (v) => String(v),
    nSwarm: (v) => String(v),
    zapK: (v) => Math.round(v * 100) + '%',
    glit: (v) => `${v}/s`,
    glitLife: (v) => `${v.toFixed(2)} s`,
  };
  const ids: Record<string, string> = { zapK: 'zap' };
  for (const [k, f] of Object.entries(SL)) {
    const id = ids[k] ?? k;
    const s = $('s-' + id) as HTMLInputElement;
    const out = $('o-' + id);
    s.value = String(o[k]);
    out.textContent = f(Number(o[k]));
    s.addEventListener('input', () => {
      o[k] = Number(s.value);
      out.textContent = f(Number(o[k]));
      $('o-duel').textContent = duel();
    });
  }
  $('o-duel').textContent = duel();
  function reset(): void {
    stopPilot();
    build();
    viewGloom();
    hint('Attack the Gloom planet');
  }
  $('attackBtn').addEventListener('click', () => {
    stopPilot();
    attack();
  });
  $('helpBtn').addEventListener('click', () => {
    stopPilot();
    help();
  });
  $('backBtn').addEventListener('click', () => {
    stopPilot();
    pullBack();
  });
  $('raidBtn').addEventListener('click', () => {
    stopPilot();
    raid();
    viewHome();
  });
  $('resetBtn').addEventListener('click', reset);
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
    for (let k = 0; k < maxMs && !cond(); k += 250) await sleep(250, id);
  }
  function stopPilot(): void {
    pilotOn = false;
    run++;
    $('pilot').setAttribute('aria-pressed', 'false');
  }
  const fighting = (pi: number): number => units.filter((u) => u.p === pi && u.foe).length;
  async function autopilot(): Promise<void> {
    const id = ++run;
    pilotOn = true;
    $('pilot').setAttribute('aria-pressed', 'true');
    $('more').classList.remove('on');
    try {
      build();
      viewGloom();
      hint('');
      await sleep(1800, id);
      // 1. You attack; its shades come out and hold a line close to it.
      attack();
      const g = planets[GLOOM] as Planet;
      await until(() => units.some((u) => u.p === GLOOM && u.mode === 'post'), 15000, id);
      flyTo(g.x - 70, g.y + 10, 1.6, 1.6);
      await until(() => fighting(GLOOM) > 4, 15000, id);
      await sleep(10000, id);
      // 2. Help arrives.
      help();
      flyTo(g.x - 90, g.y - 20, 1.1, 1.4);
      await until(() => g.side !== 1, 120000, id);
      await sleep(3000, id);
      // 3. A swarm comes for Home; its ring comes out to meet it.
      raid();
      viewHome();
      const h = planets[HOME] as Planet;
      await until(() => units.some((u) => u.p === HOME && u.mode === 'post'), 30000, id);
      // Frame the line where they meet, a little high, clear of the dock.
      await sleep(1500, id);
      const line = units.filter((u) => u.p === HOME && u.mode === 'post');
      const n = Math.max(1, line.length);
      flyTo((h.x + line.reduce((t, u) => t + u.x, 0) / n) / 2, (h.y + line.reduce((t, u) => t + u.y, 0) / n) / 2, 1.4, 1.6);
      await sleep(12000, id);
      if (h.side === 0) help();
      await until(() => !units.some((u) => u.g === 2) || h.side !== 0, 120000, id);
      await sleep(3000, id);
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
  const gp = planets[GLOOM] as Planet;
  cam.x = gp.x - 70;
  cam.y = gp.y + 10;
  cam.z = fit(330);
  syncSegs();
  hint('Attack the Gloom planet');
  requestAnimationFrame(loop);
  (window as unknown as { __ui024: unknown }).__ui024 = {
    opt,
    SHOW,
    cam,
    units: () => units,
    planets: () => planets,
    groups: () => groups,
    now: () => now,
    attack,
    help,
    pullBack,
    raid,
    reset,
    autopilot: () => void autopilot(),
  };
}

void main();
