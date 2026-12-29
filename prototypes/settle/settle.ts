/**
 * Mockup UI-019 rev 1's first planet (PH4.4, WLD-20, OUT-02, DEC-0110, DEC-0064). Everything here
 * is the mockup's own: build.mjs hooks it into the real play scene (`UNDER` and `OVER` join the
 * scene's layers, `setCamera`, `look`, `frame`), and main.ts calls `step` after each sim step.
 *
 * Before you settle, the start planet is drawn as an empty ring 1 planet (rose) and lights
 * nothing. You settle it as `settle` says (Stop beside it, Orbit it once, or Land on it gently);
 * then it is home: drawn as `home` says (Glow, Rim, Lights), its light grows out with a wave
 * (sight.homeLight, 0 until then), and it makes a new spark every `every` seconds while fewer
 * than `holds` wait round it. New sparks come as `birth` says (Rise, Bud, Flare) and wait in
 * orbit: they are the sim's own LONE sparks, moved here each step, so a group passing within
 * reach takes them in as it takes any left-behind spark (FLK-11), with the found glint.
 */
import { Container, Graphics, Sprite, Texture } from 'pixi.js';

export type StartId = 'beside' | 'near' | 'far';
export type SettleId = 'stop' | 'orbit' | 'land';
export type HomeId = 'glow' | 'rim' | 'lights';
export type BirthId = 'rise' | 'bud' | 'flare';

export const CONFIG = {
  settle: 'stop' as SettleId,
  home: 'glow' as HomeId,
  birth: 'rise' as BirthId,
  /** Seconds between new sparks. */
  every: 10,
  /** How many sparks can wait round home: it makes none while this many wait (OUT-15). */
  holds: 20,
  /** Sparks that go down into the planet when you settle it (its first people). */
  stay: 0,
  /** Stop and Orbit: how close, px past its surface. */
  reach: 160,
  /** Stop: how long you stay stopped beside it, s. */
  holdTime: 2,
  /** Under this speed, px/s, you count as stopped (Stop) or landing gently (Land). */
  stopSpeed: 30,
  landSpeed: 90,
  /** Home's light once settled, px past its surface (sight.homeLight). */
  light: 1500,
};

/** The planet's looks in the play scene (sim/rocks.ts, render/textures.ts). */
const START_LOOK = 3;
/** Ring 1's rose: an empty planet like the others near home. */
const EMPTY_LOOK = 6;

const GOLD = 0xffd27a;
const WARM = 0xffe6b8;
const WHITE = 0xfff6e6;
const WAVE_TIME = 2.8;
const WAVE_DELAY = 1;
const FLARE_TIME = 1.6;
/** Waiting sparks circle this far past the surface, px, give or take. */
const ORBIT_GAP = 42;
const ORBIT_SPREAD = 26;
const TAU = Math.PI * 2;

export const UNDER = new Container({ label: 'ui019 under' });
export const OVER = new Container({ label: 'ui019 over' });
const underG = new Graphics();
const overG = new Graphics();
const glowTex = radial();
const aura = new Sprite({ texture: glowTex, anchor: 0.5, blendMode: 'add', alpha: 0 });
const flareSprite = new Sprite({ texture: glowTex, anchor: 0.5, blendMode: 'add', alpha: 0 });
const lightSprites: Sprite[] = [];
const budSprites: Sprite[] = [];
UNDER.addChild(aura, underG);
OVER.addChild(flareSprite, overG);

function radial(): Texture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.25, 'rgba(255,255,255,0.45)');
    g.addColorStop(0.6, 'rgba(255,255,255,0.1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  return Texture.from(canvas);
}

function pooled(list: Sprite[], parent: Container, k: number): Sprite {
  let s = list[k];
  if (!s) {
    s = new Sprite({ texture: glowTex, anchor: 0.5, blendMode: 'add' });
    list[k] = s;
    parent.addChild(s);
  }
  s.visible = true;
  return s;
}
const hideFrom = (list: Sprite[], k: number): void => {
  for (let i = k; i < list.length; i++) (list[i] as Sprite).visible = false;
};

/* ============ the world the mockup plays in ============ */

