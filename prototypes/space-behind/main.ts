/**
 * Mockup UI-015: the space behind the flock (PH3, VIS-04). The owner found PH3.1's nebula blobby,
 * its stars odd (some ride along with the flock, all jump when you zoom) and the whole backdrop
 * lifeless as you move: "I want to see extreme beauty as you move". Two switches:
 * - Nebula: Now (PH3.1's clouds), Wisps (gas folded over itself, crisp), Veins (thin bright
 *   filaments), Dust (glowing cloud cut by dark lanes), Lit (wisps lit from within by hot stars).
 *   Every one but Now is up to four slices of gas at different depths that move and zoom with the
 *   camera by their own amounts, so the cloud opens round you as you fly; detail is added as you
 *   zoom in, so it never blurs. Off hides it. Rev 2, after the owner's reference pictures (Milky
 *   Way photographs, space games): Band, a river of light with a hot core, dark lanes and fine
 *   star dust crowded into it (sky.frag), with thin veils at nearer depths over it.
 * - Stars: Now (the game's star layers, as built: they ride along and jump when you zoom), Fixed
 *   (one field fixed in space, like the planets), Depth (three fields at different depths), Deep
 *   (Depth, plus faint dust drifting past in front, faster than the world). The new ones zoom
 *   about the screen's middle and keep an even number of stars at every zoom, and never repeat.
 *   Glow (rev 2) adds big blue-white stars in front of the world that streak at speed.
 * - Colour (rev 2): Plain (the game's style now), Violet, Aurora.
 * Rev 3, after the owner's answers (Veins liked best, but too many layers; everything but the
 * planets should be background you fly past, moving little; zoomed out it should be distinct
 * galaxies and nebulae in chunks, not noise; like real space shots, more interesting; Depth
 * stars; Aurora colours, perhaps changing by area; dust stars must not come and go): Sky:
 * Objects (new: far galaxies, nebulae, clusters and rings in cells, with a faint near veil),
 * Veins, Band, Wisps, Off. Everything sits back by distance (depthScale), and the dust stars crowd
 * only by the layer they move with, fading at the edge. Stars: Depth (now behind the world),
 * Deep, Glow, Off. Colour adds Mixed.
 * Runs the game's real simulation (src/sim: the Orbits flock, planets) drawn as play-scene.ts
 * draws it (Sharp). The autopilot circles the start planet, cruising and fast, while the zoom
 * eases in and out. Built by build.mjs.
 */
import { autoDetectRenderer, Container, Graphics, Sprite, Texture, UniformGroup, type Renderer } from 'pixi.js';
import { createTuning, type Tuning } from '../../src/config/tuning';
import { createLeaderSummary, createSim, type Sim } from '../../src/sim';
import { createRockList, HEARTH_LOOK, routeAround, START_PLANET_LOOK, type RockList } from '../../src/sim/rocks';
import { GONE } from '../../src/sim/state';
import { QuadPass, SmallTarget } from '../../src/render/effects/quad';
import { StarLayer } from '../../src/render/effects/star-layer';
import { NOISE_PERIOD, wrapPeriod } from '../../src/render/effects/fx-math';
import { PLAIN, unitOf } from '../../src/render/styles';
import {
  dotTexture,
  glowTexture,
  haloTexture,
  HALO_RADII,
  HALO_LILAC,
  HEARTH_HUE,
  planetTexture,
  PLANET_HUES,
  SPARK_GOLD,
  LEADER_GOLD,
  CORE_WHITE,
  RUSH_AMBER,
  START_PLANET_HUE,
  STAR_TINT,
  softGlowTexture,
  sparkDotTexture,
} from '../../src/render/textures';
import spaceFrag from './space.frag?raw';
import skyFrag from './sky.frag?raw';

type NebulaId = 'now' | 'wisps' | 'veins' | 'dust' | 'lit' | 'band' | 'objects' | 'off';
type StarsId = 'now' | 'fixed' | 'depth' | 'deep' | 'glow' | 'off';
type PaletteId = 'plain' | 'violet' | 'aurora' | 'mixed';
/** What the dock offers in rev 3 (the others stay in the code for the record). */
const NEBULA_IDS: NebulaId[] = ['objects', 'veins', 'band', 'wisps', 'off'];
const STARS_IDS: StarsId[] = ['depth', 'deep', 'glow', 'off'];
const PALETTE_IDS: PaletteId[] = ['aurora', 'violet', 'plain', 'mixed'];
const NEBULA_MODE: Record<NebulaId, number> = { now: 0, wisps: 1, veins: 2, dust: 3, lit: 4, band: 5, objects: 6, off: -1 };
type Rgb = readonly [number, number, number];
/** Space, three gas colours, a band's hot core and the gas's cool edge, 0 to 255. */
interface Palette {
  name: string;
  note: string;
  space: Rgb;
  gas: readonly [Rgb, Rgb, Rgb];
  core: Rgb;
  edge: Rgb;
}
const PALETTES: Record<PaletteId, Palette> = {
  plain: {
    name: 'Plain',
    note: 'Colour: Plain. The game’s Plain style as it is now: indigo, teal and rose, quiet and dark.',
    space: PLAIN.space,
    gas: PLAIN.nebula,
    core: [255, 226, 205],
    edge: [24, 74, 96],
  },
  violet: {
    name: 'Violet',
    note: 'Colour: Violet. A deep violet night, blue round it, rose where the gas is thick and a warm white core: the colours of a Milky Way photograph. Cool, so the gold flock stands out.',
    space: [6, 5, 20],
    gas: [
      [104, 58, 196],
      [52, 92, 214],
      [222, 104, 190],
    ],
    core: [255, 222, 196],
    edge: [36, 150, 170],
  },
  aurora: {
    name: 'Aurora',
    note: 'Colour: Aurora. Strong magenta and teal over blue-black, with an orange-pink core: the boldest, like the space games.',
    space: [4, 6, 16],
    gas: [
      [210, 60, 182],
      [28, 170, 160],
      [70, 96, 240],
    ],
    core: [255, 196, 150],
    edge: [20, 200, 170],
  },
  mixed: {
    name: 'Mixed',
    note: 'Colour: Mixed. Aurora’s colours, but each nebula turns them round the wheel by its own amount, so one is teal, the next rose, the next gold: a taste of colour that changes from place to place.',
    space: [4, 6, 16],
    gas: [
      [210, 60, 182],
      [28, 170, 160],
      [70, 96, 240],
    ],
    core: [255, 196, 150],
    edge: [20, 200, 170],
  },
};
const $ = (id: string) => document.getElementById(id) as HTMLElement;
const SEED = 20261226;
const KEY = 'ui015r3';

