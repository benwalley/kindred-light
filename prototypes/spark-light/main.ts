/**
 * Mockup UI-011: how a spark's light shows (PH2.1). Every spark has light from 0 to 100, shown
 * as brightness (flock-and-light.md). Runs the game's real simulation (src/sim, the Orbits
 * flock) and draws it as play-scene.ts draws the Sharp look (UI-009 rev 4, DEC-0075), then
 * shows each spark's light in one of four ways, behind one switch:
 * - Dim: the dot fades and its glow goes out as light drops; nothing else changes.
 * - Ash: the dot dims a little and its gold drains towards a cool grey.
 * - Shrink: the dot gets smaller and a little dimmer.
 * - Gutter: Dim, and below half light the dot flickers like a candle, more the lower it is.
 * In every way a spark's short glow fades with its light, so a full spark glows and a nearly
 * spent one is a bare dot. The light itself is set here, not by the sim: impacts come in PH2.2.
 * Built into one page by build.mjs.
 */
import { autoDetectRenderer, Container, Graphics, Sprite, Texture, type Renderer } from 'pixi.js';
import { createTuning, type Tuning } from '../../src/config/tuning';
import { createLeaderSummary, createSim, type Sim } from '../../src/sim';
import { createRockList, routeAround, START_PLANET_LOOK, type RockList } from '../../src/sim/rocks';
import {
  dotTexture,
  glowTexture,
  haloTexture,
  HALO_RADII,
  HALO_LILAC,
  planetTexture,
  PLANET_HUES,
  SPARK_GOLD,
  LEADER_GOLD,
  CORE_WHITE,
  RUSH_AMBER,
  START_PLANET_HUE,
  STAR_TILE,
  STAR_TINT,
  softGlowTexture,
  sparkDotTexture,
  starTile,
} from '../../src/render/textures';

type WayId = 'dim' | 'ash' | 'shrink' | 'gutter';
const WAY_IDS: WayId[] = ['dim', 'ash', 'shrink', 'gutter'];
type SpreadId = 'full' | 'mixed' | 'few' | 'breathe';
const SPREAD_IDS: SpreadId[] = ['full', 'mixed', 'few', 'breathe'];
const $ = (id: string) => document.getElementById(id) as HTMLElement;
const SEED = 20261219;
const KEY = 'ui011';

const DEF = {
  way: 'dim' as WayId,
  spread: 'few' as SpreadId,
  /** Brightness left at light 0, as a share of full: a spark about to go out must still show. */
  lowest: 0.2,
  /** How light maps to brightness: brightness share = light^curve (1 even, above 1 dims early). */
  curve: 1,
  /** Ash: how grey a spark with no light is. */
  ash: 0.75,
  /** Gutter: how hard a spark below half light flickers. */
  flicker: 0.6,
  /** Your spark's light. */
  you: 100,
  /** The game's Sharp look (UI-009 rev 4): the dot's opacity and how much of its rim fades. */
  opacity: 60,
  edge: 0.6,
  zoom: 2,
  sparks: 1000,
  auto: true,
};
let P = { ...DEF };
try {
  const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<typeof DEF> | null;
  if (saved) P = { ...DEF, ...saved };
  if (!WAY_IDS.includes(P.way)) P.way = 'dim';
  if (!SPREAD_IDS.includes(P.spread)) P.spread = 'few';
} catch {
  /* no storage */
}
const save = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(P));
  } catch {
    /* no storage */
  }
};

const WAYS: Record<WayId, { name: string; note: string }> = {
  dim: {
    name: 'Dim',
    note: 'A spark fades as it loses light and its glow goes out; its colour and size stay. The plainest reading of “light is brightness”. Lowest sets how faint a spark about to go out still is.',
  },
  ash: {
    name: 'Ash',
    note: 'A spark dims a little and its gold drains towards a cool grey, like an ember cooling to ash, so a hurt spark reads by colour as well as brightness, even in a bright crowd. Ash sets how grey.',
  },
  shrink: {
    name: 'Shrink',
    note: 'A spark gets smaller and a little dimmer as it loses light: a full spark is a big bright bead, one near the end a pinprick. Size also shows depth, so near hurt sparks and far healthy ones can look alike.',
  },
  gutter: {
    name: 'Gutter',
    note: 'Dim, and below half light a spark flickers like a candle in a draught, harder the lower it gets, so sparks in danger catch the eye. No flicker with reduced motion. Flicker sets how hard.',
  },
};
const SPREADS: Record<SpreadId, string> = {
  full: 'Every spark at full light',
  mixed: 'Light spread evenly from 4 to 100',
  few: 'Most full; one in eight hurt, one in sixteen nearly out',
  breathe: 'The whole flock drains to nearly out and fills again, over 16 s',
};

