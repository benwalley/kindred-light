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
 * Rev 4, started over after the owner's notes on rev 3 (objects too small and slapped on a field,
 * a grid of star things; rev 2's band was closer; something beautiful and cohesive, like space but
 * better, for a game with few planets): Sky: River (one great river of gas lit from its heart,
 * with lit rims and dark dust pillars, colour drifting by area, river.frag), Veil (the river as
 * fine strands), Band (rev 2, for comparison), Off. Star dust is a random tile (no grid) laid
 * over it three times (sky.frag). Stars: Depth, Glow, Off. Colour: Aurora, Violet, Plain.
 * Rev 5, after the owner's notes on rev 4 (likes the placing and how still it stays; stars should
 * show most in dark space, not the reverse; real nebulae have fine detail, not blurry blobs; Band
 * had gas everywhere and bigger, more complete things; the river about half the time; look at
 * real stars): great nebula complexes over about half the sky, with faint gas everywhere between,
 * carved by hot stars inside (cavities, lit fronts, dark dust with lit edges, fine filaments,
 * colour layered by distance from the stars); stars everywhere, brightest in dark space, hidden
 * behind dust, clustered in the hearts, coloured by temperature with smooth cores and halos.
 * Rev 6, after the owner's notes on rev 5 (the smeared streaks look bad; some clouds and the faint
 * background texture are liked; too many bright stars, too busy; real nebulae and clouds have
 * detail): Sky: Nebulae (new, clouds.frag): each nebula a volume of gas looked through, billowing
 * clouds round a hollow blown by the hot young stars at its heart (drawn crisp, drawHearts), lit on
 * the faces that see them and dark with dust inside, over rev 5's faint texture; drawn into a cache
 * a little bigger than the screen a few strips a frame (SkyCache), as it moves so little. Rev 5
 * stays for comparison. Stars: fewer, few bright; star clouds dense with faint stars, cut by dark
 * lanes (sky.frag). Then, after the owner's reference pictures (billowing clouds lit gold with
 * deep blue shade and cyan glow; navy and gold areas of sky; many tiny stars; small detailed
 * shells and knots): colours by distance from the stars (warm, main, cool), deep blue shade, small
 * nebulae between the great ones, and a blue tint and golden star clouds over space.
 * Rev 7, after the owner's notes on rev 6 (close; the clouds look right; keep the small ones; a
 * little more texture in the sky, edges that fade rather than stop; a few controls to adjust):
 * softer star-cloud and lane edges, a fine mottling over empty space, and an Adjust group at the
 * top of More (Brightness, Glow, Sky texture and Blue tint are new).
 * ?sky=x,y&fix holds the sky at a point, for checking the look.
 * Runs the game's real simulation (src/sim: the Orbits flock, planets) drawn as play-scene.ts
 * draws it (Sharp). The autopilot circles the start planet, cruising and fast, while the zoom
 * eases in and out. Built by build.mjs.
 */
import { autoDetectRenderer, CanvasSource, Container, Geometry, Graphics, Mesh, RenderTexture, Shader, Sprite, Texture, UniformGroup, type Renderer } from 'pixi.js';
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
import riverFrag from './river.frag?raw';
import cloudsFrag from './clouds.frag?raw';
import fullscreenVert from '../../src/render/shaders/fullscreen.vert?raw';

type NebulaId = 'clouds' | 'river' | 'veil' | 'band' | 'off';
type StarsId = 'now' | 'fixed' | 'depth' | 'deep' | 'glow' | 'off';
type PaletteId = 'plain' | 'violet' | 'aurora' | 'mixed';
/** In the dock (Veil, the river as filaments, is not ready and stays out of it). */
const NEBULA_IDS: NebulaId[] = ['clouds', 'river', 'band', 'off'];
const STARS_IDS: StarsId[] = ['depth', 'glow', 'off'];
const PALETTE_IDS: PaletteId[] = ['aurora', 'violet', 'plain'];
type Rgb = readonly [number, number, number];
/** Space, three gas colours, a band's hot core and the gas's cool edge, 0 to 255. */
interface Palette {
  name: string;
  note: string;
  space: Rgb;
  gas: readonly [Rgb, Rgb, Rgb];
  core: Rgb;
  edge: Rgb;
  /** Rev 6: the gold glow nearest the stars and in star clouds; the deep blue of shade and space. */
  warm: Rgb;
  cool: Rgb;
}
const PALETTES: Record<PaletteId, Palette> = {
  plain: {
    name: 'Plain',
    note: 'Colour: Plain. The game’s Plain style as it is now: indigo, teal and rose, quiet and dark.',
    space: PLAIN.space,
    gas: PLAIN.nebula,
    core: [255, 226, 205],
    edge: [24, 74, 96],
    warm: [255, 196, 150],
    cool: [24, 46, 92],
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
    warm: [255, 178, 118],
    cool: [40, 40, 128],
  },
  aurora: {
    name: 'Aurora',
    note: 'Colour: Aurora. Strong magenta and teal over blue-black, with an orange-pink core: the boldest, like the space games.',
    space: [4, 6, 16],
    gas: [
      [210, 60, 182],
      [36, 160, 200],
      [70, 96, 240],
    ],
    core: [255, 196, 150],
    edge: [30, 150, 190],
    warm: [255, 150, 70],
    cool: [30, 55, 140],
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
    warm: [255, 150, 70],
    cool: [30, 55, 140],
  },
};
const $ = (id: string) => document.getElementById(id) as HTMLElement;
const SEED = 20261226;
const KEY = 'ui015r7';