const DEF = {
  nebula: 'objects' as NebulaId,
  stars: 'depth' as StarsId,
  palette: 'aurora' as PaletteId,
  /** Nebula: brightness, crispness (0 to 1), cloud size at zoom 1 (screen px per noise cell). */
  strength: 1.2,
  sharp: 0.6,
  size: 260,
  /** Slices of gas, and how much the nearest and farthest move with the camera (1: as the planets). */
  slices: 2,
  near: 0.3,
  far: 0.08,
  /** The nebula is drawn this many times smaller than the screen, then scaled up. */
  res: 2,
  hue: 0,
  sat: 1,
  /** Lit: how strongly the stars inside light the gas. */
  lit: 1.3,
  /** How much of the sky has gas, 0 to 1. */
  cover: 0.65,
  /** How fast the gas drifts on its own, px/s (0: still, so no gas ever slides across the stars). */
  drift: 0,
  /** Stars: how many, how big, how bright, how much they twinkle; Depth's farthest field. */
  count: 1,
  starSize: 1,
  starBright: 1,
  twinkle: 0,
  /** Depth: how far back the star fields sit (times their own distances), so they move less than the planets. */
  deep: 1,
  /** Objects: the share of places that hold one (0 to 1), the size of a place (world px), how far
   * back they sit (0: in the world; more: they zoom and move less), the near veil's strength and distance. */
  objMany: 0.6,
  objSize: 3200,
  objDist: 8,
  veil: 0.35,
  veilDist: 3,
  /** Glow: big near stars; how far near stars streak at speed (0 to 1). */
  streak: 0.5,
  /** Star dust drawn in the gas: how much, how big, how bright. */
  dust: 0.8,
  dustSize: 1,
  dustBright: 1,
  zoom: 1.4,
  sparks: 1000,
  auto: true,
  autoZoom: true,
};
let P = { ...DEF };
try {
  const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<typeof DEF> | null;
  if (saved) P = { ...DEF, ...saved };
  if (!NEBULA_IDS.includes(P.nebula)) P.nebula = DEF.nebula;
  if (!STARS_IDS.includes(P.stars)) P.stars = DEF.stars;
  if (!PALETTE_IDS.includes(P.palette)) P.palette = DEF.palette;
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

const NEBULAE: Record<NebulaId, { name: string; note: string }> = {
  now: {
    name: 'Now',
    note: 'Nebula: Now. PH3.1’s clouds as built: smooth noise, the same size at every zoom, barely moving as you fly. For comparison.',
  },
  wisps: {
    name: 'Wisps',
    note: 'Nebula: Wisps. Gas folded over itself, with crisp edges and fine detail that grows as you zoom in. Its slices sit at different depths, so as you fly the near gas slides past the far and the cloud opens round you.',
  },
  veins: {
    name: 'Veins',
    note: 'Nebula: Veins. Thin bright filaments, like the wreck of an old star, gathered in wide drifts, mostly dark between. Sharpness thins them.',
  },
  dust: {
    name: 'Dust',
    note: 'Nebula: Dust. A glowing cloud cut by dark lanes of dust that hide what is behind them: near lanes slide across far glow, the strongest sense of depth.',
  },
  lit: {
    name: 'Lit',
    note: 'Nebula: Lit. Wisps lit from within by hot stars hidden in the gas: white near each star, the gas’s own colour further out. Stars inside sets how strongly.',
  },
  band: {
    name: 'Band',
    note: 'Nebula: Band. A river of light winding across the sky, like the Milky Way seen from inside: a hot core, cooler gas out to a glowing edge, dark dust lanes along it, and thousands of fine stars crowded into it. Thin veils of gas at nearer depths slide over it as you fly.',
  },
  objects: {
    name: 'Objects',
    note: 'Sky: Objects. Things far away in dark space, which you pass one by one: emission nebulae of glowing veins round young stars, cut by dust; spiral galaxies, tilted, with warm hearts and blue arms; smooth elliptical galaxies; balls of thousands of old stars; small ring nebulae; and tiny galaxies farther still. They sit far back, so they hardly grow or shrink as you zoom and drift slowly as you fly; a faint veil of veins sits a little nearer. Zoom out and you see several at once with stars between.',
  },
  off: { name: 'Off', note: 'Nebula: Off. Plain dark space.' },
};
const STARS: Record<StarsId, { name: string; note: string }> = {
  now: {
    name: 'Now',
    note: 'Stars: Now. The game’s layers as built (one tile repeated, at a fifth, half and four fifths of the camera’s speed). The slow ones ride along with your flock, and away from the start every zoom makes them jump.',
  },
  fixed: {
    name: 'Fixed',
    note: 'Stars: Fixed. One field fixed in space, like the planets: they pass at your own speed and zoom with the world. Fainter stars fade in as you zoom in, so the sky is never empty or crowded. Never repeats.',
  },
  depth: {
    name: 'Depth',
    note: 'Stars: Depth. Three fields behind the world at different distances, each moving and zooming by its distance about the middle of the screen: all move less than the planets, the nearer faster, and nothing jumps. The brightest few have crisp spikes. Distance sets how far back they sit.',
  },
  deep: {
    name: 'Deep',
    note: 'Stars: Deep. Depth, plus faint specks of dust drifting past in front, faster than the world, so even slow flight feels like moving.',
  },
  glow: {
    name: 'Glow',
    note: 'Stars: Glow. Depth, plus big glowing blue-white stars in front of the world: they pass faster than the planets and stretch into streaks when you fly fast (Streaks), for a strong sense of speed.',
  },
  off: { name: 'Off', note: 'Stars: Off. Only the star dust drawn into the sky.' },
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
const SHARP_EDGE = 0.6;
const SHARP_OPACITY = 0.6;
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
const HALO_ALPHA = 0.08;
const START_GLOW_RADII = 1.4;
const START_GLOW_ALPHA = 0.3;
const OUTLINE_ALPHA = 0.35;
const HEARTH_AURA_ACROSS = 6.4;
const HEARTH_AURA_ALPHA = 0.5;
const HEARTH_CORE_ACROSS = 2.6;
const HEARTH_CORE_ALPHA = 0.95;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
function mix(a: readonly number[], b: readonly number[], t: number): number {
  const r = (a[0] ?? 0) + ((b[0] ?? 0) - (a[0] ?? 0)) * t;
  const g = (a[1] ?? 0) + ((b[1] ?? 0) - (a[1] ?? 0)) * t;
  const bl = (a[2] ?? 0) + ((b[2] ?? 0) - (a[2] ?? 0)) * t;
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(bl);
}
const rgbOf = (hex: number) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
const hex = (rgb: readonly number[]) => mix(rgb, rgb, 0);

/* ============ the sim ============ */
let tuning: Tuning;
let sim: Sim;
const L = createLeaderSummary();
const rocks: RockList = createRockList();
let prevX = new Float32Array(0);
let prevY = new Float32Array(0);
let crowd = new Float32Array(0);
let home = { x: 0, y: 0 };

function build(): void {
  tuning = createTuning();
  sim = createSim({ tuning, sparks: P.sparks, seed: SEED });
  const n = sim.queries.getSparkCount();
  prevX = new Float32Array(n);
  prevY = new Float32Array(n);
  crowd = new Float32Array(n);
  home = { x: tuning.field.startPlanetX, y: tuning.field.startPlanetY };
  capture();
  pilot.reset();
  makeSprites(n);
}
function capture(): void {
  const a = sim.queries.getSparkArrays();
  prevX.set(a.posX.subarray(0, prevX.length));
  prevY.set(a.posY.subarray(0, prevY.length));
}

/* ============ the autopilot ============ */
/** It circles the start planet this far out, cruising and fast in turn, each leg this long (s). */
const ROUND = 2200;
const CRUISE = 110;
const FAST = 300;
const LEG = 9;
/** The zoom it eases through while Auto zoom is on, each held this long (s), and how fast. */
const ZOOMS = [1.4, 4.4, 2.2, 0.5, 0.25, 0.9, 3];
const ZOOM_HOLD = 6;
const ZOOM_EASE = 0.9;
const pilot = {
  vx: 0,
  vy: 0,
  tx: 0,
  ty: 0,
  legT: 0,
  fast: false,
  zoomT: 0,
  zoomK: 0,
  text: '',
  reset() {
    this.vx = this.vy = 0;
    this.tx = this.ty = 0;
    this.legT = 0;
    this.fast = false;
  },
};
const way = { x: 0, y: 0 };

function toward(x: number, y: number, speed: number, margin: number, want: { x: number; y: number }): number {
  routeAround(L.x, L.y, x, y, rocks, margin, way);
  const wx = way.x - L.x;
  const wy = way.y - L.y;
  const d = Math.hypot(wx, wy) || 1;
  want.x = (wx / d) * speed;
  want.y = (wy / d) * speed;
  return Math.hypot(x - L.x, y - L.y);
}

function drive(dt: number): { x: number; y: number } {
  const want = { x: 0, y: 0 };
  if (!P.auto) {
    const dist = Math.hypot(pilot.tx - L.x, pilot.ty - L.y);
    if (dist > 6) {
      const s = Math.min(FAST, Math.sqrt(2 * 120 * Math.max(0, dist - 2)));
      toward(pilot.tx, pilot.ty, s, 40, want);
      pilot.text = 'Going where you tapped';
    } else pilot.text = 'At rest';
    return want;
  }
  pilot.legT += dt;
  if (pilot.legT > LEG) {
    pilot.legT = 0;
    pilot.fast = !pilot.fast;
  }
  const ang = Math.atan2(L.y - home.y, L.x - home.x) + 0.45;
  const out = Math.hypot(L.x - home.x, L.y - home.y);
  const r = out < ROUND * 0.6 ? out + 600 : ROUND;
  toward(home.x + Math.cos(ang) * r, home.y + Math.sin(ang) * r, pilot.fast ? FAST : CRUISE, 70, want);
  pilot.text = pilot.fast ? 'Flying fast' : 'Cruising';
  return want;
}

let refillT = 0;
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
  (a.velX as Float32Array)[L.index] = pilot.vx;
  (a.velY as Float32Array)[L.index] = pilot.vy;
  capture();
  sim.step();
  // Here only: the flock never stays hurt, so it can fly for as long as you watch.
  refillT += dt;
  if (refillT > 1) {
    refillT = 0;
    const light = a.light as Float32Array;
    let gone = 0;
    for (let i = 0; i < light.length; i++) {
      if (a.group[i] === GONE) gone++;
      else light[i] = 100;
    }
    if (gone > light.length * 0.1) build();
  }
}

/* ============ the nebula ============ */
const nebulaUniforms = new UniformGroup({
  uSize: { value: new Float32Array(2), type: 'vec2<f32>' },
  uS0: { value: new Float32Array(4), type: 'vec4<f32>' },
  uS1: { value: new Float32Array(4), type: 'vec4<f32>' },
  uS2: { value: new Float32Array(4), type: 'vec4<f32>' },
  uS3: { value: new Float32Array(4), type: 'vec4<f32>' },
  uDrift: { value: new Float32Array(2), type: 'vec2<f32>' },
  uMode: { value: 1, type: 'f32' },
  uStrength: { value: 1, type: 'f32' },
  uSharp: { value: 0.6, type: 'f32' },
  uHue: { value: 0, type: 'f32' },
  uSat: { value: 1, type: 'f32' },
  uStarsLit: { value: 1, type: 'f32' },
  uCover: { value: 0.5, type: 'f32' },
  uObjMany: { value: 0.5, type: 'f32' },
  uMixed: { value: 0, type: 'f32' },
  uSpace: { value: new Float32Array(3), type: 'vec3<f32>' },
  uColorA: { value: new Float32Array(3), type: 'vec3<f32>' },
  uColorB: { value: new Float32Array(3), type: 'vec3<f32>' },
  uColorD: { value: new Float32Array(3), type: 'vec3<f32>' },
  uColorE: { value: new Float32Array(3), type: 'vec3<f32>' },
  uColorC: { value: new Float32Array(3), type: 'vec3<f32>' },
});
let nebulaPass: QuadPass;
const nebulaSprite = new Sprite();
const nebulaTarget = new SmallTarget();
const skyTarget = new SmallTarget((t) => (nebulaSprite.texture = t));
let skyPass: QuadPass;
const skyUniforms = new UniformGroup({
  uSize: { value: new Float32Array(2), type: 'vec2<f32>' },
  uS0: { value: new Float32Array(4), type: 'vec4<f32>' },
  uDust: { value: 1, type: 'f32' },
  uDustSize: { value: 1, type: 'f32' },
  uDustBright: { value: 1, type: 'f32' },
});
let driftX = 0;
let driftY = 0;

/**
 * Depth by distance (rev 3): the game's zoom is a camera moving up and down, so a layer `k` back
 * (in units of the camera's height at zoom 1) shows at scale zoom / (1 + zoom × k): far layers
 * hardly grow or shrink as you zoom and drift slowly as you fly; at k 0 a layer is in the world.
 */
const depthScale = (zoom: number, k: number) => zoom / (1 + zoom * k);

/** Objects: the far things (slice 0), a near veil of veins (1), tiny far galaxies (2). */
function drawObjects(camX: number, camY: number, zoom: number, u: Record<string, unknown>): void {
  const C = Math.max(1000, P.objSize);
  const far = depthScale(zoom, P.objDist);
  (u.uS0 as Float32Array).set([wrapPeriod(camX / C, NOISE_PERIOD), wrapPeriod(camY / C, NOISE_PERIOD), C * far, 1]);
  const V = Math.max(20, P.size) * 4;
  const near = depthScale(zoom, P.veilDist);
  (u.uS1 as Float32Array).set([wrapPeriod(camX / V, NOISE_PERIOD), wrapPeriod(camY / V, NOISE_PERIOD), V * near, P.veil]);
  const T2 = C * 0.3;
  const tiny = depthScale(zoom, P.objDist * 3);
  (u.uS2 as Float32Array).set([wrapPeriod(camX / T2, NOISE_PERIOD), wrapPeriod(camY / T2, NOISE_PERIOD), T2 * tiny, 1]);
  (u.uS3 as Float32Array)[3] = 0;
}

function drawNebula(camX: number, camY: number, zoom: number, seconds: number, still: boolean): void {
  const mode = NEBULA_MODE[P.nebula];
  nebulaSprite.visible = mode >= 0;
  if (mode < 0) return;
  const rt = nebulaTarget.fit(W, H, P.res);
  const u = nebulaUniforms.uniforms as Record<string, unknown>;
  const size = u.uSize as Float32Array;
  size[0] = W;
  size[1] = H;
  const cell = Math.max(20, P.size);
  if (!still) {
    driftX = wrapPeriod(driftX + (P.drift * seconds) / cell, NOISE_PERIOD);
    driftY = wrapPeriod(driftY + (P.drift * 0.6 * seconds) / cell, NOISE_PERIOD);
  }
  (u.uDrift as Float32Array).set([driftX, driftY]);
  // Now is one sheet as PH3.1 built it: it barely moves and never zooms.
  if (P.nebula === 'objects') drawObjects(camX, camY, zoom, u);
  const now = P.nebula === 'now';
  const k = P.nebula === 'objects' ? 0 : now ? 1 : Math.max(1, Math.min(4, Math.round(P.slices)));
  for (let s = 0; s < 4; s++) {
    const v = u['uS' + s] as Float32Array;
    if (P.nebula === 'objects') break;
    if (s >= k) {
      v[3] = 0;
      continue;
    }
    // Far to near: how much this slice moves with the camera, and zooms with it.
    const t = k === 1 ? 1 : s / (k - 1);
    const p = now ? 0.04 : P.far + (P.near - P.far) * t;
    const cellPx = now ? 520 : cell * Math.pow(zoom, Math.min(1.2, p));
    v[0] = wrapPeriod((camX * p) / cell, NOISE_PERIOD);
    v[1] = wrapPeriod((camY * p) / cell, NOISE_PERIOD);
    if (now) {
      v[0] = wrapPeriod((camX * p) / 520, NOISE_PERIOD);
      v[1] = wrapPeriod((camY * p) / 520, NOISE_PERIOD);
    }
    v[2] = cellPx;
    // The nearest slices show a little less, so the flock stays clear over them.
    v[3] = now ? 1 : 1 - 0.35 * t;
  }
  u.uMode = mode;
  u.uStrength = P.strength;
  u.uSharp = P.sharp;
  u.uHue = (P.hue * Math.PI) / 180;
  u.uSat = P.sat;
  u.uStarsLit = P.lit;
  u.uCover = P.cover;
  u.uObjMany = P.objMany;
  u.uMixed = P.palette === 'mixed' ? 1 : 0;
  const pal = PALETTES[P.palette];
  unitOf(pal.space, u.uSpace as Float32Array);
  unitOf(pal.gas[0], u.uColorA as Float32Array);
  unitOf(pal.gas[1], u.uColorB as Float32Array);
  unitOf(pal.gas[2], u.uColorC as Float32Array);
  unitOf(pal.core, u.uColorD as Float32Array);
  unitOf(pal.edge, u.uColorE as Float32Array);
  nebulaPass.draw(renderer, rt);
  // The full-size pass: the nebula scaled up, with fine star dust where the gas is.
  const r = renderer.resolution;
  const sky = skyTarget.fit(W * r, H * r, 1);
  const su = skyUniforms.uniforms as Record<string, unknown>;
  (su.uSize as Float32Array).set([W, H]);
  (su.uS0 as Float32Array).set(u.uS0 as Float32Array);
  su.uDust = P.dust;
  su.uDustSize = P.dustSize;
  su.uDustBright = P.dustBright;
  skyPass.shader.resources.uTexture = rt.source;
  skyPass.draw(renderer, sky);
  nebulaSprite.width = W;
  nebulaSprite.height = H;
}

/* ============ the stars ============ */
/** Four thin crisp rays and a bright point, white, for the brightest stars. */
function spikeTexture(): Texture {
  const n = 128;
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  const m = n / 2;
  for (const [dx, dy] of [
    [1, 0],
    [0, 1],
  ] as const) {
    const grad = g.createLinearGradient(m - dx * m, m - dy * m, m + dx * m, m + dy * m);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.9)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    if (dx) g.fillRect(0, m - 0.75, n, 1.5);
    else g.fillRect(m - 0.75, 0, 1.5, n);
  }
  const core = g.createRadialGradient(m, m, 0, m, m, 6);
  core.addColorStop(0, 'rgba(255,255,255,1)');
  core.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = core;
  g.fillRect(m - 6, m - 6, 12, 12);
  return Texture.from(c);
}

