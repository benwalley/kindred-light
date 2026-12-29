/**
 * Mockup UI-019 rev 2's first planet (PH4.4, WLD-20, OUT-02, DEC-0110, DEC-0119, DEC-0120). Everything
 * here is the mockup's own: build.mjs hooks it into the real play scene (`UNDER` and `OVER` join
 * the scene's layers, `setCamera`, `look`, `frame`, and `wave` in place of a lit beacon's thin front),
 * and main.ts calls `step` after each sim step and `putOn` / `takeOff` from the planet card.
 *
 * Before you settle, the start planet is drawn as an empty ring 1 planet (rose) and lights
 * nothing. Put one spark on it (the planet card, DEC-0119): the spark flies down into a ring
 * just above its surface, a gold settling ring closes round it, then it glows as home (Glow) and
 * its light spreads as a wave of energy (`wave`, DEC-0120). Home buds a new spark every `every`
 * seconds (Bud) while fewer than `holds` are on it. Sparks on the planet are drawn here, one tight
 * ring, evenly spaced, each wobbling at its own pace; out of play in the sim (kept back), so no
 * passing group takes them in. Taken off, they come back into play as sim sparks.
 */
import { Container, Graphics, Sprite, Texture } from 'pixi.js';

export type StartId = 'beside' | 'near' | 'far';
export type WaveId = 'shimmer' | 'crackle' | 'swirl';
export type ColourId = 'blue' | 'green' | 'purple' | 'gold';

export const CONFIG = {
  wave: 'shimmer' as WaveId,
  colour: 'blue' as ColourId,
  /** Seconds between new sparks. */
  every: 10,
  /** How many sparks it holds: it buds none while this many are on it (OUT-15). */
  holds: 20,
  /** Seconds the gold settling ring takes to close. */
  settleTime: 2.5,
  /** Home's light once settled, px past its surface (sight.homeLight). */
  light: 1500,
  /** The wave: seconds it takes to spread, and how long it waits (for the zoom out). */
  waveTime: 2.8,
  waveDelay: 1,
};

export const COLOURS: Record<ColourId, { main: number; hot: number; deep: number }> = {
  blue: { main: 0x4fb4ff, hot: 0xdff3ff, deep: 0x2a5cff },
  green: { main: 0x3dffa0, hot: 0xe2fff0, deep: 0x00b38a },
  purple: { main: 0xb36bff, hot: 0xf1e2ff, deep: 0x6a2cff },
  gold: { main: 0xffbf47, hot: 0xfff3d6, deep: 0xff7a1a },
};

/** The planet's looks in the play scene (sim/rocks.ts, render/textures.ts). */
const START_LOOK = 3;
/** Ring 1's rose: an empty planet like the others near home. */
const EMPTY_LOOK = 6;

const GOLD = 0xffd27a;
const WARM = 0xffe6b8;
const WHITE = 0xfff6e6;
const SPARK_CORE = 0xfff2d6;
const FLARE_TIME = 1.6;
const BUD_TIME = 2.6;
/** The ring of sparks: px past the surface, and its turn, rad/s. */
const RING_GAP = 4;
const RING_TURN = 0.32;
const TAU = Math.PI * 2;
const LONE = 255;
const GONE = 254;

export const UNDER = new Container({ label: 'ui019 under' });
export const OVER = new Container({ label: 'ui019 over' });
const underG = new Graphics();
const sparkG = new Graphics();
const overG = new Graphics();
/** The waves, additive, over the dark. */
const WAVES = new Container({ label: 'ui019 waves', blendMode: 'add' });
const waveG = new Graphics();
const glowTex = radial();
const bandTex = band();
const aura = new Sprite({ texture: glowTex, anchor: 0.5, blendMode: 'add', alpha: 0 });
const flareSprite = new Sprite({ texture: glowTex, anchor: 0.5, blendMode: 'add', alpha: 0 });
const SPARK_GLOWS = new Container({ blendMode: 'add' });
const sparkGlows: Sprite[] = [];
const budSprites: Sprite[] = [];
const bandSprites: Sprite[] = [];
UNDER.addChild(aura, SPARK_GLOWS, sparkG, underG);
WAVES.addChild(waveG);
OVER.addChild(flareSprite, WAVES, overG);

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