export interface World {
  x: number;
  y: number;
  r: number;
}
/** The sim's spark arrays this layer moves (the state's own). */
export interface Sparks {
  posX: Float32Array;
  posY: Float32Array;
  velX: Float32Array;
  velY: Float32Array;
  light: Float32Array;
  group: Uint8Array;
  loose: Float32Array;
}
export interface You {
  x: number;
  y: number;
  speed: number;
}
/** One of your groups this step: its middle and how fast that middle moves. */
export interface GroupNow {
  x: number;
  y: number;
  speed: number;
}

const LONE = 255;
const GONE = 254;

let home: World = { x: 0, y: 0, r: 52 };
let sparks: Sparks | undefined;
let camera: { x: number; y: number; zoom: number } | undefined;
/** Sparks kept back, out of play, that home makes into new sparks. */
let reserve: number[] = [];

export type Phase = 'empty' | 'home';
interface Waiting {
  i: number;
  /** Where it circles: angle, rad; radius, px from the middle; rad/s. */
  a: number;
  orbit: number;
  spin: number;
  /** Seconds since it was born, and the radius it set out from. */
  age: number;
  from: number;
  /** Bud: still swelling on the surface, out of play. */
  bud: boolean;
}
interface Diver {
  x: number;
  y: number;
  age: number;
}

export const S = {
  phase: 'empty' as Phase,
  /** 0 to 1: how far settling has gone (Stop's hold, Orbit's lap). */
  progress: 0,
  /** Seconds since home was settled (Infinity before). */
  since: Infinity,
  /** Seconds until the next spark. */
  next: 0,
  waiting: [] as Waiting[],
  made: 0,
  /** Orbit: the angle swept round it so far, rad, and the last angle seen. */
  swept: 0,
  lastA: NaN,
  /** Sparks diving into the planet as you settle it (Stay). */
  divers: [] as Diver[],
  /** The planet's flare for a Flare birth, s left. */
  pulse: 0,
  clock: 0,
};

export function setWorld(w: World, s: Sparks, kept: number[]): void {
  home = w;
  sparks = s;
  reserve = kept;
}
export function setCamera(c: { x: number; y: number; zoom: number }): void {
  camera = c;
}
export function getCamera(): { x: number; y: number; zoom: number } | undefined {
  return camera;
}
export const waitingCount = (): number => S.waiting.length;

/** The look the play scene draws the start planet with: empty rose, then gold for Glow. */
export function look(l: number): number {
  if (l !== START_LOOK) return l;
  return S.phase === 'home' && CONFIG.home === 'glow' && S.since > 0.35 ? START_LOOK : EMPTY_LOOK;
}

/** How far home lights now, px past its surface: nothing until settled, then the wave. */
export function lightNow(): number {
  if (S.phase !== 'home') return 0;
  const t = Math.max(0, (S.since - WAVE_DELAY) / WAVE_TIME);
  if (t >= 1) return CONFIG.light;
  const ease = 1 - (1 - t) ** 3;
  return CONFIG.light * ease;
}

let justSettled = false;
export function takeJustSettled(): boolean {
  const s = justSettled;
  justSettled = false;
  return s;
}

/** Settle now (the debug button and Show me's last resort). */
export function settle(followers: number[] = []): void {
  if (S.phase === 'home') return;
  S.phase = 'home';
  S.since = 0;
  S.progress = 1;
  S.next = Math.min(CONFIG.every, 3);
  justSettled = true;
  // Stay: the followers nearest the planet dive into it.
  if (!sparks) return;
  const ss = sparks;
  const near = followers
    .filter((i) => ss.group[i] === 0)
    .sort((a, b) => dist(ss, a) - dist(ss, b))
    .slice(0, CONFIG.stay);
  for (const i of near) {
    S.divers.push({ x: ss.posX[i] ?? 0, y: ss.posY[i] ?? 0, age: 0 });
    ss.group[i] = GONE;
  }
}
const dist = (s: Sparks, i: number): number =>
  Math.hypot((s.posX[i] ?? 0) - home.x, (s.posY[i] ?? 0) - home.y);

/** Back to an empty planet: waiting sparks leave play again. */
export function unsettle(): void {
  if (sparks) for (const w of S.waiting) {
    sparks.group[w.i] = GONE;
    reserve.push(w.i);
  }
  S.phase = 'empty';
  S.progress = 0;
  S.since = Infinity;
  S.waiting = [];
  S.swept = 0;
  S.lastA = NaN;
  S.divers = [];
}