const DEF = {
  nebula: 'clouds' as NebulaId,
  stars: 'depth' as StarsId,
  palette: 'aurora' as PaletteId,
  /** Sky: brightness, crispness (0 to 1), its scale (world px per noise unit), how far back it sits. */
  strength: 1.1,
  sharp: 0.6,
  size: 900,
  riverDist: 3,
  /** How wide the river is, how much dark dust, how bright its lit edges, the glow over the sky. */
  width: 0.08,
  dust: 0.8,
  /** Nebulae (rev 6): how full of clouds each is, and samples through the gas (more: finer, slower). */
  gas: 1,
  steps: 32,
  rims: 1,
  haze: 0.9,
  /** How far the colour drifts from area to area (0: one colour everywhere). */
  area: 0.12,
  /** The near veil: how much it shows, how far back it sits. */
  veil: 0.25,
  veilDist: 1.2,
  /** The sky is drawn this many times smaller than the screen, then scaled up. */
  res: 1,
  hue: 0,
  sat: 1,
  /** Stars: how many, how big, how bright, how much they twinkle, how far back. */
  count: 0.7,
  starSize: 1,
  starBright: 1,
  twinkle: 0,
  deep: 1,
  /** Glow: how far near stars streak at speed (0 to 1). */
  streak: 0.5,
  /** Star dust laid over the sky: how much, its tile's size (river units; bigger: larger, fewer), how bright. */
  starDust: 1,
  starDustSize: 1.4,
  starDustBright: 1,
  /** Star clouds: patches dense with faint stars, cut by dark lanes (rev 6). */
  starClouds: 1,
  /** Rev 7, the owner's Adjust dials: everything behind the flock, the glow round the hot stars,
   * how mottled empty space is, and its deep blue tint. */
  skyBright: 1,
  glow: 1,
  texture: 1,
  tint: 1,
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
  clouds: {
    name: 'Nebulae',
    note: 'Sky: Nebulae (rev 6). Each nebula is a volume of real-looking gas rather than stretched streaks: billowing clouds round a hollow blown by the hot young stars at its heart (the crisp blue-white cluster), the faces of the clouds that see those stars glowing gold, magenta further out, their shaded sides deep blue, the hollow glowing cyan, as in the owner’s reference pictures. Between the great ones, small ones: bubbles (a thin broken shell round one star) and compact glowing knots. Space itself is tinted deep blue in broad areas, with soft clouds of faint golden stars cut by dark lanes. Behind it all, rev 5’s faint texture. It sits far back and moves little, so it is drawn a few strips a frame into a cache a little bigger than the screen.',
  },
  river: {
    name: 'Rev 5',
    note: 'Sky: Rev 5, for comparison. Great nebula complexes, each many screens across, over about half the sky, with faint gas everywhere between. Like real Hubble and Webb pictures, each is carved by hot stars inside it: a hollow at its heart with glowing walls, bright fronts where the gas faces those stars, dark dust clouds with lit edges, fine filaments, and colour layered by distance from the stars. Stars everywhere, brightest in dark space, hidden behind dust, clustered at the hearts. It sits far back, so it moves and zooms little; a faint veil a little nearer slides over it.',
  },
  veil: {
    name: 'Veil',
    note: 'Sky: Veil. The same river, made of fine strands that sweep along its course, one side the cool colour and the other the warm, like the wreck of a star long gone.',
  },
  band: {
    name: 'Band',
    note: 'Sky: Band. Rev 2’s band as it was, for comparison (the owner found it closer than rev 3), now with the new star dust.',
  },
  off: { name: 'Off', note: 'Sky: Off. Plain dark space with its stars and star clouds.' },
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

/* ============ the sky ============ */
/**
 * Depth by distance: the game's zoom is a camera moving up and down, so a layer `k` back (in units
 * of the camera's height at zoom 1) shows at scale zoom / (1 + zoom × k): far layers hardly grow
 * or shrink as you zoom and drift slowly as you fly; at k 0 a layer is in the world.
 */
const depthScale = (zoom: number, k: number) => zoom / (1 + zoom * k);
const v4 = () => ({ value: new Float32Array(4), type: 'vec4<f32>' as const });
const v3 = () => ({ value: new Float32Array(3), type: 'vec3<f32>' as const });
const f1 = (value: number) => ({ value, type: 'f32' as const });
const riverUniforms = new UniformGroup({
  uSize: { value: new Float32Array(2), type: 'vec2<f32>' },
  uR: v4(),
  uV: v4(),
  uMode: f1(0),
  uStrength: f1(1),
  uSharp: f1(0.6),
  uWidth: f1(0.06),
  uDust: f1(0.8),
  uRims: f1(1),
  uHaze: f1(0.5),
  uArea: f1(0.35),
  uHue: f1(0),
  uSat: f1(1),
  uSpace: v3(),
  uColorA: v3(),
  uColorB: v3(),
  uColorC: v3(),
  uColorD: v3(),
  uColorE: v3(),
});
/** Rev 2's Band, kept as it was (the owner: closer than rev 3), drawn by space.frag. */
const bandUniforms = new UniformGroup({
  uSize: { value: new Float32Array(2), type: 'vec2<f32>' },
  uS0: v4(),
  uS1: v4(),
  uS2: v4(),
  uS3: v4(),
  uDrift: { value: new Float32Array(2), type: 'vec2<f32>' },
  uMode: f1(5),
  uStrength: f1(1.4),
  uSharp: f1(0.6),
  uHue: f1(0),
  uSat: f1(1),
  uStarsLit: f1(1),
  uCover: f1(0.65),
  uObjMany: f1(0.5),
  uMixed: f1(0),
  uSpace: v3(),
  uColorA: v3(),
  uColorB: v3(),
  uColorC: v3(),
  uColorD: v3(),
  uColorE: v3(),
});
const BAND_CELL = 260;
let riverPass: QuadPass;
let bandPass: QuadPass;
const nebulaSprite = new Sprite();
const nebulaTarget = new SmallTarget();
const skyTarget = new SmallTarget((t) => (nebulaSprite.texture = t));
let skyPass: QuadPass;
const skyUniforms = new UniformGroup({
  uSize: { value: new Float32Array(2), type: 'vec2<f32>' },
  uR: v4(),
  uMapA: v4(),
  uMapB: v4(),
  uFade: f1(0),
  uDust: f1(1),
  uDustSize: f1(2),
  uDustBright: f1(1),
  uClouds: f1(1),
  uWarm: v3(),
  uCool: v3(),
  uSkyBright: f1(1),
  uTint: f1(1),
  uTexAmt: f1(1),
});

/* ---- rev 6: the nebulae as gas, drawn into a cache ---- */
const MAX_NEB = 32;
const cloudUniforms = new UniformGroup({
  uC: v4(),
  uTexel: f1(200),
  uSteps: f1(24),
  uCount: f1(0),
  uCx: { value: new Float32Array(4 * MAX_NEB), type: 'vec4<f32>', size: MAX_NEB },
  uCp: { value: new Float32Array(4 * MAX_NEB), type: 'vec4<f32>', size: MAX_NEB },
  uCq: { value: new Float32Array(4 * MAX_NEB), type: 'vec4<f32>', size: MAX_NEB },
  uWarm: v3(),
  uCool: v3(),
  uStrength: f1(1),
  uSharp: f1(0.6),
  uDust: f1(0.8),
  uRims: f1(1),
  uGas: f1(1),
  uGlow: f1(1),
  uHaze: f1(0.5),
  uArea: f1(0.35),
  uHue: f1(0),
  uSat: f1(1),
  uSpace: v3(),
  uColorA: v3(),
  uColorB: v3(),
  uColorC: v3(),
  uColorD: v3(),
  uColorE: v3(),
});

/** A quad drawn over some rows of a target, keeping the rest: the cache is drawn a few strips a frame. */
class StripPass {
  readonly shader: Shader;
  private readonly geometry: Geometry;
  private readonly holder = new Container({ label: 'strip pass' });
  private readonly positions = new Float32Array(8);
  private readonly uvs = new Float32Array(8);

  constructor(fragment: string, resources: Record<string, unknown>) {
    this.shader = Shader.from({ gl: { vertex: fullscreenVert, fragment }, resources });
    this.geometry = new Geometry({
      attributes: { aPosition: this.positions, aUV: this.uvs },
      indexBuffer: new Uint32Array([0, 1, 2, 0, 2, 3]),
    });
    const mesh = new Mesh({ geometry: this.geometry, shader: this.shader });
    mesh.blendMode = 'none';
    this.holder.addChild(mesh);
  }

  /** Draws texel rows y0 to y1 of `target`. */
  draw(target: RenderTexture, y0: number, y1: number): void {
    const w = target.width;
    const h = target.height;
    this.positions.set([0, y0, w, y0, w, y1, 0, y1]);
    this.uvs.set([0, y0 / h, 1, y0 / h, 1, y1 / h, 0, y1 / h]);
    this.geometry.getBuffer('aPosition').update();
    this.geometry.getBuffer('aUV').update();
    renderer.render({ container: this.holder, target, clear: false });
  }
}
let cloudPass: StripPass;
/** Off: plain space, every star visible (alpha 0.6, sky.frag). */
const offUniforms = new UniformGroup({ uSpace: v3() });
const OFF_FRAG = 'precision highp float;\nin vec2 vUV;\nout vec4 finalColor;\nuniform vec3 uSpace;\nvoid main() { finalColor = vec4(uSpace, 0.6); }\n';
let offPass: QuadPass;

/**
 * The nebulae: at most one in each cell of a grid CELL units across, placed at random in it, so
 * they never line up. Coverage sets how many cells have one. Found by place, a few cells at a
 * time, so the work never grows with the sky (DEC-0079).
 */
const CELL = 6;
interface Neb {
  x: number;
  y: number;
  r: number;
  zc: number;
  power: number;
  turn: number;
  hollow: number;
  gas: number;
  seed: number;
  /** Small ones (rev 6, after the owner's references): finer clouds, often a shell round one star. */
  small: boolean;
  scale: number;
  shell: number;
}
function nebAt(i: number, j: number): Neb | undefined {
  const h = (k: number) => hash3(i, j, 900 + k);
  if (h(0) > Math.min(1, P.width * 8)) return undefined;
  return {
    x: (i + 0.15 + 0.7 * h(1)) * CELL,
    y: (j + 0.15 + 0.7 * h(2)) * CELL,
    r: CELL * (0.32 + 0.22 * h(3)),
    zc: 0.4 + 0.2 * h(4),
    power: 0.6 + 0.7 * h(5),
    turn: (h(6) - 0.5) * 0.9,
    hollow: 0.26 + 0.14 * h(7),
    gas: 0.85 + 0.3 * h(8),
    seed: h(9),
    small: false,
    scale: 1,
    shell: 0,
  };
}
/**
 * The small ones, in a finer grid: bubbles (a shell of gas round one star) and compact glowing
 * knots, scattered between the great nebulae (none inside one).
 */
const SMALL_CELL = 2.2;
function smallAt(i: number, j: number): Neb | undefined {
  const h = (k: number) => hash3(i, j, 1700 + k);
  if (h(0) > Math.min(1, P.width * 5)) return undefined;
  const x = (i + 0.15 + 0.7 * h(1)) * SMALL_CELL;
  const y = (j + 0.15 + 0.7 * h(2)) * SMALL_CELL;
  const bi = Math.floor(x / CELL);
  const bj = Math.floor(y / CELL);
  for (let dj = -1; dj <= 1; dj++)
    for (let di = -1; di <= 1; di++) {
      const big = nebAt(bi + di, bj + dj);
      if (big && Math.hypot(big.x - x, big.y - y) < big.r * 1.3) return undefined;
    }
  const bubble = h(3) < 0.4;
  const r = 0.28 + 0.34 * h(4);
  return {
    x,
    y,
    r,
    zc: 0.5,
    power: (bubble ? 0.35 : 0.45) + 0.5 * h(5),
    turn: (h(6) - 0.5) * 1.2,
    hollow: bubble ? 0.55 + 0.15 * h(7) : 0.18 + 0.1 * h(7),
    gas: bubble ? 0.7 : 1,
    seed: h(9),
    small: true,
    scale: (bubble ? 3.6 : 2.6) / Math.sqrt(r * 3),
    shell: bubble ? 0.9 : 0,
  };
}
/** The nebulae that reach into a rectangle of the sky (units). */
function nebsIn(x0: number, y0: number, x1: number, y1: number, out: Neb[]): Neb[] {
  out.length = 0;
  const reach = CELL * 0.54 * 1.5;
  for (let j = Math.floor((y0 - reach) / CELL); j <= Math.floor((y1 + reach) / CELL); j++) {
    for (let i = Math.floor((x0 - reach) / CELL); i <= Math.floor((x1 + reach) / CELL); i++) {
      const n = nebAt(i, j);
      if (!n) continue;
      const dx = Math.max(x0 - n.x, 0, n.x - x1);
      const dy = Math.max(y0 - n.y, 0, n.y - y1);
      if (Math.hypot(dx, dy) < n.r * 1.5 && out.length < MAX_NEB) out.push(n);
    }
  }
  const sr = 0.62 * 1.5;
  for (let j = Math.floor((y0 - sr) / SMALL_CELL); j <= Math.floor((y1 + sr) / SMALL_CELL); j++) {
    for (let i = Math.floor((x0 - sr) / SMALL_CELL); i <= Math.floor((x1 + sr) / SMALL_CELL); i++) {
      const n = smallAt(i, j);
      if (!n) continue;
      const dx = Math.max(x0 - n.x, 0, n.x - x1);
      const dy = Math.max(y0 - n.y, 0, n.y - y1);
      if (Math.hypot(dx, dy) < n.r * 1.5 && out.length < MAX_NEB) out.push(n);
    }
  }
  return out;
}

/** Where a cache was drawn: its middle and size (units), screen px per unit then, and its settings. */
interface Drawn {
  tex: RenderTexture;
  cx: number;
  cy: number;
  uw: number;
  uh: number;
  ppu: number;
  key: string;
}
const STRIPS = 12;
const STRIPS_PER_FRAME = 2;
const FADE_S = 0.4;
const cache = {
  free: [] as RenderTexture[],
  shown: undefined as Drawn | undefined,
  incoming: undefined as Drawn | undefined,
  fade: 1,
  job: undefined as (Drawn & { row: number; list: Neb[] }) | undefined,
  vel: { x: 0, y: 0 },
  last: { x: 0, y: 0 },
  /** For checking: caches drawn at once, and a few strips at a time. */
  drawnAtOnce: 0,
  drawnInStrips: 0,
};
(window as unknown as Record<string, unknown>).ui015Cache = cache;
const nebList: Neb[] = [];

function cacheKey(): string {
  return [P.palette, P.strength, P.sharp, P.size, P.width, P.dust, P.rims, P.gas, P.haze, P.area, P.hue, P.sat, P.res, P.steps, P.glow].join();
}
function takeTexture(w: number, h: number): RenderTexture {
  const i = cache.free.findIndex((t) => t.width === w && t.height === h);
  if (i >= 0) return cache.free.splice(i, 1)[0]!;
  return RenderTexture.create({ width: w, height: h, resolution: 1 });
}
function giveBack(d: Drawn | undefined): void {
  if (!d) return;
  if (cache.free.length < 3) cache.free.push(d.tex);
  else d.tex.destroy(true);
}
/** Starts drawing a cache centred on (cx, cy), at px per unit `ppu`. */
function newJob(cx: number, cy: number, ppu: number): Drawn & { row: number; list: Neb[] } {
  const margin = 0.25 * Math.max(W, H);
  const uw = (W + margin * 2) / ppu;
  const uh = (H + margin * 2) / ppu;
  const density = 1 / Math.max(1, P.res);
  const tw = Math.min(2048, Math.round((W + margin * 2) * density));
  const th = Math.min(2048, Math.round((H + margin * 2) * density));
  const list = nebsIn(cx - uw / 2, cy - uh / 2, cx + uw / 2, cy + uh / 2, []);
  return { tex: takeTexture(tw, th), cx, cy, uw, uh, ppu, key: cacheKey(), row: 0, list };
}
function setCloudUniforms(job: Drawn & { list: Neb[] }): void {
  const u = cloudUniforms.uniforms as Record<string, unknown>;
  (u.uC as Float32Array).set([job.cx, job.cy, job.uw, job.uh]);
  u.uTexel = job.tex.width / job.uw;
  u.uSteps = Math.round(P.steps);
  u.uCount = job.list.length;
  const cx = u.uCx as Float32Array;
  const cp = u.uCp as Float32Array;
  const cq = u.uCq as Float32Array;
  job.list.forEach((n, k) => {
    cx.set([n.x, n.y, n.r, n.zc], k * 4);
    cp.set([n.power, n.turn, n.hollow, n.gas], k * 4);
    cq.set([n.scale, n.shell, 0, 0], k * 4);
  });
  u.uStrength = P.strength;
  u.uSharp = P.sharp;
  u.uDust = P.dust;
  u.uRims = P.rims;
  u.uGas = P.gas;
  u.uGlow = P.glow;
  u.uHaze = P.haze;
  u.uArea = P.area;
  u.uHue = (P.hue * Math.PI) / 180;
  u.uSat = P.sat;
  setColours(u);
}
/** Draws the next strips of the job; true when it is done. */
function drawStrips(job: Drawn & { row: number; list: Neb[] }, strips: number): boolean {
  setCloudUniforms(job);
  const h = job.tex.height;
  for (let k = 0; k < strips && job.row < STRIPS; k++, job.row++) {
    cloudPass.draw(job.tex, Math.round((h * job.row) / STRIPS), Math.round((h * (job.row + 1)) / STRIPS));
  }
  return job.row >= STRIPS;
}
/** Whether a cache holds the view at (x, y), with `slack` units to spare. */
function holds(d: Drawn, x: number, y: number, ppu: number, slack: number): boolean {
  return Math.abs(x - d.cx) + W / 2 / ppu + slack <= d.uw / 2 && Math.abs(y - d.cy) + H / 2 / ppu + slack <= d.uh / 2;
}

/**
 * Keeps the cache ahead of the view: drawn at once when there is none or the settings changed, a
 * few strips a frame when the view will soon near its edge or the zoom has changed by a fifth, then
 * faded in over the last.
 */
function updateCache(x: number, y: number, ppu: number, seconds: number): void {
  if (seconds > 0) {
    const k = Math.min(1, seconds * 4);
    cache.vel.x += ((x - cache.last.x) / seconds - cache.vel.x) * k;
    cache.vel.y += ((y - cache.last.y) / seconds - cache.vel.y) * k;
  }
  if (Math.hypot(x - cache.last.x, y - cache.last.y) > 2) cache.vel.x = cache.vel.y = 0;
  cache.last.x = x;
  cache.last.y = y;
  const latest = cache.incoming ?? cache.shown;
  const key = cacheKey();
  if (!latest || latest.key !== key || !holds(latest, x, y, ppu, 0)) {
    // Nothing to show: draw it all now.
    if (cache.job) cache.free.push(cache.job.tex);
    cache.job = undefined;
    const job = newJob(x, y, ppu);
    drawStrips(job, STRIPS);
    cache.drawnAtOnce++;
    giveBack(cache.shown);
    giveBack(cache.incoming);
    cache.shown = job;
    cache.incoming = undefined;
    cache.fade = 1;
    return;
  }
  if (!cache.job) {
    const ratio = ppu / latest.ppu;
    const ahead = 0.8;
    const margin = (0.25 * Math.max(W, H)) / ppu;
    const ax = x + Math.max(-margin, Math.min(margin, cache.vel.x * ahead));
    const ay = y + Math.max(-margin, Math.min(margin, cache.vel.y * ahead));
    if (ratio < 0.84 || ratio > 1.2 || !holds(latest, ax, ay, ppu, margin * 0.15)) {
      const cx = x + Math.max(-margin * 0.6, Math.min(margin * 0.6, cache.vel.x * 1.2));
      const cy = y + Math.max(-margin * 0.6, Math.min(margin * 0.6, cache.vel.y * 1.2));
      cache.job = newJob(cx, cy, ppu);
    }
  }
  if (cache.job && cache.fade >= 1 && drawStrips(cache.job, STRIPS_PER_FRAME)) {
    if (cache.incoming) {
      giveBack(cache.shown);
      cache.shown = cache.incoming;
    }
    cache.incoming = cache.job;
    cache.job = undefined;
    cache.fade = 0;
    cache.drawnInStrips++;
  }
  if (cache.incoming) {
    cache.fade = Math.min(1, cache.fade + seconds / FADE_S);
    if (cache.fade >= 1) {
      giveBack(cache.shown);
      cache.shown = cache.incoming;
      cache.incoming = undefined;
    }
  }
}

/** A tile of smooth noise that repeats at its edges: r star clouds, g dark lanes, b deep blue areas. */
function noiseTile(): Texture {
  const n = 256;
  const data = new Uint8Array(n * n * 4);
  const lattice = (seed: number, cells: number) => {
    const v = new Float32Array(cells * cells);
    for (let k = 0; k < v.length; k++) v[k] = hash3(k % cells, Math.floor(k / cells), seed);
    return v;
  };
  const sample = (v: Float32Array, cells: number, x: number, y: number) => {
    const fx = (x / n) * cells;
    const fy = (y / n) * cells;
    const ix = Math.floor(fx);
    const iy = Math.floor(fy);
    const tx = fx - ix;
    const ty = fy - iy;
    const ux = tx * tx * (3 - 2 * tx);
    const uy = ty * ty * (3 - 2 * ty);
    const at = (a: number, b: number) => v[(((b % cells) + cells) % cells) * cells + (((a % cells) + cells) % cells)]!;
    const top = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * ux;
    const bot = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * ux;
    return top + (bot - top) * uy;
  };
  for (let ch = 0; ch < 3; ch++) {
    const octs = [4, 8, 16, 32, 64].map((cells, o) => ({ cells, amp: 0.5 ** o, v: lattice(331 + ch * 97 + o * 13, cells) }));
    const total = octs.reduce((a, o) => a + o.amp, 0);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        let s = 0;
        for (const o of octs) s += o.amp * sample(o.v, o.cells, x, y);
        data[(y * n + x) * 4 + ch] = Math.round((s / total) * 255);
      }
    }
  }
  for (let k = 0; k < n * n; k++) data[k * 4 + 3] = 255;
  const c = document.createElement('canvas');
  c.width = c.height = n;
  c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(data.buffer), n, n), 0, 0);
  const source = new CanvasSource({ resource: c, autoGenerateMipmaps: true, addressMode: 'repeat', scaleMode: 'linear' });
  return new Texture({ source });
}

