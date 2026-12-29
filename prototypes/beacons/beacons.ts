/**
 * Mockup UI-017 rev 2's beacons (PH4.3, WLD-10 to WLD-13). Everything here is the mockup's own:
 * build.mjs hooks it into the real play scene (`attach`, `setCamera`, `frame`), main.ts calls
 * `step` after each sim step and `pushLit` before each frame, so lit beacons join the bright
 * places of the darkness (darkness.ts, UI-018's).
 *
 * Beacons sit on a grid of square cells `size` screens wide, one in each cell's middle half,
 * nudged clear of planets and rocks; home's cell has none (home is its light). A lit beacon lights
 * a round area `radius` px across its middle, with the darkness's Cloud edge; when it lights, the
 * circle grows out from the beacon (Wave). Only cells near the screen are looked at, so the cost
 * never grows with the world (DEC-0079).
 */
import { Container, Graphics, Sprite, Texture } from 'pixi.js';

export type LookId = 'ember' | 'ring' | 'crystal';
export type FeedId = 'near' | 'stop' | 'card';

export const CONFIG = {
  look: 'ring' as LookId,
  feed: 'stop' as FeedId,
  zoomOut: true,
  /** How far apart beacons are: grid cells, screens wide. */
  size: 3,
  /** px a screen is (the rings' scale, field.screen). */
  screen: 1300,
  /** Light it takes to light a beacon. */
  cost: 3000,
  /** Light a second that goes in while feeding. */
  rate: 500,
  /** How close your spark must be, px from the beacon. */
  reach: 260,
  /** How far a lit beacon lights, px from it. */
  radius: 2600,
  /** Under this speed, px/s, you count as stopped (Feed: Stop). */
  stopSpeed: 30,
};

const SEED = 0x5eed17;
/** Beacon radius, world px; never drawn under this many screen px. */
const BEACON_R = 18;
const BEACON_MIN_PX = 7;
/** The wave, seconds. */
const WAVE_TIME = 2.8;
const FLARE_TIME = 1.4;
/** Zoom out: ease out, hold, ease back (seconds). */
/** With the zoom out, the wave waits this long, so it sweeps while you watch from far out. */
const WAVE_DELAY = 1;
const RING_SEGMENTS = 12;

const DEAD = 0x8c88aa;
const DEAD_CORE = 0x17152b;
const GOLD = 0xffd27a;
const LIT = 0xfff3dc;

export interface Region {
  readonly key: string;
  readonly cx: number;
  readonly cy: number;
  /** The beacon (home's cell: home). */
  readonly x: number;
  readonly y: number;
  readonly home: boolean;
  fill: number;
  lit: boolean;
  /** Seconds since it was lit (Infinity: lit before this visit, drawn whole). */
  since: number;
}

/** The saved part: each beacon's light and whether it is lit. */
export interface Saved {
  fills: Record<string, number>;
  lit: string[];
}

const regions = new Map<string, Region>();
let saved: Saved = { fills: {}, lit: [] };
let onSave: (s: Saved) => void = () => {};
let clearOf: (x: number, y: number, r: number) => boolean = () => true;
let homeX = 0;
let homeY = 0;

export function setWorld(options: {
  homeX: number;
  homeY: number;
  saved: Saved;
  onSave: (s: Saved) => void;
  clearOf: (x: number, y: number, r: number) => boolean;
}): void {
  homeX = options.homeX;
  homeY = options.homeY;
  saved = options.saved;
  onSave = options.onSave;
  clearOf = options.clearOf;
  regions.clear();
}

/** Forget the cells (the size or region shape changed). Light kept by key. */
export function forget(): void {
  regions.clear();
}

export function unlightAll(): void {
  saved = { fills: {}, lit: [] };
  onSave(saved);
  regions.clear();
}

const cellPx = (): number => CONFIG.size * CONFIG.screen;