/* ============ the game's numbers (play-scene.ts) ============ */
const SPARK_HALF_FLOOR = 2.6;
const ORBIT_HALF = 4.4;
const ORBIT_HALF_MIN = 2.2;
const ORBIT_DOT_SCALE = 1.25;
const ORBIT_HALF_POWER = 0.2;
const ORBIT_NEAR_SIZE = 0.6;
const ORBIT_FAR_SIZE = 0.6;
const ORBIT_FAR_LIGHT = 0.3;
const ORBIT_NEAR_LIGHT = 0.55;
const ORBIT_CROWD = 1.3;
const ORBIT_DENSE_BASE = 0.45;
const ORBIT_DENSE_PER = 0.5;
const ORBIT_DENSE_CAP = 2;
const ORBIT_WHITE_NEAR = 0.35;
const ORBIT_WHITE_DENSE = 0.25;
const ORBIT_WHITE_CAP = 1.5;
const ORBIT_STREAK_CAP = 2.2;
const ORBIT_STREAK_OWN = 0.25;
const ORBIT_STREAK_AGAINST = 0.75;
const ORBIT_STREAK_PER = 130;
const ORBIT_WHITE = [255, 247, 230] as const;
const SHARP_CORE = 0.3;
const SHARP_CORE_MIN = 0.9;
const SHARP_NEAR_BIG = 0.3;
const SHARP_GLOW = 0.9;
const SHARP_GLOW_ALPHA = 0.32;
const SHARP_STREAK = 0.5;
const SHARP_RUSH_WARM = 0.6;
const DENSITY_EASE = 6;
const LEADER_HALF = 22;
const LEADER_ALPHA = 0.55;
const CORE_HALF = 8;
const CORE_ALPHA = 0.95;
const LEADER_MIN_SCALE = 0.8;
const STAR_PARALLAX = 0.5;
const HALO_ALPHA = 0.08;
const START_GLOW_RADII = 1.4;
const START_GLOW_ALPHA = 0.3;
const OUTLINE_ALPHA = 0.35;

/* ============ the ways ============ */
/** Ash grey: cool, so it never reads as the amber of rushing (FLK-84). */
const ASH = [150, 156, 176] as const;
/** Shown light eases towards its value at this rate, 1/s, so a loss is seen as a dimming. */
const LIGHT_EASE = 5;
/** Shrink: a spark with no light is this share of its size. */
const SHRINK_LOWEST = 0.4;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
function mix(a: readonly number[], b: readonly number[], t: number): number {
  const r = (a[0] ?? 0) + ((b[0] ?? 0) - (a[0] ?? 0)) * t;
  const g = (a[1] ?? 0) + ((b[1] ?? 0) - (a[1] ?? 0)) * t;
  const bl = (a[2] ?? 0) + ((b[2] ?? 0) - (a[2] ?? 0)) * t;
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(bl);
}
const rgbOf = (hex: number) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];

/** How a spark at `light` (0 to 1) is drawn: shares of its dot's opacity, size and glow, and how grey. */
interface Shown {
  alpha: number;
  size: number;
  glow: number;
  grey: number;
}
const shown: Shown = { alpha: 1, size: 1, glow: 1, grey: 0 };
/** `flick` 0 to 1 is this spark's candle noise this frame (Gutter only). */
function show(way: WayId, light: number, flick: number): Shown {
  const l = clamp01(light) ** P.curve;
  const b = P.lowest + (1 - P.lowest) * l;
  shown.glow = l;
  shown.size = 1;
  shown.grey = 0;
  switch (way) {
    case 'dim':
      shown.alpha = b;
      break;
    case 'ash':
      shown.alpha = 0.55 + 0.45 * b;
      shown.grey = P.ash * (1 - l);
      break;
    case 'shrink':
      shown.alpha = 0.6 + 0.4 * b;
      shown.size = SHRINK_LOWEST + (1 - SHRINK_LOWEST) * l;
      break;
    case 'gutter': {
      const danger = clamp01(1 - clamp01(light) / 0.5);
      shown.alpha = b * (1 - P.flicker * danger * flick);
      break;
    }
  }
  return shown;
}