/**
 * A star field at depth `p` (1: fixed in space like the planets; under 1 farther, over 1 nearer):
 * a star at world (x, y) shows at the screen's middle plus (x - camera) × zoom × p, so it moves
 * and zooms by its depth about the middle and nothing jumps. Stars come from a hash of their
 * cell, in levels of cells each half the last; a level shows once its cells are at least
 * `spacing` px on screen, fading in, so the sky keeps an even number of stars at every zoom and
 * the work stays fixed (DEC-0079).
 */
interface Field {
  /** Either a share of the camera's motion (p, linear in zoom), or a distance back (k, depthScale). */
  p: number;
  k?: number;
  spikes?: boolean;
  seed: number;
  /** Stars per cell, size and brightness (times the sliders), and the base spacing, screen px. */
  per: number;
  size: number;
  bright: number;
  spacing: number;
  dust: boolean;
  glow?: boolean;
}
const LEVELS = 12;
const TOP_CELL = 65536;
const STAR_COLOURS = [
  [220, 228, 255],
  [255, 244, 228],
  [190, 210, 255],
  [255, 214, 170],
] as const;
const GLOW_BLUE = [120, 165, 255] as const;
const GLOW_CORE = [225, 236, 255] as const;
const starSprites: Sprite[] = [];
let starsUsed = 0;
const starHolder = new Container({ blendMode: 'add' });