function hash(a: number, b: number, c: number): number {
  let h = (a * 374761393 + b * 668265263 + c * 2246822519 + SEED) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Where cell `cx`, `cy`'s beacon is: home for home's cell, else in the middle half, clear. */
function siteOf(cx: number, cy: number): [number, number] {
  if (cx === 0 && cy === 0) return [homeX, homeY];
  const s = cellPx();
  for (let k = 0; k < 10; k++) {
    const x = (cx - 0.25 + 0.5 * hash(cx, cy, 2 * k)) * s;
    const y = (cy - 0.25 + 0.5 * hash(cx, cy, 2 * k + 1)) * s;
    if (clearOf(x, y, 240)) return [x, y];
  }
  return [(cx - 0.25 + 0.5 * hash(cx, cy, 99)) * s, (cy - 0.25 + 0.5 * hash(cx, cy, 98)) * s];
}

/** Home's cell is the one round the origin, so cell (0, 0) spans -½ to ½ of a cell. */
const cellAt = (x: number, y: number): [number, number] => {
  const s = cellPx();
  return [Math.floor(x / s + 0.5), Math.floor(y / s + 0.5)];
};

export function regionOf(cx: number, cy: number): Region {
  const key = `${CONFIG.size}:${cx},${cy}`;
  let r = regions.get(key);
  if (r) return r;
  const [x, y] = siteOf(cx, cy);
  const home = cx === 0 && cy === 0;
  const lit = home || saved.lit.includes(key);
  r = { key, cx, cy, x, y, home, fill: saved.fills[key] ?? 0, lit, since: Infinity };
  // The first beacon you meet is half full (onboarding.md), the nearest to home.
  if (!lit && !(key in saved.fills) && isFirst(cx, cy)) r.fill = CONFIG.cost / 2;
  regions.set(key, r);
  return r;
}

function isFirst(cx: number, cy: number): boolean {
  if (Math.abs(cx) + Math.abs(cy) !== 1) return false;
  let best = '';
  let bestD = Infinity;
  for (const [a, b] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const) {
    const [x, y] = siteOf(a, b);
    const d = Math.hypot(x - homeX, y - homeY);
    if (d < bestD) {
      bestD = d;
      best = `${a},${b}`;
    }
  }
  return best === `${cx},${cy}`;
}

/** Clips polygon `poly` (flat x, y) to the side of the line through `m` facing away from `u`. */
function clip(poly: number[], mx: number, my: number, ux: number, uy: number): number[] {
  const out: number[] = [];
  const n = poly.length / 2;
  const side = (i: number): number => ((poly[2 * i] ?? 0) - mx) * ux + ((poly[2 * i + 1] ?? 0) - my) * uy;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const a = side(i);
    const b = side(j);
    if (a <= 0) out.push(poly[2 * i] ?? 0, poly[2 * i + 1] ?? 0);
    if ((a <= 0) !== (b <= 0)) {
      const t = a / (a - b);
      const ax = poly[2 * i] ?? 0;
      const ay = poly[2 * i + 1] ?? 0;
      out.push(ax + ((poly[2 * j] ?? 0) - ax) * t, ay + ((poly[2 * j + 1] ?? 0) - ay) * t);
    }
  }
  return out;
}

const reachOf = (): number => CONFIG.radius;

/* ============ feeding (each sim step) ============ */

export interface Feeding {
  /** The beacon being fed, or none. */
  region: Region | undefined;
  /** The nearest unlit beacon, for the chip and Show me. */
  nearest: Region | undefined;
  nearestD: number;
}
export const feeding: Feeding = { region: undefined, nearest: undefined, nearestD: Infinity };
/** Card: the beacon whose card is open and whether Feed is on. */
export const card = { region: undefined as Region | undefined, on: false };

/** Lit just now: main.ts starts the moment's camera. */
let justLit: Region | undefined;
export const takeJustLit = (): Region | undefined => {
  const r = justLit;
  justLit = undefined;
  return r;
};

export function step(
  dt: number,
  leader: { x: number; y: number; speed: number },
  pool: { get(): number; take(n: number): void },
): void {
  const [ccx, ccy] = cellAt(leader.x, leader.y);
  feeding.nearest = undefined;
  feeding.nearestD = Infinity;
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      const r = regionOf(ccx + dx, ccy + dy);
      if (r.home || r.lit) continue;
      const d = Math.hypot(r.x - leader.x, r.y - leader.y);
      if (d < feeding.nearestD) {
        feeding.nearestD = d;
        feeding.nearest = r;
      }
    }
  const r = feeding.nearest;
  let ok = !!r && feeding.nearestD < CONFIG.reach;
  if (ok && CONFIG.feed === 'stop') ok = leader.speed < CONFIG.stopSpeed;
  if (ok && CONFIG.feed === 'card') ok = card.on && card.region === r;
  feeding.region = undefined;
  if (!ok || !r) return;
  const n = Math.min(CONFIG.rate * dt, pool.get(), CONFIG.cost - r.fill);
  if (n <= 0) return;
  pool.take(n);
  r.fill += n;
  feeding.region = r;
  saved.fills[r.key] = r.fill;
  if (r.fill >= CONFIG.cost - 1e-6) {
    r.fill = CONFIG.cost;
    r.lit = true;
    r.since = 0;
    saved.lit.push(r.key);
    justLit = r;
    if (card.region === r) card.on = false;
  }
  saveSoon();
}