/**
 * One sim step: settling, then home making and moving its waiting sparks. `you` is your spark,
 * `groups` the middles of your groups (yours first).
 */
export function step(dt: number, you: You, groups: GroupNow[], followers: () => number[]): void {
  S.clock += dt;
  if (S.phase === 'empty') stepSettle(dt, you, groups, followers);
  else stepHome(dt);
  for (const d of S.divers) d.age += dt;
  S.divers = S.divers.filter((d) => d.age < 1.2);
  S.pulse = Math.max(0, S.pulse - dt);
}

function stepSettle(dt: number, you: You, groups: GroupNow[], followers: () => number[]): void {
  const surface = (x: number, y: number): number => Math.hypot(x - home.x, y - home.y) - home.r;
  if (CONFIG.settle === 'stop') {
    const still = groups.some((g) => surface(g.x, g.y) < CONFIG.reach && g.speed < CONFIG.stopSpeed);
    S.progress = still
      ? Math.min(1, S.progress + dt / Math.max(0.1, CONFIG.holdTime))
      : Math.max(0, S.progress - dt / 0.6);
  } else if (CONFIG.settle === 'orbit') {
    const g = groups[0];
    if (g && surface(g.x, g.y) < CONFIG.reach) {
      const a = Math.atan2(g.y - home.y, g.x - home.x);
      if (!Number.isNaN(S.lastA)) {
        let d = a - S.lastA;
        if (d > Math.PI) d -= TAU;
        if (d < -Math.PI) d += TAU;
        S.swept += d;
      }
      S.lastA = a;
    } else {
      S.lastA = NaN;
      S.swept *= Math.max(0, 1 - dt / 1.5);
    }
    S.progress = Math.min(1, Math.abs(S.swept) / TAU);
  } else {
    // Land: your spark touches it gently (a hard landing just bounces, as on any planet).
    const touching = surface(you.x, you.y) < 16;
    S.progress = touching && you.speed < CONFIG.landSpeed ? 1 : 0;
  }
  if (S.progress >= 1) settle(followers());
}

function stepHome(dt: number): void {
  S.since += dt;
  if (!sparks) return;
  const ss = sparks;
  // Making sparks: only while fewer than `holds` wait (OUT-15), and only once the light is out.
  if (S.since > WAVE_DELAY && S.waiting.length < CONFIG.holds && reserve.length > 0) {
    S.next -= dt;
    if (S.next <= 0) {
      S.next = Math.max(0.5, CONFIG.every);
      born(ss);
    }
  } else S.next = Math.max(S.next, Math.min(CONFIG.every, 2));
  // Waiting sparks circle home until a group takes them in (the sim sets their group).
  const keep: Waiting[] = [];
  for (const w of S.waiting) {
    w.age += dt;
    if (w.bud) {
      if (w.age >= budTime()) {
        w.bud = false;
        w.age = 0;
        ss.group[w.i] = LONE;
        ss.loose[w.i] = 0;
      } else {
        keep.push(w);
        continue;
      }
    }
    if (ss.group[w.i] !== LONE) continue; // taken in: it's yours now
    w.a += w.spin * dt;
    const r = radiusAt(w);
    const x = home.x + Math.cos(w.a) * r;
    const y = home.y + Math.sin(w.a) * r;
    ss.velX[w.i] = (x - (ss.posX[w.i] ?? x)) / dt;
    ss.velY[w.i] = (y - (ss.posY[w.i] ?? y)) / dt;
    ss.posX[w.i] = x;
    ss.posY[w.i] = y;
    ss.light[w.i] = 100;
    keep.push(w);
  }
  S.waiting = keep;
}

const budTime = (): number => 2.6;

/** How far out a waiting spark is now: lifting from the surface to its orbit, by `birth`. */
function radiusAt(w: Waiting): number {
  const t = w.age;
  switch (CONFIG.birth) {
    case 'rise': {
      const u = Math.min(1, t / 3);
      return w.from + (w.orbit - w.from) * (u * u * (3 - 2 * u));
    }
    case 'bud': {
      const u = Math.min(1, t / 1.6);
      return w.from + (w.orbit - w.from) * (1 - (1 - u) ** 3);
    }
    case 'flare': {
      // Flung out past its orbit fast, then drawn back into it.
      const out = w.orbit + 90;
      if (t < 0.45) return w.from + (out - w.from) * (1 - (1 - t / 0.45) ** 2);
      const u = Math.min(1, (t - 0.45) / 1.8);
      return out + (w.orbit - out) * (u * u * (3 - 2 * u));
    }
  }
}