/* ============ light ============ */
/** Each spark's own fixed draw, setting its light in a spread, and its candle's pace. */
let draw01 = new Float32Array(0);
let flickA = new Float32Array(0);
let flickB = new Float32Array(0);
/** Light lost to hits, 0 to 100, per spark; Heal clears it. */
let lost = new Float32Array(0);
/** Light as drawn, 0 to 100, eased towards its value. */
let drawn = new Float32Array(0);
let breatheT = 0;

function lightOf(i: number): number {
  const u = draw01[i] ?? 0;
  let base = 100;
  switch (P.spread) {
    case 'mixed':
      base = 4 + 96 * u;
      break;
    case 'few':
      base = u < 1 / 16 ? 3 + 15 * (u * 16) : u < 3 / 16 ? 30 + 35 * ((u - 1 / 16) * 8) : 100;
      break;
    case 'breathe':
      base = 52 + 48 * Math.cos((breatheT * Math.PI * 2) / 16) + (u - 0.5) * 16;
      break;
  }
  return Math.max(0, Math.min(100, base - (lost[i] ?? 0)));
}

/* ============ the sim ============ */
let tuning: Tuning;
let sim: Sim;
const L = createLeaderSummary();
const rocks: RockList = createRockList();
let prevX = new Float32Array(0);
let prevY = new Float32Array(0);
let crowd = new Float32Array(0);
let rnd = () => 0;

function build(): void {
  tuning = createTuning();
  sim = createSim({ tuning, sparks: P.sparks, seed: SEED });
  const n = sim.queries.getSparkCount();
  prevX = new Float32Array(n);
  prevY = new Float32Array(n);
  crowd = new Float32Array(n);
  draw01 = new Float32Array(n);
  flickA = new Float32Array(n);
  flickB = new Float32Array(n);
  lost = new Float32Array(n);
  drawn = new Float32Array(n);
  let s = 4242;
  rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) {
    draw01[i] = rnd();
    flickA[i] = 9 + rnd() * 8;
    flickB[i] = rnd() * Math.PI * 2;
  }
  for (let i = 0; i < n; i++) drawn[i] = lightOf(i);
  capture();
  pilot.reset();
  makeSprites(n);
}
function capture(): void {
  const a = sim.queries.getSparkArrays();
  prevX.set(a.posX.subarray(0, prevX.length));
  prevY.set(a.posY.subarray(0, prevY.length));
}

/** A hit on one patch of the flock: the 80 sparks nearest a point near you lose light, nearer ones more. */
function hit(): void {
  const a = sim.queries.getSparkArrays();
  const n = sim.queries.getSparkCount();
  if (n < 3) return;
  // Strike near your spark, so the patch is on screen: a point up to 90 px from it.
  const ang = rnd() * Math.PI * 2;
  const jx = L.x + Math.cos(ang) * 90 * rnd();
  const jy = L.y + Math.sin(ang) * 90 * rnd();
  const order: { i: number; d: number }[] = [];
  for (let i = 0; i < n; i++) {
    if (i === L.index) continue;
    order.push({ i, d: Math.hypot((a.posX[i] ?? 0) - jx, (a.posY[i] ?? 0) - jy) });
  }
  order.sort((p, q) => p.d - q.d);
  const hurt = Math.min(80, order.length);
  for (let k = 0; k < hurt; k++) {
    const i = order[k]!.i;
    lost[i] = Math.min(97, (lost[i] ?? 0) + 75 - 45 * (k / hurt));
  }
  say('A hit: the patch it struck loses light');
}

/* ============ the autopilot ============ */
interface Leg {
  readonly name: string;
  readonly seconds: number;
  readonly speed: number;
  readonly turn: (t: number) => number;
}
const LEGS: Leg[] = [
  { name: 'Resting', seconds: 5, speed: 0, turn: () => 0 },
  { name: 'Cruising', seconds: 6, speed: 140, turn: () => 0.12 },
  { name: 'Fast', seconds: 3.5, speed: 340, turn: () => 0 },
  { name: 'Wide U-turn', seconds: 4.5, speed: 190, turn: () => 0.7 },
  { name: 'Slow S-curves', seconds: 7, speed: 80, turn: (t) => 0.7 * Math.sin(t * 0.9) },
  { name: 'Stopping', seconds: 5, speed: 0, turn: () => 0 },
];
const pilot = {
  leg: 0,
  t: 0,
  heading: -Math.PI / 2,
  vx: 0,
  vy: 0,
  tx: 0,
  ty: 0,
  text: '',
  reset() {
    this.leg = 0;
    this.t = 0;
    this.vx = 0;
    this.vy = 0;
    this.heading = -Math.PI / 2;
    this.tx = 0;
    this.ty = 0;
  },
};
const way = { x: 0, y: 0 };