function hash3(x: number, y: number, z: number): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** The camera's speed on screen per unit of depth, px/s, for streaks. */
const camVel = { x: 0, y: 0 };
function starSprite(tex: Texture): Sprite {
  let s = starSprites[starsUsed];
  if (!s) {
    s = new Sprite({ texture: tex, anchor: 0.5 });
    starSprites.push(s);
    starHolder.addChild(s);
  }
  starsUsed++;
  s.texture = tex;
  s.visible = true;
  return s;
}
/** Places a round star of `size` px, stretched along the camera's motion when near (streaks). */
function placeStar(s: Sprite, x: number, y: number, size: number, alpha: number, p: number): void {
  s.position.set(x, y);
  const v = Math.hypot(camVel.x, camVel.y) * p;
  // Only past a cruise do they stretch, so streaks mean speed.
  const len = p >= 1 ? Math.max(0, v * 0.07 * P.streak * (p - 0.6) - 8) : 0;
  if (len > 0.5) {
    s.rotation = Math.atan2(camVel.y, camVel.x);
    s.width = size + len;
    s.height = size;
    s.alpha = Math.min(1, alpha * Math.sqrt(size / (size + len)));
  } else {
    s.rotation = 0;
    s.width = s.height = size;
    s.alpha = Math.min(1, alpha);
  }
}