function setColours(u: Record<string, unknown>): void {
  const pal = PALETTES[P.palette];
  unitOf(pal.space, u.uSpace as Float32Array);
  unitOf(pal.gas[0], u.uColorA as Float32Array);
  unitOf(pal.gas[1], u.uColorB as Float32Array);
  unitOf(pal.gas[2], u.uColorC as Float32Array);
  unitOf(pal.core, u.uColorD as Float32Array);
  unitOf(pal.edge, u.uColorE as Float32Array);
  if (u.uWarm) unitOf(pal.warm, u.uWarm as Float32Array);
  if (u.uCool) unitOf(pal.cool, u.uCool as Float32Array);
}

/** The sky's noise point at the camera and its screen px per unit (rev 6, unwrapped: the autopilot stays near home). */
/** For checking the look: ?sky=x,y moves the sky by that many units; with &fix it holds it there. */
const QUERY = new URLSearchParams(location.search);
const SKY_SHIFT = (QUERY.get('sky') ?? '0,0').split(',').map(Number);
const SKY_FIX = QUERY.has('fix') ? 0 : 1;
function skyAt(camX: number, camY: number, zoom: number): { x: number; y: number; ppu: number } {
  const S = Math.max(100, P.size);
  return { x: (camX / S) * SKY_FIX + (SKY_SHIFT[0] || 0), y: (camY / S) * SKY_FIX + (SKY_SHIFT[1] || 0), ppu: S * depthScale(zoom, P.riverDist) };
}