function drive(dt: number): { x: number; y: number } {
  const want = { x: 0, y: 0 };
  if (!P.auto) {
    const dx = pilot.tx - L.x;
    const dy = pilot.ty - L.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 6) {
      routeAround(L.x, L.y, pilot.tx, pilot.ty, rocks, 16, way);
      const wx = way.x - L.x;
      const wy = way.y - L.y;
      const d = Math.hypot(wx, wy) || 1;
      const s = Math.min(220, Math.sqrt(2 * 160 * Math.max(0, dist - 2)));
      want.x = (wx / d) * s;
      want.y = (wy / d) * s;
      pilot.text = 'Going where you tapped';
    } else pilot.text = 'At rest';
    return want;
  }
  const leg = LEGS[pilot.leg] ?? LEGS[0]!;
  pilot.t += dt;
  if (pilot.t > leg.seconds) {
    pilot.leg = (pilot.leg + 1) % LEGS.length;
    pilot.t = 0;
  }
  pilot.text = leg.name;
  pilot.heading += leg.turn(pilot.t) * dt;
  if (leg.speed <= 0) return want;
  const ax = L.x + Math.cos(pilot.heading) * 500;
  const ay = L.y + Math.sin(pilot.heading) * 500;
  routeAround(L.x, L.y, ax, ay, rocks, 30, way);
  const wx = way.x - L.x;
  const wy = way.y - L.y;
  const d = Math.hypot(wx, wy) || 1;
  want.x = (wx / d) * leg.speed;
  want.y = (wy / d) * leg.speed;
  return want;
}

function stepOnce(dt: number): void {
  sim.queries.getLeader(L);
  sim.queries.getRocks(L.x - 1400, L.y - 1400, L.x + 1400, L.y + 1400, 1, rocks);
  const want = drive(dt);
  // Steer the leader like a craft: at most 260 px/s² sideways, speed changes at 180 px/s².
  const s0 = Math.hypot(pilot.vx, pilot.vy);
  const s1 = Math.hypot(want.x, want.y);
  if (s0 < 5) {
    const k = Math.min(1, (180 * dt) / Math.max(1, s1));
    pilot.vx += (want.x - pilot.vx) * Math.max(k, 0.02);
    pilot.vy += (want.y - pilot.vy) * Math.max(k, 0.02);
  } else {
    let h = Math.atan2(pilot.vy, pilot.vx);
    const hw = s1 > 0.5 ? Math.atan2(want.y, want.x) : h;
    let dh = hw - h;
    if (dh > Math.PI) dh -= Math.PI * 2;
    if (dh < -Math.PI) dh += Math.PI * 2;
    const most = Math.min(2.5, 260 / s0) * dt;
    h += Math.max(-most, Math.min(most, dh));
    const sp = Math.max(0, s0 + Math.max(-180 * dt, Math.min(180 * dt, s1 - s0)));
    pilot.vx = Math.cos(h) * sp;
    pilot.vy = Math.sin(h) * sp;
  }
  const a = sim.queries.getSparkArrays();
  a.velX[L.index] = pilot.vx;
  a.velY[L.index] = pilot.vy;
  capture();
  sim.step();
}

/* ============ drawing ============ */
let renderer: Renderer;
const stage = new Container();
const starLayer = new Container();
const planetLayer = new Container();
const outlines = new Graphics();
const sparkLayer = new Container({ blendMode: 'add' });
const leaderLayer = new Container({ blendMode: 'add' });
stage.addChild(starLayer, planetLayer, outlines, sparkLayer, leaderLayer);

let T: Record<string, Texture>;
let glows: Sprite[] = [];
let dots: Sprite[] = [];
let leaderGlow: Sprite;
let leaderCore: Sprite;
const planetSprites: Sprite[] = [];
let W = 0;
let H = 0;