function drawField(f: Field, camX: number, camY: number, zoom: number, clock: number, still: boolean): void {
  const scale = f.k === undefined ? zoom * f.p : depthScale(zoom, f.k);
  const pe = scale / zoom;
  const spacing = f.spacing / Math.sqrt(Math.max(0.05, P.count));
  const halfW = W / 2 / scale;
  const halfH = H / 2 / scale;
  for (let lv = 0; lv < LEVELS; lv++) {
    const c = TOP_CELL / 2 ** lv;
    const onScreen = c * scale;
    if (onScreen < spacing) break;
    const fade = clamp01((onScreen - spacing) / spacing);
    const x0 = Math.floor((camX - halfW) / c);
    const x1 = Math.floor((camX + halfW) / c);
    const y0 = Math.floor((camY - halfH) / c);
    const y1 = Math.floor((camY + halfH) / c);
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        for (let k = 0; k < f.per; k++) {
          const salt = f.seed * 101 + lv * 13 + k;
          const wx = (cx + hash3(cx, cy, salt)) * c;
          const wy = (cy + hash3(cx, cy, salt + 7)) * c;
          const x = W / 2 + (wx - camX) * scale;
          const y = H / 2 + (wy - camY) * scale;
          if (x < -8 || y < -8 || x > W + 8 || y > H + 8) continue;
          const b = hash3(cx, cy, salt + 11);
          let alpha = (f.glow ? 0.45 + 0.55 * b : 0.18 + 0.7 * b * b) * fade * f.bright * P.starBright;
          if (P.twinkle > 0 && !still) {
            const ph = hash3(cx, cy, salt + 17) * 6.283;
            alpha *= 1 - P.twinkle * 0.5 * (1 + Math.sin(clock * (1.5 + 2 * b) + ph));
          }
          if (alpha < 0.02) continue;
          const r = (0.35 + 1.1 * b * b) * f.size * P.starSize;
          if (f.glow) {
            // A wide blue halo round a crisp core.
            const halo = starSprite(T['glow']!);
            placeStar(halo, x, y, r * 8, alpha * 0.9, pe);
            halo.tint = hex(GLOW_BLUE);
            const core = starSprite(T['star']!);
            placeStar(core, x, y, Math.max(1.6, r * 2.6), alpha, pe);
            core.tint = hex(GLOW_CORE);
            continue;
          }
          const s = starSprite(T['star']!);
          placeStar(s, x, y, Math.max(0.6, r * 2), alpha, pe);
          if (f.spikes && b > 0.95) {
            // The brightest few get crisp four-point spikes, as a camera sees a bright star.
            const sp = starSprite(T['spike']!);
            placeStar(sp, x, y, r * 16, Math.min(1, alpha * 1.2), 0);
            sp.rotation = 0.35;
            sp.tint = hex(GLOW_CORE);
          }
          const hue = f.dust ? STAR_COLOURS[0] : STAR_COLOURS[Math.floor(hash3(cx, cy, salt + 23) * 4)] ?? STAR_COLOURS[0];
          s.tint = hex(hue);
        }
      }
    }
  }
}

/** Now: the game's tile layers, with their zoom as built (camera × parallax × zoom). */
let nowLayers: StarLayer[] = [];
const NOW_LAYERS = [
  { p: 0.2, seed: 4243, count: 160, size: 0.7, bright: 0.6 },
  { p: 0.5, seed: 778, count: 110, size: 1, bright: 1 },
  { p: 0.8, seed: 9157, count: 28, size: 1.5, bright: 1.2 },
];