let saveTimer = 0;
function saveSoon(): void {
  if (saveTimer) return;
  saveTimer = window.setTimeout(() => {
    saveTimer = 0;
    onSave(saved);
  }, 500);
}

/* ============ drawing (each frame, from the play scene) ============ */

interface FxLike {
  light(x: number, y: number, radius: number, strength: number): void;
}
interface CameraLike {
  x: number;
  y: number;
  zoom: number;
}

let camera: CameraLike | undefined;
const beaconLayer = new Container({ label: 'ui017 beacons' });
const glowLayer = new Container({ label: 'ui017 glows', blendMode: 'add' });
const shapes = new Graphics();
const fronts = new Graphics({ blendMode: 'add' });
beaconLayer.addChild(glowLayer, shapes);
/** Over the darkness: the wave's front and the light you pour in. */
const frontLayer = new Container({ label: 'ui017 fronts' });
frontLayer.addChild(fronts);
const glowSprites: Sprite[] = [];
let glowTex: Texture | undefined;
let usedGlows = 0;
/** Light carried from you to the beacon while feeding: world points with an age. */
const motes: { x0: number; y0: number; age: number; seed: number }[] = [];
let moteClock = 0;
let clock = 0;

export function setCamera(c: CameraLike): void {
  camera = c;
}
export const getCamera = (): CameraLike | undefined => camera;

/**
 * Puts the beacons under the darkness, so nothing shows where you have never been (rev 3), and the
 * wave's front over it.
 */
export function attach(root: Container): void {
  const dark = root.children.findIndex((c) => c.label === 'UI-017 darkness');
  root.addChildAt(frontLayer, dark >= 0 ? dark + 1 : root.children.length);
  root.addChildAt(beaconLayer, dark >= 0 ? dark : root.children.length);
}

function glowTexture(): Texture {
  if (glowTex) return glowTex;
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
  glowTex = Texture.from(canvas);
  return glowTex;
}

function glow(x: number, y: number, radius: number, alpha: number, tint: number): void {
  if (alpha <= 0.002) return;
  let s = glowSprites[usedGlows];
  if (!s) {
    s = new Sprite({ texture: glowTexture(), anchor: 0.5, blendMode: 'add' });
    glowSprites.push(s);
    glowLayer.addChild(s);
  }
  usedGlows++;
  s.visible = true;
  s.position.set(x, y);
  s.width = s.height = radius * 2;
  s.alpha = Math.min(1, alpha);
  s.tint = tint;
}

const easeOut = (t: number): number => 1 - (1 - t) * (1 - t) * (1 - t);
const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

/** How far the lit circle has grown (0 to 1) and the wave's front (1 at the start, 0 done). */
function litShape(r: Region): { scale: number; front: number } {
  if (!r.lit) return { scale: 0, front: 0 };
  if (r.since === Infinity) return { scale: 1, front: 0 };
  const since = r.since - (CONFIG.zoomOut && !reducedNow ? WAVE_DELAY : 0);
  if (since < 0) return { scale: 0, front: 0 };
  const t = clamp01(since / WAVE_TIME);
  // With reduced motion the circle is there at once, with no front.
  if (reducedNow) return { scale: 1, front: 0 };
  return { scale: easeOut(t), front: t < 1 ? 1 - t : 0 };
}
let reducedNow = false;

/**
 * The lit beacons near the camera, as bright places for the darkness: world x, y and reach. Home
 * isn't one of them (main.ts lights home).
 */