function makeSprites(n: number): void {
  for (const c of sparkLayer.removeChildren()) c.destroy();
  glows = [];
  dots = [];
  for (let i = 0; i < n; i++) {
    const g = new Sprite({ texture: T['glow']!, anchor: 0.5 });
    const d = new Sprite({ texture: T['dot']!, anchor: 0.5 });
    g.visible = d.visible = false;
    sparkLayer.addChild(g, d);
    glows.push(g);
    dots.push(d);
  }
}

let dotFor = -1;
function dotTex(): Texture {
  if (dotFor !== P.edge || !T['dot']) {
    T['dot']?.destroy(true);
    T['dot'] = sparkDotTexture(P.edge);
    dotFor = P.edge;
  }
  return T['dot']!;
}

function layoutStars(): void {
  for (const c of starLayer.removeChildren()) c.destroy();
  const across = Math.ceil(W / STAR_TILE) + 1;
  const down = Math.ceil(H / STAR_TILE) + 1;
  const tile = starTile();
  for (let tx = 0; tx < across; tx++)
    for (let ty = 0; ty < down; ty++)
      for (const star of tile) {
        const s = new Sprite({ texture: T['star']!, anchor: 0.5, tint: STAR_TINT });
        s.position.set(star.x + tx * STAR_TILE, star.y + ty * STAR_TILE);
        s.width = s.height = star.radius * 2;
        s.alpha = star.alpha;
        starLayer.addChild(s);
      }
}

let camX = 0;
let camY = 0;
let fullPeek = false;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let meanLight = 0;