let lastCamX = 0;
let lastCamY = 0;
function drawStars(camX: number, camY: number, zoom: number, clock: number, still: boolean, seconds: number): void {
  starsUsed = 0;
  if (seconds > 0) {
    // The camera's motion on screen, eased a little so streaks do not flicker.
    const k = Math.min(1, seconds * 10);
    camVel.x += (((camX - lastCamX) / seconds) * zoom - camVel.x) * k;
    camVel.y += (((camY - lastCamY) / seconds) * zoom - camVel.y) * k;
  }
  if (Math.hypot(camX - lastCamX, camY - lastCamY) > 2000 || still) camVel.x = camVel.y = 0;
  lastCamX = camX;
  lastCamY = camY;
  const now = P.stars === 'now';
  NOW_LAYERS.forEach((l, k) => nowLayers[k]?.update(now, camX, camY, zoom, l.p, W, H, STAR_TINT));
  if (!now) {
    const fields: Field[] = [];
    if (P.stars === 'fixed') fields.push({ p: 1, seed: 1, per: 2, size: 1, bright: 1, spacing: 120, dust: false });
    else if (P.stars !== 'off') {
      // Three fields back behind the world, farthest first: all move less than the planets.
      const d = Math.max(0.05, P.deep);
      fields.push(
        { p: 0, k: 6 * d, seed: 2, per: 2, size: 0.75, bright: 0.65, spacing: 90, dust: false },
        { p: 0, k: 2 * d, seed: 3, per: 2, size: 0.9, bright: 0.85, spacing: 150, dust: false },
        { p: 0, k: 0.6 * d, seed: 4, per: 1, size: 1.15, bright: 1, spacing: 200, dust: false, spikes: true },
      );
      if (P.stars === 'deep') fields.push({ p: 1.8, seed: 5, per: 1, size: 0.8, bright: 0.35, spacing: 110, dust: true });
      if (P.stars === 'glow')
        fields.push({ p: 1.7, seed: 6, per: 2, size: 1.7, bright: 1, spacing: 130, dust: false, glow: true });
    }
    for (const f of fields) drawField(f, camX, camY, zoom, clock, still);
  }
  for (let k = starsUsed; k < starSprites.length; k++) starSprites[k]!.visible = false;
}

/* ============ drawing ============ */
let renderer: Renderer;
const stage = new Container();
const nowStarLayer = new Container();
const planetLayer = new Container();
const outlines = new Graphics();
const sparkLayer = new Container({ blendMode: 'add' });
const leaderLayer = new Container({ blendMode: 'add' });
stage.addChild(nebulaSprite, nowStarLayer, starHolder, planetLayer, outlines, sparkLayer, leaderLayer);

let T: Record<string, Texture>;
let glows: Sprite[] = [];
let dots: Sprite[] = [];
let leaderGlow: Sprite;
let leaderCore: Sprite;
const planetSprites: Sprite[] = [];
let W = 0;
let H = 0;
let zoom = DEF.zoom;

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

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