export function pushLit(out: { x: number; y: number; r: number }[], w: number, h: number): void {
  if (!camera) return;
  const halfW = w / 2 / camera.zoom + CONFIG.radius;
  const halfH = h / 2 / camera.zoom + CONFIG.radius;
  const [ax, ay] = cellAt(camera.x - halfW, camera.y - halfH);
  const [bx, by] = cellAt(camera.x + halfW, camera.y + halfH);
  for (let cy = ay; cy <= by; cy++)
    for (let cx = ax; cx <= bx; cx++) {
      const r = regionOf(cx, cy);
      if (r.home || !r.lit) continue;
      const shape = litShape(r);
      if (shape.scale > 0) out.push({ x: r.x, y: r.y, r: CONFIG.radius * shape.scale });
    }
}

export function frame(
  fx: FxLike,
  sx: (x: number) => number,
  sy: (y: number) => number,
  zoom: number,
  w: number,
  h: number,
  seconds: number,
  reduced: boolean,
): void {
  clock += seconds;
  reducedNow = reduced;
  shapes.clear();
  fronts.clear();
  usedGlows = 0;
  if (!camera) return;
  const halfW = w / 2 / zoom + CONFIG.radius;
  const halfH = h / 2 / zoom + CONFIG.radius;
  const [ax, ay] = cellAt(camera.x - halfW, camera.y - halfH);
  const [bx, by] = cellAt(camera.x + halfW, camera.y + halfH);
  for (let cy = ay; cy <= by; cy++)
    for (let cx = ax; cx <= bx; cx++) {
      const r = regionOf(cx, cy);
      if (r.home) continue;
      if (r.since !== Infinity) r.since += seconds;
      if (r.since > WAVE_DELAY + WAVE_TIME + 1) r.since = Infinity;
      const shape = litShape(r);
      // The wave's front: a thin bright ring where the light has reached.
      if (shape.front > 0 && shape.scale > 0)
        fronts
          .circle(sx(r.x), sy(r.y), CONFIG.radius * shape.scale * zoom)
          .stroke({ width: 2, color: LIT, alpha: 0.6 * shape.front });
      drawBeacon(r, fx, sx(r.x), sy(r.y), zoom, reduced);
    }
  drawMotes(sx, sy, zoom, seconds);
  for (let i = usedGlows; i < glowSprites.length; i++) {
    const g = glowSprites[i];
    if (g) g.visible = false;
  }
}