function render(alpha: number, seconds: number, clock: number): void {
  const zoom = P.zoom;
  const a = sim.queries.getSparkArrays();
  const n = Math.min(sim.queries.getSparkCount(), dots.length);
  const li = L.index;
  const lerpX = (i: number) => (prevX[i] ?? 0) + ((a.posX[i] ?? 0) - (prevX[i] ?? 0)) * alpha;
  const lerpY = (i: number) => (prevY[i] ?? 0) + ((a.posY[i] ?? 0) - (prevY[i] ?? 0)) * alpha;
  camX = lerpX(li);
  camY = lerpY(li);
  const sx = (x: number) => (x - camX) * zoom + W / 2;
  const sy = (y: number) => (y - camY) * zoom + H / 2;

  const ox = -((camX * STAR_PARALLAX) % STAR_TILE);
  const oy = -((camY * STAR_PARALLAX) % STAR_TILE);
  starLayer.position.set(ox > 0 ? ox - STAR_TILE : ox, oy > 0 ? oy - STAR_TILE : oy);

  // Planets, as the game draws them.
  const halfW = W / 2 / zoom;
  const halfH = H / 2 / zoom;
  sim.queries.getRocks(camX - halfW, camY - halfH, camX + halfW, camY + halfH, HALO_RADII - 1, rocks);
  outlines.clear();
  let used = 0;
  const pooled = (tex: Texture): Sprite => {
    let s = planetSprites[used];
    if (!s) {
      s = new Sprite({ texture: tex, anchor: 0.5 });
      planetSprites.push(s);
      planetLayer.addChild(s);
    }
    used++;
    s.texture = tex;
    s.visible = true;
    s.blendMode = 'normal';
    s.alpha = 1;
    return s;
  };
  const colours = [...PLANET_HUES, START_PLANET_HUE];
  for (let k = 0; k < rocks.count; k++) {
    const x = sx(rocks.x[k] ?? 0);
    const y = sy(rocks.y[k] ?? 0);
    const r = (rocks.r[k] ?? 0) * zoom;
    const look = rocks.look[k] ?? 0;
    const ring = pooled(T['halo']!);
    ring.position.set(x, y);
    ring.width = ring.height = r * 2 * HALO_RADII;
    ring.alpha = HALO_ALPHA * Math.min(1, tuning.rock.pull);
    const body = pooled(T['planet' + look] ?? T['planet0']!);
    body.position.set(x, y);
    body.width = body.height = r * 2;
    if (look === START_PLANET_LOOK) {
      const warm = pooled(T['startGlow']!);
      warm.blendMode = 'add';
      warm.position.set(x, y);
      warm.width = warm.height = r * 2 * START_GLOW_RADII;
      warm.alpha = START_GLOW_ALPHA;
    }
    const c = colours[look] ?? PLANET_HUES[0];
    outlines.circle(x, y, r).stroke({ width: 1.2, color: mix(c, c, 0), alpha: OUTLINE_ALPHA }); // mix(c, c, 0): c as hex
  }
  for (let k = used; k < planetSprites.length; k++) planetSprites[k]!.visible = false;

  let meanDensity = 0;
  let meanVX = 0;
  let meanVY = 0;
  let members = 0;
  for (let i = 0; i < n; i++) {
    if (i === li) continue;
    meanDensity += a.density[i] ?? 0;
    meanVX += a.velX[i] ?? 0;
    meanVY += a.velY[i] ?? 0;
    members++;
  }
  if (members > 0) {
    meanDensity /= members;
    meanVX /= members;
    meanVY /= members;
  }
  const orbitHalf =
    Math.max(ORBIT_HALF_MIN, ORBIT_HALF * (1000 / Math.max(100, n)) ** ORBIT_HALF_POWER) *
    ORBIT_DOT_SCALE *
    Math.max(zoom, SPARK_HALF_FLOOR / ORBIT_HALF);
  const densityEase = Math.min(1, seconds * DENSITY_EASE);
  const lightEase = Math.min(1, seconds * LIGHT_EASE);
  const safe = tuning.send.safeSpeed;
  const top = tuning.lead.topSpeed;
  const still = reducedMotion.matches;
  const dotTexture = dotTex();
  let lightSum = 0;

  for (let i = 0; i < n; i++) {
    const dot = dots[i]!;
    const glow = glows[i]!;
    dot.visible = glow.visible = i !== li;
    if (i === li) continue;
    const value = fullPeek ? 100 : lightOf(i);
    const d = (drawn[i] ?? value) + (value - (drawn[i] ?? value)) * lightEase;
    drawn[i] = d;
    lightSum += value;
    const flick = still
      ? 0
      : 0.5 + 0.5 * Math.sin(clock * (flickA[i] ?? 11) + (flickB[i] ?? 0)) * Math.sin(clock * 3.1 * ((flickA[i] ?? 11) / 11) + 1.7 * (flickB[i] ?? 0));
    const s = show(P.way, d / 100, flick);

    const x = sx(lerpX(i));
    const y = sy(lerpY(i));
    const near = clamp01(0.5 + 0.5 * (a.depth[i] ?? 0));
    const size = orbitHalf * (ORBIT_NEAR_SIZE + ORBIT_FAR_SIZE * near);
    const vx = a.velX[i] ?? 0;
    const vy = a.velY[i] ?? 0;
    const speed = Math.hypot(vx, vy);
    const against = Math.hypot(vx - meanVX, vy - meanVY);
    const streak =
      1 + Math.min(ORBIT_STREAK_CAP, (ORBIT_STREAK_OWN * speed + ORBIT_STREAK_AGAINST * against) / ORBIT_STREAK_PER);
    const packed = (crowd[i] ?? 0) + ((a.density[i] ?? 0) - (crowd[i] ?? 0)) * densityEase;
    crowd[i] = packed;
    const worldSize = size / Math.max(zoom, 1e-3);
    const dim = 1 / (1 + ORBIT_CROWD * packed * worldSize * worldSize);
    const ratio = meanDensity > 0 ? packed / meanDensity : 1;
    const bright =
      (ORBIT_FAR_LIGHT + ORBIT_NEAR_LIGHT * near) * dim * (ORBIT_DENSE_BASE + ORBIT_DENSE_PER * Math.min(ORBIT_DENSE_CAP, ratio));
    // Whiter when near and crowded, as the game; a spark losing its light loses that too.
    const white =
      Math.min(1, ORBIT_WHITE_NEAR * near * near + ORBIT_WHITE_DENSE * Math.min(ORBIT_WHITE_CAP, Math.max(0, ratio - 1))) *
      s.glow;
    const rushing = clamp01((speed - safe) / Math.max(1, top - safe));
    let tint = mix(SPARK_GOLD, ORBIT_WHITE, white);
    if (s.grey > 0) tint = mix(rgbOf(tint), ASH, s.grey);
    if (rushing > 0) tint = mix(rgbOf(tint), RUSH_AMBER, rushing * SHARP_RUSH_WARM);
    const r = Math.max(SHARP_CORE_MIN, size * SHARP_CORE * (1 + SHARP_NEAR_BIG * (near - 0.5) * 2)) * s.size;
    const along = 1 + (streak - 1) * SHARP_STREAK;
    const heading = a.heading[i] ?? 0;
    dot.texture = dotTexture;
    dot.tint = tint;
    dot.position.set(x, y);
    dot.rotation = heading;
    dot.width = r * 2 * along;
    dot.height = r * 2;
    dot.alpha = (P.opacity / 100) * s.alpha;
    glow.tint = tint;
    glow.position.set(x, y);
    glow.rotation = heading;
    glow.width = size * SHARP_GLOW * 2 * Math.sqrt(along) * s.size;
    glow.height = size * SHARP_GLOW * 2 * s.size;
    glow.alpha = Math.min(1, bright * SHARP_GLOW_ALPHA * s.glow);
    glow.visible = glow.alpha > 0.003;
  }
  meanLight = members > 0 ? lightSum / members : 100;

  // Your spark, as the game draws it, showing your light the same way.
  const you = fullPeek ? 1 : P.you / 100;
  const ys = show(P.way, you, still ? 0 : 0.5 + 0.5 * Math.sin(clock * 13) * Math.sin(clock * 4.3 + 1));
  const lx = sx(lerpX(li));
  const ly = sy(lerpY(li));
  const scale = Math.max(zoom, LEADER_MIN_SCALE) * ys.size;
  const youTint = ys.grey > 0 ? mix([255, 255, 255], ASH, ys.grey) : 0xffffff;
  leaderGlow.position.set(lx, ly);
  leaderGlow.width = leaderGlow.height = LEADER_HALF * 2 * scale;
  leaderGlow.alpha = LEADER_ALPHA * (0.15 + 0.85 * ys.glow);
  leaderGlow.tint = youTint;
  leaderCore.position.set(lx, ly);
  leaderCore.width = leaderCore.height = CORE_HALF * 2 * scale;
  leaderCore.alpha = CORE_ALPHA * ys.alpha;
  leaderCore.tint = youTint;
  renderer.render(stage);
}