function born(ss: Sparks): void {
  const i = reserve.pop();
  if (i === undefined) return;
  S.made++;
  const a = Math.random() * TAU;
  const w: Waiting = {
    i,
    a,
    orbit: home.r + ORBIT_GAP + (Math.random() - 0.5) * ORBIT_SPREAD,
    spin: (0.18 + Math.random() * 0.12) * (Math.random() < 0.5 ? -1 : 1),
    age: 0,
    from: home.r + 2,
    bud: CONFIG.birth === 'bud',
  };
  // Flare: they all turn one way, flung out round the planet as it pulses.
  if (CONFIG.birth === 'flare') {
    w.spin = Math.abs(w.spin);
    S.pulse = 0.7;
  }
  ss.posX[i] = home.x + Math.cos(a) * w.from;
  ss.posY[i] = home.y + Math.sin(a) * w.from;
  ss.velX[i] = 0;
  ss.velY[i] = 0;
  ss.light[i] = 100;
  ss.loose[i] = 0;
  ss.group[i] = w.bud ? GONE : LONE;
  S.waiting.push(w);
}

/* ============ drawing ============ */

const lightSpots: { a: number; d: number; p: number }[] = [];
for (let k = 0; k < 48; k++) {
  // Spread over the disc, a little thicker toward the lit upper left.
  const a = k * 2.399963 + 0.3;
  const d = Math.sqrt((k + 0.5) / 48) * 0.84;
  lightSpots.push({ a, d, p: (k * 0.618) % 1 });
}