function drawBeacon(r: Region, fx: FxLike, x: number, y: number, zoom: number, reduced: boolean): void {
  const rad = Math.max(BEACON_MIN_PX, BEACON_R * zoom);
  const f = clamp01(r.fill / CONFIG.cost);
  const breathe = reduced ? 0 : Math.sin(clock * 1.6 + r.cx * 1.3 + r.cy * 0.7);
  const flare = r.lit && r.since < FLARE_TIME ? 1 - r.since / FLARE_TIME : 0;
  const feedingThis = feeding.region === r;
  // Light on the light map (off here: the darkness is darkness.ts's).
  fx.light(x, y, rad * (r.lit ? 10 : 4 + 4 * f), r.lit ? 1 : 0.18 + 0.4 * f);
  if (flare > 0) {
    fx.light(x, y, rad * 40 * (1 - flare * 0.5), flare);
    glow(x, y, rad * (8 + 30 * (1 - flare)), 0.9 * flare, LIT);
  }
  if (feedingThis) glow(x, y, rad * 3.2, 0.35 + 0.1 * breathe, GOLD);
  if (r.lit) glow(x, y, rad * (5.5 + 0.4 * breathe), 0.55, GOLD);
  else if (f > 0) glow(x, y, rad * (2 + 2 * f), 0.15 + 0.35 * f, GOLD);
  else glow(x, y, rad * 2.2, 0.08, DEAD);

  if (CONFIG.look === 'ember') {
    shapes.circle(x, y, rad).fill({ color: DEAD_CORE, alpha: 0.95 });
    shapes.circle(x, y, rad).stroke({ width: 1.5, color: r.lit ? GOLD : DEAD, alpha: r.lit ? 0.9 : 0.6 });
    if (r.lit) {
      shapes.circle(x, y, rad * (0.8 + 0.03 * breathe)).fill({ color: LIT, alpha: 1 });
    } else if (f > 0) {
      shapes.circle(x, y, rad * 0.8 * Math.sqrt(f) * (1 + 0.04 * breathe)).fill({ color: GOLD, alpha: 0.95 });
    }
  } else if (CONFIG.look === 'ring') {
    const core = rad * 0.5;
    shapes.circle(x, y, core).fill({ color: r.lit ? LIT : DEAD_CORE, alpha: 1 });
    if (!r.lit) shapes.circle(x, y, core).stroke({ width: 1.2, color: DEAD, alpha: 0.6 });
    const ringR = rad * 1.05;
    const width = Math.max(2, rad * 0.22);
    if (r.lit) {
      shapes.circle(x, y, ringR).stroke({ width, color: GOLD, alpha: 1 });
      // A slow tick round the lit ring.
      const a = reduced ? -Math.PI / 2 : clock * 0.6;
      shapes.circle(x + Math.cos(a) * ringR, y + Math.sin(a) * ringR, width * 0.9).fill({ color: LIT, alpha: 1 });
    } else {
      const gap = 0.16;
      const per = (Math.PI * 2) / RING_SEGMENTS;
      const filled = f * RING_SEGMENTS;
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
    }
  } else {
    // Crystal: a diamond, filling from the bottom; lit, it shines with four thin rays.
    const hw = rad * 0.75;
    const hh = rad * 1.25;
    const diamond = [x, y - hh, x + hw, y, x, y + hh, x - hw, y];
    shapes.poly(diamond, true).fill({ color: DEAD_CORE, alpha: 0.95 });
    if (r.lit) {
      shapes.poly(diamond, true).fill({ color: LIT, alpha: 1 });
      const len = rad * (3 + 0.4 * breathe);
      for (const [dx, dy] of [
        [0, -1],
        [1, 0],
        [0, 1],
        [-1, 0],
      ] as const) {
        const lx = dx ? len * 0.7 : 0;
        const ly = dy ? len : 0;
        fronts
          .moveTo(x + dx * hw * 1.1, y + dy * hh * 1.05)
          .lineTo(x + dx * lx, y + dy * ly)
          .stroke({ width: 1.5, color: LIT, alpha: 0.7 });
      }
    } else if (f > 0) {
      const level = y + hh - 2 * hh * f;
      const part = clip(diamond, x, level, 0, -1);
      if (part.length >= 6) shapes.poly(part, true).fill({ color: GOLD, alpha: 0.95 });
    }
    shapes.poly(diamond, true).stroke({ width: 1.5, color: r.lit ? GOLD : DEAD, alpha: r.lit ? 0.9 : 0.7 });
  }
}

/** While feeding: small motes of light fly from you to the beacon. */
let you = { x: 0, y: 0 };
export function setYou(x: number, y: number): void {
  you = { x, y };
}
function drawMotes(sx: (x: number) => number, sy: (y: number) => number, zoom: number, seconds: number): void {
  const r = feeding.region;
  if (r) {
    moteClock += seconds;
    const every = 1 / (16 + CONFIG.rate / 25);
    while (moteClock > every) {
      moteClock -= every;
      motes.push({ x0: you.x, y0: you.y, age: 0, seed: Math.random() });
    }
  } else moteClock = 0;
  const target = r ?? feeding.nearest;
  const life = 0.6;
  for (let i = motes.length - 1; i >= 0; i--) {
    const m = motes[i];
    if (!m) continue;
    m.age += seconds;
    if (m.age > life || !target) {
      motes.splice(i, 1);
      continue;
    }
    const t = m.age / life;
    const e = t * t;
    // A slight bow to one side, each its own.
    const bow = (m.seed - 0.5) * 0.6 * Math.sin(Math.PI * t);
    const dx = target.x - m.x0;
    const dy = target.y - m.y0;
    const wx = m.x0 + dx * e - dy * bow;
    const wy = m.y0 + dy * e + dx * bow;
    const size = Math.max(1, 1.5 * Math.min(1.4, zoom));
    const a = Math.min(1, t * 6) * (1 - t * 0.4);
    fronts.circle(sx(wx), sy(wy), size).fill({ color: LIT, alpha: a });
  }
}

/** The zoom out after a beacon lights: the zoom that shows its whole region. */
export function regionZoom(w: number, h: number): number {
  return Math.min(w, h) / 2 / (reachOf() * 1.1);
}