/* ============ loop and UI ============ */
let last = 0;
let acc = 0;
let clock = 0;
let chipT = 0;
let frames = 0;
let slow = false;
function frame(now: number): void {
  const rdt = Math.min(0.1, (now - last) / 1000);
  last = now;
  const dt = 1 / tuning.sim.hz;
  acc += slow ? rdt * 0.3 : rdt;
  clock += rdt;
  breatheT += rdt;
  let steps = 0;
  while (acc >= dt && steps < 6) {
    stepOnce(dt);
    acc -= dt;
    steps++;
  }
  if (steps === 6) acc = 0;
  render(acc / dt, rdt, clock);
  frames++;
  chipT -= rdt;
  if (chipT <= 0) {
    $('leg').textContent = `${pilot.text} · ${Math.round(Math.hypot(pilot.vx, pilot.vy))} px/s`;
    $('mean').textContent = String(Math.round(meanLight));
    $('fps').textContent = String(Math.round(frames / (0.5 - chipT)));
    frames = 0;
    chipT = 0.5;
  }
  requestAnimationFrame(frame);
}

const SLIDERS = ['lowest', 'curve', 'ash', 'flicker', 'you', 'opacity', 'edge', 'zoom', 'sparks'] as const;
type SliderKey = (typeof SLIDERS)[number];
function fmt(k: SliderKey, v: number): string {
  if (k === 'sparks' || k === 'you') return String(v);
  if (k === 'lowest' || k === 'ash' || k === 'flicker') return `${Math.round(v * 100)}%`;
  if (k === 'opacity') return `${v}%`;
  if (k === 'edge') return `${Math.round(v * 100)}%`;
  if (k === 'curve') return v < 0.95 ? `${v.toFixed(2)} late` : v > 1.05 ? `${v.toFixed(2)} early` : 'even';
  return `${v.toFixed(2)}×`;
}
function syncUI(): void {
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-way]'))
    b.setAttribute('aria-pressed', String(b.dataset['way'] === P.way));
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-spread]'))
    b.setAttribute('aria-pressed', String(b.dataset['spread'] === P.spread));
  for (const k of SLIDERS) {
    ($('s-' + k) as HTMLInputElement).value = String(P[k]);
    $('o-' + k).textContent = fmt(k, P[k]);
  }
  $('auto').setAttribute('aria-pressed', String(P.auto));
  $('auto').textContent = P.auto ? 'Autopilot' : 'You steer';
  $('note').textContent = WAYS[P.way].note;
  $('sub').textContent = `Mockup UI-011 · ${WAYS[P.way].name}${fullPeek ? ' · all full (held)' : ''}`;
  $('spreadNote').textContent = SPREADS[P.spread];
}
let hintT = 0;
function say(s: string): void {
  const h = $('hint');
  h.textContent = s;
  h.style.opacity = '1';
  clearTimeout(hintT);
  hintT = window.setTimeout(() => (h.style.opacity = '0'), 4500);
}