function drawNebula(camX: number, camY: number, zoom: number, seconds: number): void {
  nebulaSprite.visible = true;
  const su = skyUniforms.uniforms as Record<string, unknown>;
  const at = new Float32Array(4);
  const res = skyPass.shader.resources as Record<string, unknown>;
  if (P.nebula === 'clouds') {
    const k = skyAt(camX, camY, zoom);
    updateCache(k.x, k.y, k.ppu, seconds);
    const a = cache.shown!;
    const b = cache.incoming ?? a;
    at.set([k.x, k.y, k.ppu, 0]);
    (su.uMapA as Float32Array).set([k.x - a.cx, k.y - a.cy, a.uw, a.uh]);
    (su.uMapB as Float32Array).set([k.x - b.cx, k.y - b.cy, b.uw, b.uh]);
    su.uFade = cache.incoming ? cache.fade : 0;
    res.uTexA = a.tex.source;
    res.uTexB = b.tex.source;
  } else {
    const rt = nebulaTarget.fit(W, H, P.res);
    if (P.nebula === 'band') {
      const u = bandUniforms.uniforms as Record<string, unknown>;
      (u.uSize as Float32Array).set([W, H]);
      for (let k = 0; k < 4; k++) {
        const v = u['uS' + k] as Float32Array;
        if (k > 2) {
          v[3] = 0;
          continue;
        }
        const t = k / 2;
        const p = 0.2 + 0.65 * t;
        v.set([wrapPeriod((camX * p) / BAND_CELL, NOISE_PERIOD), wrapPeriod((camY * p) / BAND_CELL, NOISE_PERIOD), BAND_CELL * zoom ** p, 1 - 0.35 * t]);
      }
      setColours(u);
      bandPass.draw(renderer, rt);
      at.set(u.uS0 as Float32Array);
    } else if (P.nebula === 'river') {
      const u = riverUniforms.uniforms as Record<string, unknown>;
      (u.uSize as Float32Array).set([W, H]);
      const S = Math.max(100, P.size);
      (u.uR as Float32Array).set([wrapPeriod(camX / S, NOISE_PERIOD), wrapPeriod(camY / S, NOISE_PERIOD), S * depthScale(zoom, P.riverDist), 0]);
      const V = S * 0.6;
      (u.uV as Float32Array).set([wrapPeriod(camX / V, NOISE_PERIOD), wrapPeriod(camY / V, NOISE_PERIOD), V * depthScale(zoom, P.veilDist), P.veil]);
      u.uMode = 0;
      u.uStrength = P.strength;
      u.uSharp = P.sharp;
      u.uWidth = P.width;
      u.uDust = P.dust;
      u.uRims = P.rims;
      u.uHaze = P.haze;
      u.uArea = P.area;
      u.uHue = (P.hue * Math.PI) / 180;
      u.uSat = P.sat;
      setColours(u);
      riverPass.draw(renderer, rt);
      at.set(u.uR as Float32Array);
    } else {
      // Off: plain space, with the stars still laid over it.
      const k = skyAt(camX, camY, zoom);
      unitOf(PALETTES[P.palette].space, (offUniforms.uniforms as Record<string, unknown>).uSpace as Float32Array);
      offPass.draw(renderer, rt);
      at.set([k.x, k.y, k.ppu, 0]);
    }
    const units = [W / at[2]!, H / at[2]!];
    (su.uMapA as Float32Array).set([0, 0, units[0]!, units[1]!]);
    (su.uMapB as Float32Array).set([0, 0, units[0]!, units[1]!]);
    su.uFade = 0;
    res.uTexA = rt.source;
    res.uTexB = rt.source;
  }
  // The full-size pass: the sky scaled up, with the stars laid over it.
  const r = renderer.resolution;
  const sky = skyTarget.fit(W * r, H * r, 1);
  (su.uSize as Float32Array).set([W, H]);
  (su.uR as Float32Array).set(at);
  su.uDust = P.starDust;
  su.uDustSize = P.starDustSize;
  su.uDustBright = P.starDustBright;
  su.uClouds = P.starClouds;
  su.uSkyBright = P.skyBright;
  su.uTint = P.tint;
  su.uTexAmt = P.texture;
  unitOf(PALETTES[P.palette].warm, su.uWarm as Float32Array);
  unitOf(PALETTES[P.palette].cool, su.uCool as Float32Array);
  skyPass.draw(renderer, sky);
  nebulaSprite.width = W;
  nebulaSprite.height = H;
}