/** A glowing band at the edge of a disc: the wave's body, scaled to its front. */
function band(): Texture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.03)');
    g.addColorStop(0.8, 'rgba(255,255,255,0.16)');
    g.addColorStop(0.92, 'rgba(255,255,255,0.55)');
    g.addColorStop(0.965, 'rgba(255,255,255,1)');
    g.addColorStop(0.985, 'rgba(255,255,255,0.35)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  return Texture.from(canvas);
}

function pooled(list: Sprite[], parent: Container, k: number, texture = glowTex): Sprite {
  let s = list[k];
  if (!s) {
    s = new Sprite({ texture, anchor: 0.5, blendMode: 'add' });
    list[k] = s;
    parent.addChild(s);
  }
  s.visible = true;
  return s;
}
const hideFrom = (list: Sprite[], k: number): void => {
  for (let i = k; i < list.length; i++) (list[i] as Sprite).visible = false;
};

/** A steady random number for `a`, `b` (the same every frame). */
function hash(a: number, b: number): number {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/* ============ the world the mockup plays in ============ */

export interface World {
  x: number;
  y: number;
  r: number;
}
/** The sim's spark arrays and groups this layer touches (the state's own). */
export interface Sparks {
  posX: Float32Array;
  posY: Float32Array;
  velX: Float32Array;
  velY: Float32Array;
  light: Float32Array;
  group: Uint8Array;
  loose: Float32Array;
}

let home: World = { x: 0, y: 0, r: 52 };
let sparks: Sparks | undefined;
let camera: { x: number; y: number; zoom: number } | undefined;
/** Sparks kept back, out of play: those on the planet, and those home has yet to make. */
let reserve: number[] = [];

export type Phase = 'empty' | 'settling' | 'home';
/** A spark on the planet's ring: where it sits in the ring (eased), and its own wobble. */
interface OnRing {
  slot: number;
  pace: number;
  phase: number;
  /** Seconds since it joined the ring (for its glint). */
  age: number;
}
/** A spark flying down from your flock into the ring. */
interface Lander {
  x: number;
  y: number;
  age: number;
  delay: number;
}
interface Bud {
  a: number;
  age: number;
}

export const S = {
  phase: 'empty' as Phase,
  /** 0 to 1: the gold settling ring. */
  progress: 0,
  /** Seconds since home was settled (Infinity before). */
  since: Infinity,
  /** Seconds until the next bud. */
  next: 0,
  ring: [] as OnRing[],
  landers: [] as Lander[],
  buds: [] as Bud[],
  made: 0,
  clock: 0,
  /** Your leader is orbiting the planet (the card can open). */
  orbiting: false,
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
export const onPlanet = (): number => S.ring.length;
/** Room left on it for sparks you put on, counting those still flying down and budding. */
export const room = (): number => Math.max(0, CONFIG.holds - S.ring.length - S.landers.length - S.buds.length);

/** The look the play scene draws the start planet with: empty rose, then gold (Glow) once home. */
export function look(l: number): number {
  if (l !== START_LOOK) return l;
  return S.phase === 'home' && S.since > 0.35 ? START_LOOK : EMPTY_LOOK;
}

/** How far home lights now, px past its surface: nothing until settled, then the wave. */
export function lightNow(): number {
  if (S.phase !== 'home') return 0;
  const t = Math.max(0, (S.since - CONFIG.waveDelay) / CONFIG.waveTime);
  if (t >= 1) return CONFIG.light;
  return CONFIG.light * (1 - (1 - t) ** 3);
}

let justSettled = false;
export function takeJustSettled(): boolean {
  const s = justSettled;
  justSettled = false;
  return s;
}

/** Your sparks `ids` (in play) fly down onto the planet and join its ring. */
export function putOn(ids: number[]): void {
  if (!sparks) return;
  const ss = sparks;
  ids.slice(0, room()).forEach((i, k) => {
    S.landers.push({ x: ss.posX[i] ?? 0, y: ss.posY[i] ?? 0, age: 0, delay: k * 0.12 });
    ss.group[i] = GONE;
    reserve.push(i);
  });
}

/**
 * `n` sparks come off the planet's ring into play, where they sat, each going outward: into
 * group `group` (a slot already in use) or, with -1, a new group going to a clear place beside
 * the planet. Returns the sparks, so main.ts can make the new group.
 */
export function takeOff(n: number): number[] {
  if (!sparks) return [];
  const ss = sparks;
  const out: number[] = [];
  const count = Math.min(n, S.ring.length);
  const at = ringAngles();
  for (let k = 0; k < count; k++) {
    const i = reserve.pop();
    if (i === undefined) break;
    const ring = S.ring.length - 1;
    const a = at[ring] ?? 0;
    S.ring.pop();
    const r = home.r + RING_GAP;
    ss.posX[i] = home.x + Math.cos(a) * r;
    ss.posY[i] = home.y + Math.sin(a) * r;
    ss.velX[i] = Math.cos(a) * 40;
    ss.velY[i] = Math.sin(a) * 40;
    ss.light[i] = 100;
    ss.loose[i] = 0;
    ss.group[i] = LONE;
    out.push(i);
  }
  respace();
  return out;
}

/** Back to an empty planet: its sparks go back to the reserve. */
export function unsettle(): void {
  S.phase = 'empty';
  S.progress = 0;
  S.since = Infinity;
  S.ring = [];
  S.landers = [];
  S.buds = [];
}

/** Fills the ring at once (the mockup's Fill home). */
export function fill(): void {
  if (S.phase === 'empty') {
    S.ring.push(newOnRing());
    S.phase = 'settling';
  }
  while (room() > 0) S.ring.push(newOnRing());
  respace();
}

function newOnRing(): OnRing {
  return { slot: 0, pace: 0.6 + Math.random() * 0.9, phase: Math.random() * TAU, age: 0 };
}
/** Spreads the ring's slots evenly again (each eases to its new slot). */
function respace(): void {
  // Nothing to do: slots ease toward 2πk/n every step.
}
/** Where each spark of the ring is now, rad. */
function ringAngles(): number[] {
  const n = S.ring.length;
  const spacing = n > 0 ? TAU / n : TAU;
  const wobble = Math.min(0.22, spacing * 0.22);
  return S.ring.map((o) => S.clock * RING_TURN + o.slot + wobble * Math.sin(S.clock * o.pace + o.phase));
}

/** One sim step: `orbiting` says whether your leader orbits the planet now. */
export function step(dt: number, orbiting: boolean): void {
  S.clock += dt;
  S.orbiting = orbiting;
  // Landers: a spark arriving joins the ring; the first on an empty planet starts settling.
  const flying: Lander[] = [];
  for (const l of S.landers) {
    l.age += dt;
    if (l.age < l.delay + 1.1) {
      flying.push(l);
      continue;
    }
    S.ring.push(newOnRing());
    if (S.phase === 'empty') S.phase = 'settling';
  }
  S.landers = flying;
  // The ring's slots ease toward an even spacing.
  const n = S.ring.length;
  S.ring.forEach((o, k) => {
    o.age += dt;
    const target = (k * TAU) / Math.max(1, n);
    o.slot += (target - o.slot) * Math.min(1, dt * 1.5);
  });
  if (S.phase === 'settling') {
    S.progress = Math.min(1, S.progress + dt / Math.max(0.1, CONFIG.settleTime));
    if (S.progress >= 1) {
      S.phase = 'home';
      S.since = 0;
      S.next = Math.min(CONFIG.every, 3);
      justSettled = true;
    }
  } else if (S.phase === 'home') {
    S.since += dt;
    // Budding: only while there's room (OUT-15), once the wave is out.
    if (S.since > CONFIG.waveDelay && room() > 0 && reserve.length > 0) {
      S.next -= dt;
      if (S.next <= 0) {
        S.next = Math.max(0.25, CONFIG.every);
        S.buds.push({ a: Math.random() * TAU, age: 0 });
        S.made++;
      }
    } else S.next = Math.max(S.next, Math.min(CONFIG.every, 2));
  }
  const growing: Bud[] = [];
  for (const b of S.buds) {
    b.age += dt;
    if (b.age < BUD_TIME) growing.push(b);
    else S.ring.push(newOnRing());
  }
  S.buds = growing;
}

/* ============ drawing ============ */

let used = 0;
let bands = 0;
let frameClock = 0;

/**
 * A wave of energy (DEC-0120): its middle `x`, `y` and front `r`, screen px; `front` 1 as it
 * starts to 0 as it ends; `id` keeps each wave's own pattern. Drawn into this frame's waves.
 */
export function wave(x: number, y: number, r: number, front: number, zoom: number, id: number): void {
  if (front <= 0 || r <= 1) return;
  const c = COLOURS[CONFIG.colour];
  const k = 1 - front;
  const fade = Math.min(1, front * 2.2) * Math.min(1, k * 8 + 0.15);
  const z = Math.min(1.6, Math.max(0.5, zoom));
  // The body: a glowing band at the front, a fainter one trailing inside.
  const b1 = pooled(bandSprites, WAVES, bands++, bandTex);
  b1.position.set(x, y);
  b1.width = b1.height = r * 2.06;
  b1.tint = c.main;
  b1.alpha = 0.95 * fade;
  const b2 = pooled(bandSprites, WAVES, bands++, bandTex);
  b2.position.set(x, y);
  b2.width = b2.height = r * 1.7;
  b2.tint = c.deep;
  b2.alpha = 0.45 * fade;
  // The hot edge.
  waveG.circle(x, y, r).stroke({ width: 2.4, color: c.hot, alpha: 0.95 * fade });
  waveG.circle(x, y, r * 0.992).stroke({ width: 7, color: c.main, alpha: 0.35 * fade });
  const t = frameClock;
  if (CONFIG.wave === 'shimmer') {
    // Motes of light riding the front and spilling behind it, twinkling.
    const count = Math.min(220, Math.max(60, Math.round(r * 0.45)));
    for (let i = 0; i < count; i++) {
      const h1 = hash(id * 977 + i, 1);
      const h2 = hash(id * 977 + i, 2);
      const h3 = hash(id * 977 + i, 3);
      const a = h1 * TAU + t * (0.12 + 0.2 * h3) * (h2 < 0.5 ? -1 : 1);
      const lag = h2 * h2 * 0.16;
      const rr = r * (1.01 - lag) + Math.sin(t * 3 + i) * 2;
      const tw = 0.5 + 0.5 * Math.sin(t * (9 + 10 * h3) + i * 1.7);
      const size = (0.8 + 1.8 * h3) * z * (0.6 + 0.6 * tw);
      waveG.circle(x + Math.cos(a) * rr, y + Math.sin(a) * rr, size).fill({ color: h3 > 0.7 ? c.hot : c.main, alpha: fade * (0.35 + 0.65 * tw) * (1 - lag * 3) });
    }
  } else if (CONFIG.wave === 'crackle') {
    // Arcs of lightning flickering along the front, some reaching inward.
    const flick = Math.floor(t * 18);
    const bolts = Math.min(40, Math.max(14, Math.round(r / 18)));
    for (let i = 0; i < bolts; i++) {
      if (hash(id * 131 + i, flick) < 0.25) continue;
      const a0 = (i / bolts) * TAU + hash(id + i, 7) * 0.3;
      const span = (0.12 + 0.2 * hash(i, flick + 3)) * Math.min(1, 160 / r + 0.25);
      const inward = hash(i, flick + 5) < 0.3;
      const steps = 7;
      let px = 0;
      let py = 0;
      for (let s = 0; s <= steps; s++) {
        const u = s / steps;
        const a = a0 + span * u;
        const jag = (hash(i * 31 + s, flick) - 0.5) * 0.07 * r * Math.min(1, 60 / Math.max(20, r) + 0.3);
        const rr = inward ? r * (1 - 0.28 * u) + jag : r + jag;
        const qx = x + Math.cos(a) * rr;
        const qy = y + Math.sin(a) * rr;
        if (s === 0) {
          px = qx;
          py = qy;
          continue;
        }
        waveG.moveTo(px, py).lineTo(qx, qy).stroke({ width: 5 * z, color: c.main, alpha: 0.22 * fade });
        waveG.moveTo(px, py).lineTo(qx, qy).stroke({ width: 1.4 * z, color: c.hot, alpha: 0.95 * fade });
        px = qx;
        py = qy;
      }
    }
  } else {
    // Swirl: streaks spiralling out from the middle to the front, turning as it grows.
    const arms = 7;
    for (let i = 0; i < arms; i++) {
      const a0 = (i / arms) * TAU + t * 0.9;
      const segs = 22;
      let px = x;
      let py = y;
      for (let s = 1; s <= segs; s++) {
        const u = s / segs;
        const a = a0 + 2.4 * u * u;
        const rr = r * (0.25 + 0.77 * u);
        const qx = x + Math.cos(a) * rr;
        const qy = y + Math.sin(a) * rr;
        if (s > 2) {
          const al = fade * u * u;
          waveG.moveTo(px, py).lineTo(qx, qy).stroke({ width: (1 + 6 * u) * z, color: c.main, alpha: 0.25 * al });
          waveG.moveTo(px, py).lineTo(qx, qy).stroke({ width: (0.6 + 1.6 * u) * z, color: c.hot, alpha: 0.85 * al });
        }
        px = qx;
        py = qy;
      }
    }
    // A few sparks flung off the front.
    for (let i = 0; i < 40; i++) {
      const a = hash(id + i, 11) * TAU + t * 0.9;
      const rr = r * (1 + 0.05 * hash(i, 12));
      waveG.circle(x + Math.cos(a) * rr, y + Math.sin(a) * rr, (0.8 + 1.4 * hash(i, 13)) * z).fill({ color: c.hot, alpha: 0.8 * fade });
    }
  }
}

export function frame(
  sx: (x: number) => number,
  sy: (y: number) => number,
  zoom: number,
  seconds: number,
  reduced: boolean,
): void {
  frameClock += seconds;
  underG.clear();
  sparkG.clear();
  overG.clear();
  waveG.clear();
  used = 0;
  bands = 0;
  let buds = 0;
  const x = sx(home.x);
  const y = sy(home.y);
  const r = home.r * zoom;
  const z = Math.min(1.6, Math.max(0.35, zoom));
  const c = COLOURS[CONFIG.colour];
  const breathe = reduced ? 0 : Math.sin(frameClock * 1.3);

  // You can tap it: while you orbit it, a faint dotted ring (the card opens from a tap on it).
  if (S.orbiting && S.phase === 'empty') {
    const dots = 36;
    for (let i = 0; i < dots; i++) {
      const a = (i / dots) * TAU + frameClock * 0.15;
      underG.circle(x + Math.cos(a) * (r + 9 * z), y + Math.sin(a) * (r + 9 * z), 1.1).fill({ color: WARM, alpha: 0.45 });
    }
  }
  if (S.phase === 'settling') {
    const ringR = r + Math.max(6, 10 * z);
    underG.circle(x, y, ringR).stroke({ width: 1.2, color: GOLD, alpha: 0.2 });
    underG
      .moveTo(x, y - ringR)
      .arc(x, y, ringR, -Math.PI / 2, -Math.PI / 2 + TAU * S.progress)
      .stroke({ width: 2.6, color: GOLD, alpha: 0.95, cap: 'round' });
    aura.position.set(x, y);
    aura.tint = GOLD;
    aura.width = aura.height = r * (2.4 + 1.6 * S.progress);
    aura.alpha = 0.25 * S.progress;
  } else if (S.phase === 'home') {
    const t = S.since;
    // The flare as it becomes home, in the wave's colour, over the change to gold.
    const f = t / FLARE_TIME;
    flareSprite.visible = f < 1;
    if (f < 1) {
      flareSprite.position.set(x, y);
      flareSprite.width = flareSprite.height = r * (2.6 + 5 * f);
      flareSprite.alpha = (reduced ? 0.5 : 1) * (f < 0.18 ? f / 0.18 : 1 - (f - 0.18) / 0.82);
      flareSprite.tint = c.hot;
    }
    // Glow (UI-019 rev 1): gold, a warm light round it, breathing.
    aura.position.set(x, y);
    aura.tint = GOLD;
    aura.width = aura.height = r * (4.4 + 0.25 * breathe);
    aura.alpha = Math.min(1, 0.5 + 0.06 * breathe) * Math.min(1, t / 0.5);
    underG.circle(x, y, r).stroke({ width: 1.6, color: WARM, alpha: 0.9 });
    // Its light spreading, as a wave of energy.
    const wt = (t - CONFIG.waveDelay) / CONFIG.waveTime;
    if (wt > 0 && wt < 1 && !reduced) wave(x, y, (home.r + lightNow()) * zoom, 1 - wt, zoom, 7);
  } else {
    aura.alpha = 0;
    flareSprite.visible = false;
  }

  // The ring of sparks on it: one tight ring, evenly spaced, each at its own pace.
  const angles = ringAngles();
  const ringR = r + RING_GAP * zoom;
  const dot = Math.max(1.1, 1.7 * z);
  S.ring.forEach((o, k) => {
    const a = angles[k] ?? 0;
    const px = x + Math.cos(a) * ringR;
    const py = y + Math.sin(a) * ringR;
    const g = pooled(sparkGlows, SPARK_GLOWS, used++);
    g.position.set(px, py);
    g.width = g.height = Math.max(7, 11 * z);
    g.tint = GOLD;
    g.alpha = 0.75;
    sparkG.circle(px, py, dot).fill({ color: SPARK_CORE, alpha: 1 });
    if (o.age < 0.6) {
      const u = o.age / 0.6;
      overG.circle(px, py, (3 + 10 * (1 - (1 - u) ** 2)) * z).stroke({ width: 1.2, color: WARM, alpha: 0.8 * (1 - u) });
    }
  });
  // Buds swelling on the surface (Bud).
  for (const b of S.buds) {
    const u = Math.min(1, b.age / BUD_TIME);
    const bx = x + Math.cos(b.a) * (r + 0.5);
    const by = y + Math.sin(b.a) * (r + 0.5);
    sparkG.circle(bx, by, Math.max(0.8, (0.5 + 2.2 * u) * z)).fill({ color: WHITE, alpha: 0.5 + 0.5 * u });
    const g = pooled(budSprites, OVER, buds++);
    g.position.set(bx, by);
    g.width = g.height = Math.max(5, (6 + 16 * u) * z);
    g.tint = GOLD;
    g.alpha = 0.3 + 0.5 * u + (reduced ? 0 : 0.15 * Math.sin(frameClock * 9) * u);
  }
  // Sparks flying down from your flock into the ring.
  for (const l of S.landers) {
    const u = Math.max(0, Math.min(1, (l.age - l.delay) / 1.1));
    const e = u * u * (3 - 2 * u);
    const a = Math.atan2(l.y - home.y, l.x - home.x) + 0.6 * e;
    const rr = Math.hypot(l.x - home.x, l.y - home.y) * (1 - e) + (home.r + RING_GAP) * e;
    const px = sx(home.x + Math.cos(a) * rr);
    const py = sy(home.y + Math.sin(a) * rr);
    const g = pooled(sparkGlows, SPARK_GLOWS, used++);
    g.position.set(px, py);
    g.width = g.height = Math.max(8, 13 * z);
    g.tint = GOLD;
    g.alpha = 0.85;
    sparkG.circle(px, py, dot * 1.1).fill({ color: SPARK_CORE, alpha: 1 });
  }
  hideFrom(sparkGlows, used);
  hideFrom(budSprites, buds);
}

/** After the beacons have drawn (their waves go in through `wave`): hide unused bands. */
export function endFrame(): void {
  hideFrom(bandSprites, bands);
}