async function main(): Promise<void> {
  const host = $('host');
  W = host.clientWidth;
  H = host.clientHeight;
  renderer = await autoDetectRenderer({
    preference: 'webgl',
    width: W,
    height: H,
    resolution: Math.min(2, devicePixelRatio || 1),
    autoDensity: true,
    antialias: false,
    background: 0x000000,
    backgroundAlpha: 1,
  });
  host.append(renderer.canvas);
  renderer.canvas.setAttribute('aria-hidden', 'true');
  const planetTex: Record<string, Texture> = {};
  [...PLANET_HUES, START_PLANET_HUE].forEach((hue, k) => (planetTex['planet' + k] = planetTexture(hue)));
  T = {
    glow: softGlowTexture(),
    star: dotTexture(),
    halo: haloTexture(HALO_LILAC),
    startGlow: glowTexture(LEADER_GOLD),
    ...planetTex,
  };
  dotTex();
  leaderGlow = new Sprite({ texture: glowTexture(LEADER_GOLD), anchor: 0.5, alpha: LEADER_ALPHA });
  leaderCore = new Sprite({ texture: glowTexture(CORE_WHITE), anchor: 0.5, alpha: CORE_ALPHA });
  leaderLayer.addChild(leaderGlow, leaderCore);
  layoutStars();
  addEventListener('resize', () => {
    W = host.clientWidth;
    H = host.clientHeight;
    renderer.resize(W, H, Math.min(2, devicePixelRatio || 1));
    layoutStars();
  });

  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-way]')) {
    b.addEventListener('click', () => {
      P.way = b.dataset['way'] as WayId;
      save();
      syncUI();
    });
  }
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-spread]')) {
    b.addEventListener('click', () => {
      P.spread = b.dataset['spread'] as SpreadId;
      breatheT = 0;
      save();
      syncUI();
      say(SPREADS[P.spread]);
    });
  }
  for (const k of SLIDERS) {
    const el = $('s-' + k) as HTMLInputElement;
    el.addEventListener('input', () => {
      P[k] = Number(el.value);
      $('o-' + k).textContent = fmt(k, P[k]);
      save();
    });
    if (k === 'sparks') el.addEventListener('change', () => build());
  }
  $('hit').addEventListener('click', hit);
  $('heal').addEventListener('click', () => {
    lost.fill(0);
    say('Healed: hits undone');
  });
  const peek = $('peek');
  const peekOn = (on: boolean) => {
    fullPeek = on;
    peek.classList.toggle('held', on);
    syncUI();
  };
  peek.addEventListener('pointerdown', (e) => {
    peek.setPointerCapture(e.pointerId);
    peekOn(true);
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'])
    peek.addEventListener(ev, () => peekOn(false));
  peek.addEventListener('contextmenu', (e) => e.preventDefault());
  $('auto').addEventListener('click', () => {
    P.auto = !P.auto;
    save();
    pilot.tx = L.x;
    pilot.ty = L.y;
    if (!P.auto) say('Tap where your spark should go');
    syncUI();
  });
  $('slow').addEventListener('click', () => {
    slow = !slow;
    $('slow').setAttribute('aria-pressed', String(slow));
  });
  $('reset').addEventListener('click', () => {
    P = { ...DEF, way: P.way, spread: P.spread, auto: P.auto };
    save();
    build();
    syncUI();
  });
  const sheet = $('sheet');
  const optB = $('opts');
  optB.addEventListener('click', () => {
    const on = !sheet.classList.contains('on');
    sheet.classList.toggle('on', on);
    optB.setAttribute('aria-expanded', String(on));
  });
  renderer.canvas.addEventListener('pointerdown', (e) => {
    if (sheet.classList.contains('on')) {
      sheet.classList.remove('on');
      optB.setAttribute('aria-expanded', 'false');
      return;
    }
    if (P.auto) {
      say('Switch to You steer in More to tap where to go');
      return;
    }
    pilot.tx = camX + (e.clientX - W / 2) / P.zoom;
    pilot.ty = camY + (e.clientY - H / 2) / P.zoom;
  });

  build();
  syncUI();
  say('Switch ways below · Hit dims a patch · hold “All full” to compare');
  requestAnimationFrame((t) => {
    last = t;
    frame(t);
  });
}
void main();