/**
 * A tile of stars placed at random (seeded, so it is the same each visit), wrapping at its edges,
 * mostly faint with a few bright: the star dust the full-size pass lays over the sky.
 */
function starDustTile(): Texture {
  const n = 1024;
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  let seed = 9157;
  const rnd = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  // Star colours by temperature, and how common each is: mostly white and pale yellow, a few
  // blue-white and orange, faint red ones; the colour is subtle, as in a photograph.
  const temps: [string, number][] = [
    ['200,215,255', 0.08],
    ['235,240,255', 0.32],
    ['255,248,235', 0.3],
    ['255,228,196', 0.18],
    ['255,200,160', 0.12],
  ];
  const pick = () => {
    let u = rnd();
    for (const [rgb, share] of temps) {
      if (u < share) return rgb;
      u -= share;
    }
    return temps[1]![0];
  };
  const dab = (x: number, y: number, r: number, inner: string, outer: string, a: number) => {
    for (const ox of [-n, 0, n]) {
      for (const oy of [-n, 0, n]) {
        const cx = x + ox;
        const cy = y + oy;
        if (cx < -r * 3 || cy < -r * 3 || cx > n + r * 3 || cy > n + r * 3) continue;
        const grad = g.createRadialGradient(cx, cy, 0, cx, cy, r);
        grad.addColorStop(0, `rgba(${inner},${a})`);
        grad.addColorStop(0.4, `rgba(${outer},${a * 0.5})`);
        grad.addColorStop(1, `rgba(${outer},0)`);
        g.fillStyle = grad;
        g.fillRect(cx - r, cy - r, r * 2, r * 2);
      }
    }
  };
  for (let i = 0; i < 2000; i++) {
    const x = rnd() * n;
    const y = rnd() * n;
    // Many faint, very few bright (brightness falls off steeply, like star counts by magnitude;
    // rev 6: fewer bright, the owner found rev 5 too busy).
    const b = rnd() ** 6;
    const tint = pick();
    // A smooth falloff from the core; a bright star's core is white with its colour round it,
    // and only the brightest have a faint wide glow.
    dab(x, y, 1.1 + 2.2 * b, b > 0.45 ? '255,255,255' : tint, tint, 0.25 + 0.75 * Math.sqrt(b));
    if (b > 0.8) dab(x, y, 6 + 10 * b, tint, tint, 0.05 + 0.1 * b);
  }
  const source = new CanvasSource({ resource: c, autoGenerateMipmaps: true, addressMode: 'repeat', scaleMode: 'linear' });
  return new Texture({ source });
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
/** By temperature, weighted as real stars are: mostly white and pale yellow, some blue-white and orange. */
const STAR_COLOURS = [
  [236, 240, 255],
  [255, 248, 236],
  [236, 240, 255],
  [255, 248, 236],
  [205, 218, 255],
  [255, 226, 194],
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
          // Few bright, many faint (rev 6: fewer bright than rev 5).
          let alpha = (f.glow ? 0.45 + 0.55 * b : 0.12 + 0.75 * b * b * b) * fade * f.bright * P.starBright;
          if (P.twinkle > 0 && !still) {
            const ph = hash3(cx, cy, salt + 17) * 6.283;
            alpha *= 1 - P.twinkle * 0.5 * (1 + Math.sin(clock * (1.5 + 2 * b) + ph));
          }
          if (alpha < 0.02) continue;
          const r = (0.35 + 1.1 * b * b * b) * f.size * P.starSize;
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
          if (f.spikes && b > 0.97) {
            // The brightest few get crisp four-point spikes, as a camera sees a bright star.
            const sp = starSprite(T['spike']!);
            placeStar(sp, x, y, r * 16, Math.min(1, alpha * 1.2), 0);
            sp.rotation = 0.35;
            sp.tint = hex(GLOW_CORE);
          }
          const hue = f.dust ? STAR_COLOURS[0] : STAR_COLOURS[Math.floor(hash3(cx, cy, salt + 23) * STAR_COLOURS.length)] ?? STAR_COLOURS[0];
          s.tint = hex(hue);
          if (b > 0.92 && !f.dust) {
            // A bright star's soft glow, in its own colour, round its white core.
            const halo = starSprite(T['glow']!);
            placeStar(halo, x, y, r * 9, alpha * 0.3, pe);
            halo.tint = hex(hue);
          }
        }
      }
    }
  }
}