function render(alpha: number, seconds: number, clock: number): void {
  const a = sim.queries.getSparkArrays();
  const n = Math.min(sim.queries.getSparkCount(), dots.length);
  const li = L.index;
  const group = a.group;
  const lerpX = (i: number) => (prevX[i] ?? 0) + ((a.posX[i] ?? 0) - (prevX[i] ?? 0)) * alpha;
  const lerpY = (i: number) => (prevY[i] ?? 0) + ((a.posY[i] ?? 0) - (prevY[i] ?? 0)) * alpha;
  const camX = lerpX(li);
  const camY = lerpY(li);
  const sx = (x: number) => (x - camX) * zoom + W / 2;
  const sy = (y: number) => (y - camY) * zoom + H / 2;
  const still = reducedMotion.matches;

  drawNebula(camX, camY, zoom, seconds, still);
  drawStars(camX, camY, zoom, clock, still, seconds);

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
  const colours = [...PLANET_HUES, START_PLANET_HUE, HEARTH_HUE];
  for (let k = 0; k < rocks.count; k++) {
    const x = sx(rocks.x[k] ?? 0);
    const y = sy(rocks.y[k] ?? 0);
    const r = (rocks.r[k] ?? 0) * zoom;
    const lookOf = rocks.look[k] ?? 0;
    const ring = pooled(T['halo']!);
    ring.position.set(x, y);
    ring.width = ring.height = r * 2 * HALO_RADII;
    ring.alpha = HALO_ALPHA * Math.min(1, tuning.rock.pull);
    const body = pooled(T['planet' + lookOf] ?? T['planet0']!);
    body.position.set(x, y);
    body.width = body.height = r * 2;
    if (lookOf === START_PLANET_LOOK) {
      const warm = pooled(T['startGlow']!);
      warm.blendMode = 'add';
      warm.position.set(x, y);
      warm.width = warm.height = r * 2 * START_GLOW_RADII;
      warm.alpha = START_GLOW_ALPHA;
    }
    if (lookOf === HEARTH_LOOK) {
      const aura = pooled(T['hearthAura']!);
      aura.blendMode = 'add';
      aura.position.set(x, y);
      aura.width = aura.height = r * HEARTH_AURA_ACROSS;
      aura.alpha = HEARTH_AURA_ALPHA;
      const core = pooled(T['hearthCore']!);
      core.blendMode = 'add';
      core.position.set(x, y);
      core.width = core.height = r * HEARTH_CORE_ACROSS;
      core.alpha = HEARTH_CORE_ALPHA;
    }
    const isHearth = lookOf === HEARTH_LOOK;
    const c = colours[lookOf] ?? PLANET_HUES[0];
    outlines.circle(x, y, r).stroke({ width: isHearth ? 1.6 : 1.2, color: hex(c), alpha: isHearth ? 0.85 : OUTLINE_ALPHA });
  }
  for (let k = used; k < planetSprites.length; k++) planetSprites[k]!.visible = false;

  // The flock, as the game draws it (Sharp, DEC-0075).
  let meanDensity = 0;
  let meanVX = 0;
  let meanVY = 0;
  let members = 0;
  for (let i = 0; i < n; i++) {
    if (i === li || group[i] === GONE) continue;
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
  const safe = tuning.send.safeSpeed;
  const top = tuning.lead.topSpeed;
  for (let i = 0; i < n; i++) {
    const dot = dots[i]!;
    const glow = glows[i]!;
    const g = group[i] ?? 0;
    dot.visible = glow.visible = i !== li && g !== GONE;
    if (!dot.visible) continue;
    const x = sx(lerpX(i));
    const y = sy(lerpY(i));
    const near = clamp01(0.5 + 0.5 * (a.depth[i] ?? 0));
    const size = orbitHalf * (ORBIT_NEAR_SIZE + ORBIT_FAR_SIZE * near);
    const vx = a.velX[i] ?? 0;
    const vy = a.velY[i] ?? 0;
    const speed = Math.hypot(vx, vy);
    const against = Math.hypot(vx - meanVX, vy - meanVY);
    const streak = 1 + Math.min(ORBIT_STREAK_CAP, (ORBIT_STREAK_OWN * speed + ORBIT_STREAK_AGAINST * against) / ORBIT_STREAK_PER);
    const packed = (crowd[i] ?? 0) + ((a.density[i] ?? 0) - (crowd[i] ?? 0)) * densityEase;
    crowd[i] = packed;
    const worldSize = size / Math.max(zoom, 1e-3);
    const dim = 1 / (1 + ORBIT_CROWD * packed * worldSize * worldSize);
    const ratio = meanDensity > 0 ? packed / meanDensity : 1;
    const bright = (ORBIT_FAR_LIGHT + ORBIT_NEAR_LIGHT * near) * dim * (ORBIT_DENSE_BASE + ORBIT_DENSE_PER * Math.min(ORBIT_DENSE_CAP, ratio));
    const white = Math.min(1, ORBIT_WHITE_NEAR * near * near + ORBIT_WHITE_DENSE * Math.min(ORBIT_WHITE_CAP, Math.max(0, ratio - 1)));
    const rushing = clamp01((speed - safe) / Math.max(1, top - safe));
    let tnt = mix(SPARK_GOLD, ORBIT_WHITE, white);
    if (rushing > 0) tnt = mix(rgbOf(tnt), RUSH_AMBER, rushing * SHARP_RUSH_WARM);
    const r = Math.max(SHARP_CORE_MIN, size * SHARP_CORE * (1 + SHARP_NEAR_BIG * (near - 0.5) * 2));
    const along = 1 + (streak - 1) * SHARP_STREAK;
    const heading = a.heading[i] ?? 0;
    dot.tint = tnt;
    dot.position.set(x, y);
    dot.rotation = heading;
    dot.width = r * 2 * along;
    dot.height = r * 2;
    dot.alpha = SHARP_OPACITY;
    glow.tint = tnt;
    glow.position.set(x, y);
    glow.rotation = heading;
    glow.width = size * SHARP_GLOW * 2 * Math.sqrt(along);
    glow.height = size * SHARP_GLOW * 2;
    glow.alpha = Math.min(1, bright * SHARP_GLOW_ALPHA);
    glow.visible = glow.alpha > 0.003;
  }

  // Your spark, as the game draws it.
  const lx = sx(lerpX(li));
  const ly = sy(lerpY(li));
  const scale = Math.max(zoom, LEADER_MIN_SCALE);
  leaderGlow.position.set(lx, ly);
  leaderGlow.width = leaderGlow.height = LEADER_HALF * 2 * scale;
  leaderCore.position.set(lx, ly);
  leaderCore.width = leaderCore.height = CORE_HALF * 2 * scale;

  renderer.render(stage);
}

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
  const scaled = slow ? rdt * 0.3 : rdt;
  acc += scaled;
  clock += scaled;
  let steps = 0;
  while (acc >= dt && steps < 6) {
    stepOnce(dt);
    acc -= dt;
    steps++;
  }
  if (steps === 6) acc = 0;
  // Auto zoom: ease through ZOOMS, about the middle of the screen, as a slow pinch would.
  if (P.autoZoom) {
    pilot.zoomT += rdt;
    if (pilot.zoomT > ZOOM_HOLD) {
      pilot.zoomT = 0;
      pilot.zoomK = (pilot.zoomK + 1) % ZOOMS.length;
    }
    const target = ZOOMS[pilot.zoomK] ?? 1;
    zoom = Math.exp(Math.log(zoom) + (Math.log(target) - Math.log(zoom)) * Math.min(1, rdt * ZOOM_EASE));
  }
  render(acc / dt, scaled, clock);
  frames++;
  chipT -= rdt;
  if (chipT <= 0) {
    $('leg').textContent = pilot.text;
    $('zoomv').textContent = `${zoom.toFixed(2)}×`;
    $('fps').textContent = String(Math.round(frames / (0.5 - chipT)));
    ($('s-zoom') as HTMLInputElement).value = String(zoom);
    $('o-zoom').textContent = `${zoom.toFixed(2)}×`;
    frames = 0;
    chipT = 0.5;
  }
  requestAnimationFrame(frame);
}