export function frame(
  sx: (x: number) => number,
  sy: (y: number) => number,
  zoom: number,
  seconds: number,
  reduced: boolean,
): void {
  underG.clear();
  overG.clear();
  const x = sx(home.x);
  const y = sy(home.y);
  const r = home.r * zoom;
  const px = Math.max(1, zoom);
  let lights = 0;
  let buds = 0;

  if (S.phase === 'empty') {
    aura.alpha = 0;
    flareSprite.alpha = 0;
    if (S.progress > 0.01 && CONFIG.settle !== 'land') {
      // The settling arc: a thin gold ring that closes as you stay.
      const ringR = r + Math.max(6, 10 * Math.min(1, zoom));
      underG.circle(x, y, ringR).stroke({ width: 1.2, color: GOLD, alpha: 0.18 });
      underG
        .moveTo(x, y - ringR)
        .arc(x, y, ringR, -Math.PI / 2, -Math.PI / 2 + TAU * S.progress)
        .stroke({ width: 2.4, color: GOLD, alpha: 0.95, cap: 'round' });
    }
  } else {
    const t = S.since;
    const breathe = reduced ? 0 : Math.sin(seconds * 1.3);
    const pulse = S.pulse > 0 ? Math.sin((S.pulse / 0.7) * Math.PI) : 0;
    // The settle flare: bright over the change of colour, then fading.
    const f = t / FLARE_TIME;
    flareSprite.visible = f < 1;
    if (f < 1) {
      flareSprite.position.set(x, y);
      flareSprite.width = flareSprite.height = r * (2.6 + 5 * f);
      flareSprite.alpha = (reduced ? 0.5 : 1) * (f < 0.18 ? f / 0.18 : 1 - (f - 0.18) / 0.82);
      flareSprite.tint = WHITE;
    }
    aura.position.set(x, y);
    aura.tint = GOLD;
    if (CONFIG.home === 'glow') {
      aura.width = aura.height = r * (4.4 + 0.25 * breathe + 1.2 * pulse);
      aura.alpha = Math.min(1, 0.5 + 0.06 * breathe + 0.4 * pulse) * Math.min(1, t / 0.5);
      underG.circle(x, y, r).stroke({ width: 1.6, color: WARM, alpha: 0.9 });
    } else if (CONFIG.home === 'rim') {
      aura.width = aura.height = r * (3 + 0.8 * pulse);
      aura.alpha = (0.22 + 0.4 * pulse) * Math.min(1, t / 0.5);
      underG.circle(x, y, r + 2.5).stroke({ width: 2, color: GOLD, alpha: 0.95 });
      underG.circle(x, y, r + 8 + 1.5 * breathe).stroke({ width: 1, color: GOLD, alpha: 0.32 });
    } else {
      // Lights: gold lights on its surface, one more for each spark waiting.
      aura.width = aura.height = r * (2.8 + 0.8 * pulse);
      aura.alpha = (0.16 + 0.35 * pulse) * Math.min(1, t / 0.5);
      underG.circle(x, y, r).stroke({ width: 1.3, color: GOLD, alpha: 0.55 });
      const n = Math.min(lightSpots.length, 6 + S.waiting.length * 2);
      const shown = Math.min(n, Math.floor(t * 8));
      for (let k = 0; k < shown; k++) {
        const s = lightSpots[k] as { a: number; d: number; p: number };
        const lx = x + Math.cos(s.a) * s.d * r;
        const ly = y + Math.sin(s.a) * s.d * r;
        const tw = reduced ? 1 : 0.75 + 0.25 * Math.sin(seconds * 2.1 + s.p * 9);
        underG.circle(lx, ly, Math.max(0.9, 1.3 * Math.min(1.6, zoom))).fill({ color: WHITE, alpha: 0.95 * tw });
        const g = pooled(lightSprites, UNDER, lights++);
        g.position.set(lx, ly);
        g.width = g.height = Math.max(6, 9 * Math.min(1.6, zoom));
        g.tint = GOLD;
        g.alpha = 0.55 * tw;
      }
    }
    // The wave: home's light grows out from it, a thin bright ring at its front.
    const wt = (t - WAVE_DELAY) / WAVE_TIME;
    if (wt > 0 && wt < 1 && !reduced) {
      const front = (home.r + lightNow()) * zoom;
      overG.circle(x, y, front).stroke({ width: 2, color: WARM, alpha: 0.55 * (1 - wt) });
      overG.circle(x, y, front * 0.985).stroke({ width: 6, color: GOLD, alpha: 0.12 * (1 - wt) });
    }
    // Buds swelling on the surface.
    for (const w of S.waiting) {
      if (!w.bud) continue;
      const u = Math.min(1, w.age / budTime());
      const bx = x + Math.cos(w.a) * (r + 1 * px);
      const by = y + Math.sin(w.a) * (r + 1 * px);
      underG.circle(bx, by, Math.max(0.8, (0.6 + 2.6 * u) * Math.min(1.6, zoom))).fill({ color: WHITE, alpha: 0.5 + 0.5 * u });
      const g = pooled(budSprites, OVER, buds++);
      g.position.set(bx, by);
      g.width = g.height = Math.max(5, (6 + 18 * u) * Math.min(1.6, zoom));
      g.tint = GOLD;
      g.alpha = 0.3 + 0.5 * u + (reduced ? 0 : 0.15 * Math.sin(seconds * 9) * u);
    }
    // A glint as each spark leaves the surface (Bud: as it pops; Rise and Flare: as it's made).
    for (const w of S.waiting) {
      if (w.bud || w.age > 0.6) continue;
      const u = w.age / 0.6;
      const bx = x + Math.cos(w.a) * (r + 2);
      const by = y + Math.sin(w.a) * (r + 2);
      overG.circle(bx, by, (3 + 12 * (1 - (1 - u) ** 2)) * Math.min(1.6, zoom)).stroke({ width: 1.2, color: WARM, alpha: 0.8 * (1 - u) });
    }
  }
  // Sparks diving in as you settle (Stay).
  for (const d of S.divers) {
    const u = Math.min(1, d.age / 1.1);
    const e = u * u;
    const dx = sx(d.x + (home.x - d.x) * e);
    const dy = sy(d.y + (home.y - d.y) * e);
    overG.circle(dx, dy, Math.max(1.2, 2.2 * Math.min(1.6, zoom)) * (1 - 0.6 * u)).fill({ color: WHITE, alpha: 1 - u * 0.7 });
  }
  hideFrom(lightSprites, lights);
  hideFrom(budSprites, buds);
}