/**
 * Rev 6: the young hot stars at each nebula's heart, which light it and blew its hollow: a small
 * crisp cluster, blue-white, the brightest with spikes. They sit with the sky and move with it.
 */
const HOT = [
  [200, 220, 255],
  [228, 236, 255],
  [182, 204, 255],
] as const;
const heartList: Neb[] = [];
function drawHearts(camX: number, camY: number, zoom: number): void {
  const k = skyAt(camX, camY, zoom);
  const hw = W / 2 / k.ppu;
  const hh = H / 2 / k.ppu;
  nebsIn(k.x - hw, k.y - hh, k.x + hw, k.y + hh, heartList);
  for (const n of heartList) {
    // A small one has a single star (a bubble's) or two or three (a knot's).
    const count = n.small ? (n.shell > 0 ? 1 : 2 + Math.floor(n.seed * 2)) : 5 + Math.floor(n.seed * 8);
    for (let i = 0; i < count; i++) {
      const h = (salt: number) => hash3(Math.round(n.x * 100), Math.round(n.y * 100), i * 7 + salt);
      const ang = h(1) * Math.PI * 2;
      const dist = n.r * 0.12 * Math.sqrt(h(2));
      const x = W / 2 + (n.x + Math.cos(ang) * dist - k.x) * k.ppu;
      const y = H / 2 + (n.y + Math.sin(ang) * dist - k.y) * k.ppu;
      if (x < -40 || y < -40 || x > W + 40 || y > H + 40) continue;
      const b = i === 0 ? 1 : h(3) ** 2;
      const alpha = (0.35 + 0.65 * b) * Math.min(1, n.power) * P.starBright;
      const size = (n.small ? 0.9 + 1.4 * b : 1.3 + 2.2 * b) * P.starSize;
      const halo = starSprite(T['glow']!);
      placeStar(halo, x, y, size * 7, alpha * 0.3, 0);
      halo.tint = hex(GLOW_BLUE);
      const s = starSprite(T['star']!);
      placeStar(s, x, y, size, alpha, 0);
      s.tint = hex(HOT[Math.floor(h(4) * HOT.length)] ?? HOT[0]);
      if (b > 0.8 && !n.small) {
        const sp = starSprite(T['spike']!);
        placeStar(sp, x, y, size * 9, Math.min(1, alpha), 0);
        sp.rotation = 0.35;
        sp.tint = hex(GLOW_CORE);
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
        { p: 0, k: 6 * d, seed: 2, per: 2, size: 0.8, bright: 0.95, spacing: 90, dust: false },
        { p: 0, k: 2 * d, seed: 3, per: 2, size: 0.95, bright: 1.1, spacing: 150, dust: false },
        { p: 0, k: 0.6 * d, seed: 4, per: 1, size: 1.2, bright: 1.3, spacing: 200, dust: false, spikes: true },
      );
      if (P.stars === 'deep') fields.push({ p: 1.8, seed: 5, per: 1, size: 0.8, bright: 0.35, spacing: 110, dust: true });
      if (P.stars === 'glow')
        fields.push({ p: 1.7, seed: 6, per: 2, size: 1.7, bright: 1, spacing: 130, dust: false, glow: true });
    }
    for (const f of fields) drawField(f, camX, camY, zoom, clock, still);
  }
  if (P.nebula === 'clouds') drawHearts(camX, camY, zoom);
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

  drawNebula(camX, camY, zoom, seconds);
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
  'riverDist',
  'width',
  'gas',
  'dust',
  'rims',
  'haze',
  'area',
  'veil',
  'veilDist',
  'hue',
  'sat',
  'res',
  'steps',
  'count',
  'starSize',
  'starBright',
  'twinkle',
  'deep',
  'streak',
  'starDust',
  'starDustSize',
  'starDustBright',
  'starClouds',
  'skyBright',
  'glow',
  'texture',
  'tint',
  'sparks',
] as const;
type SliderKey = (typeof SLIDERS)[number];
function fmt(k: SliderKey, v: number): string {
  if (k === 'size') return `${v} px`;
  if (k === 'veil' || k === 'area' || k === 'dust') return `${Math.round(v * 100)}%`;
  if (k === 'res') return v === 1 ? 'full' : `÷${v}`;
  if (k === 'hue') return `${v > 0 ? '+' : ''}${v}°`;
  if (k === 'sparks' || k === 'steps') return String(v);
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
  $('sub').textContent = `Mockup UI-015 rev 7 · ${NEBULAE[P.nebula].name} · ${STARS[P.stars].name} · ${PALETTES[P.palette].name}`;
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
  riverPass = new QuadPass(riverFrag, { riverUniforms });
  bandPass = new QuadPass(spaceFrag, { nebulaUniforms: bandUniforms });
  cloudPass = new StripPass(cloudsFrag, { cloudUniforms });
  offPass = new QuadPass(OFF_FRAG, { offUniforms });
  skyPass = new QuadPass(skyFrag, {
    skyUniforms,
    uTexA: Texture.WHITE.source,
    uTexB: Texture.WHITE.source,
    uStars: starDustTile().source,
    uNoise: noiseTile().source,
  });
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
  say('The flock circles home among the nebulae; the zoom eases in and out');
  requestAnimationFrame((t) => {
    last = t;
    frame(t);
  });
}
void main();