const SLIDERS = [
  'strength',
  'sharp',
  'size',
  'slices',
  'near',
  'far',
  'res',
  'hue',
  'sat',
  'cover',
  'drift',
  'count',
  'starSize',
  'starBright',
  'twinkle',
  'deep',
  'streak',
  'objMany',
  'objSize',
  'objDist',
  'veil',
  'veilDist',
  'dust',
  'dustSize',
  'dustBright',
  'sparks',
] as const;
type SliderKey = (typeof SLIDERS)[number];
function fmt(k: SliderKey, v: number): string {
  if (k === 'size' || k === 'objSize') return `${v} px`;
  if (k === 'objMany' || k === 'veil') return `${Math.round(v * 100)}%`;
  if (k === 'slices') return v === 1 ? '1 slice' : `${v} slices`;
  if (k === 'res') return v === 1 ? 'full' : `÷${v}`;
  if (k === 'hue') return `${v > 0 ? '+' : ''}${v}°`;
  if (k === 'drift') return `${v} px/s`;
  if (k === 'sparks') return String(v);
  if (k === 'sharp' || k === 'twinkle' || k === 'streak') return `${Math.round(v * 100)}%`;
  return `${v.toFixed(2).replace(/0$/, '')}×`;
}
function syncUI(): void {
  for (const attr of ['nebula', 'stars', 'palette'] as const)
    for (const b of document.querySelectorAll<HTMLButtonElement>(`[data-${attr}]`))
      b.setAttribute('aria-pressed', String(b.dataset[attr] === P[attr]));
  for (const k of SLIDERS) {
    ($('s-' + k) as HTMLInputElement).value = String(P[k]);
    $('o-' + k).textContent = fmt(k, P[k]);
  }
  $('autop').setAttribute('aria-pressed', String(P.auto));
  $('autop').textContent = P.auto ? 'Autopilot' : 'You steer';
  $('autoz').setAttribute('aria-pressed', String(P.autoZoom));
  $('note-nebula').textContent = NEBULAE[P.nebula].note;
  $('note-stars').textContent = STARS[P.stars].note;
  $('note-palette').textContent = PALETTES[P.palette].note;
  $('sub').textContent = `Mockup UI-015 rev 3 · ${NEBULAE[P.nebula].name} · ${STARS[P.stars].name} · ${PALETTES[P.palette].name}`;
}
let hintT = 0;
function say(s: string): void {
  const h = $('hint');
  h.textContent = s;
  h.style.opacity = '1';
  clearTimeout(hintT);
  hintT = window.setTimeout(() => (h.style.opacity = '0'), 4500);
}
function setZoom(z: number, manual: boolean): void {
  zoom = Math.max(0.22, Math.min(4.4, z));
  if (manual && P.autoZoom) {
    P.autoZoom = false;
    save();
    syncUI();
    say('Auto zoom off: pinch, or − and +');
  }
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
    background: 0x05060f,
    backgroundAlpha: 1,
  });
  host.append(renderer.canvas);
  renderer.canvas.setAttribute('aria-hidden', 'true');
  nebulaPass = new QuadPass(spaceFrag, { nebulaUniforms });
  skyPass = new QuadPass(skyFrag, { skyUniforms, uTexture: Texture.WHITE.source });
  const planetTex: Record<string, Texture> = {};
  [...PLANET_HUES, START_PLANET_HUE, HEARTH_HUE].forEach((hue, k) => (planetTex['planet' + k] = planetTexture(hue)));
  T = {
    glow: softGlowTexture(),
    dot: sparkDotTexture(SHARP_EDGE),
    star: dotTexture(),
    spike: spikeTexture(),
    halo: haloTexture(HALO_LILAC),
    startGlow: glowTexture(LEADER_GOLD),
    hearthAura: glowTexture(HEARTH_HUE),
    hearthCore: glowTexture(LEADER_GOLD),
    ...planetTex,
  };
  nowLayers = NOW_LAYERS.map((l, k) => new StarLayer(`now ${k}`, T['star']!, l.seed, l.count, l.size, l.bright));
  for (const l of nowLayers) nowStarLayer.addChild(l.layer);
  leaderGlow = new Sprite({ texture: glowTexture(LEADER_GOLD), anchor: 0.5, alpha: LEADER_ALPHA });
  leaderCore = new Sprite({ texture: glowTexture(CORE_WHITE), anchor: 0.5, alpha: CORE_ALPHA });
  leaderLayer.addChild(leaderGlow, leaderCore);
  zoom = P.zoom;
  const dock = $('dock');
  const fitDock = () => document.documentElement.style.setProperty('--dock', `${dock.offsetHeight}px`);
  fitDock();
  addEventListener('resize', () => {
    W = host.clientWidth;
    H = host.clientHeight;
    renderer.resize(W, H, Math.min(2, devicePixelRatio || 1));
    fitDock();
  });

  for (const attr of ['nebula', 'stars', 'palette'] as const) {
    for (const b of document.querySelectorAll<HTMLButtonElement>(`[data-${attr}]`)) {
      b.addEventListener('click', () => {
        (P as Record<string, unknown>)[attr] = b.dataset[attr];
        save();
        syncUI();
      });
    }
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
  const zs = $('s-zoom') as HTMLInputElement;
  zs.addEventListener('input', () => setZoom(Number(zs.value), true));
  $('zin').addEventListener('click', () => setZoom(zoom * 1.5, true));
  $('zout').addEventListener('click', () => setZoom(zoom / 1.5, true));
  $('autoz').addEventListener('click', () => {
    P.autoZoom = !P.autoZoom;
    save();
    syncUI();
    say(P.autoZoom ? 'The zoom eases in and out on its own' : 'Pinch, or − and +, to zoom');
  });
  $('autop').addEventListener('click', () => {
    P.auto = !P.auto;
    save();
    pilot.tx = L.x;
    pilot.ty = L.y;
    if (P.auto) pilot.reset();
    else say('Tap where your spark should go');
    syncUI();
  });
  $('slow').addEventListener('click', () => {
    slow = !slow;
    $('slow').setAttribute('aria-pressed', String(slow));
  });
  $('reset').addEventListener('click', () => {
    P = { ...DEF, nebula: P.nebula, stars: P.stars, palette: P.palette, auto: P.auto, autoZoom: P.autoZoom };
    zoom = P.zoom;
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

  // Pinch to zoom about the middle (as the game's Lead does); a tap steers when the autopilot is off.
  const touches = new Map<number, { x: number; y: number }>();
  let pinchFrom = 0;
  let moved = false;
  const canvas = renderer.canvas;
  canvas.addEventListener('pointerdown', (e) => {
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved = false;
    if (touches.size === 2) {
      const [a, b] = [...touches.values()];
      pinchFrom = Math.hypot(a!.x - b!.x, a!.y - b!.y);
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!touches.has(e.pointerId)) return;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2) {
      const [a, b] = [...touches.values()];
      const d = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      if (pinchFrom > 0 && d > 0) setZoom((zoom * d) / pinchFrom, true);
      pinchFrom = d;
      moved = true;
    }
  });
  const lift = (e: PointerEvent) => {
    const was = touches.size;
    touches.delete(e.pointerId);
    if (was !== 1 || moved) return;
    if (sheet.classList.contains('on')) {
      sheet.classList.remove('on');
      optB.setAttribute('aria-expanded', 'false');
      return;
    }
    if (P.auto) {
      say('Switch to You steer in More to tap where to go');
      return;
    }
    pilot.tx = L.x + (e.clientX - W / 2) / zoom;
    pilot.ty = L.y + (e.clientY - H / 2) / zoom;
    say('Going there');
  };
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', (e) => touches.delete(e.pointerId));
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      setZoom(zoom * Math.exp(-e.deltaY * 0.0015), true);
    },
    { passive: false },
  );

  build();
  syncUI();
  say('The flock circles home past far galaxies and nebulae; the zoom eases in and out');
  requestAnimationFrame((t) => {
    last = t;
    frame(t);
  });
}
void main();
