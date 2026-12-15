/**
 * Mockup UI-009: how a spark looks. Runs the game's real simulation (src/sim, the Orbits flock)
 * and draws it with PixiJS as the game does. Rev 1 had five looks; rev 2 keeps Now (the game
 * today, drawn as play-scene.ts draws it), Sharp and Aura (Stars and Discs are in git history),
 * plus Ringed (rev 3: a dot inside a ring in a darker or lighter shade of its colour),
 * and adds a mix of five colours, each with a slider for its share. An autopilot flies a
 * loop (rest, cruise, fast, a U-turn, slow curves, stop); "Hold: Now" shows the game's look
 * while held. Built into one page by build.mjs.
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
  planetTexture,
  PLANET_HUES,
  SPARK_GOLD,
  LEADER_GOLD,
  CORE_WHITE,
  RUSH_AMBER,
  START_PLANET_HUE,
  STAR_TILE,
  STAR_TINT,
  starTile,
} from '../../src/render/textures';

type LookId = 'now' | 'sharp' | 'aura' | 'ringed';
const LOOK_IDS: LookId[] = ['now', 'sharp', 'aura', 'ringed'];
const $ = (id: string) => document.getElementById(id) as HTMLElement;
const SEED = 20261215;

const DEF = {
  look: 'sharp' as LookId,
  sparks: 1000,
  zoom: 1,
  size: 1,
  glow: 1,
  bright: 1,
  streak: 1,
  twinkle: 1,
  auto: true,
  // Ringed (rev 3): the ring's outer size as a multiple of the dot's, and its shade, -1 darker to 1 lighter.
  ringSize: 1.9,
  shade: -0.5,
  // Rev 4: opacity (0 = auto, from depth and crowding as before; else this % for every spark),
  // how soft a spark's edge is (share of its radius that fades), and solid (sparks cover each
  // other instead of their light adding up).
  opacity: 0,
  edge: 0.4,
  solid: false,
  // How much of each colour (rev 2): weights 0 to 100, shares of the flock.
  c0: 100,
  c1: 0,
  c2: 0,
  c3: 0,
  c4: 0,
};
let P = { ...DEF };
try {
  const saved = JSON.parse(localStorage.getItem('ui009') ?? 'null') as Partial<typeof DEF> | null;
  if (saved) P = { ...DEF, ...saved };
  if (!LOOK_IDS.includes(P.look)) P.look = 'sharp';
} catch {
  /* no storage */
}
const save = () => {
  try {
    localStorage.setItem('ui009', JSON.stringify(P));
  } catch {
    /* no storage */
  }
};

/* ============ the looks ============ */
/**
 * A new look: a core (a dot or a flat disc) sized as a share of the game's spark size, an
 * optional soft halo under it, how much it stretches along its path, twinkle and glints.
 */
interface Look {
  readonly name: string;
  readonly note: string;
  /** Core radius as a share of the game's spark half-size, and never under this many screen px. */
  readonly core: number;
  readonly minCore: number;
  readonly disc: boolean;
  readonly coreAlpha: number;
  /** Nearer sparks this much bigger (and farther smaller), as out-of-focus lights. */
  readonly nearBig: number;
  /** Nearer sparks this much fainter (big near discs are see-through). */
  readonly nearFade: number;
  /** Halo half-size as a share of the spark half-size, and its brightness. */
  readonly halo: number;
  readonly haloAlpha: number;
  /** Share of the game's stretch along the path. */
  readonly streak: number;
  readonly twinkle: number;
  readonly glint: boolean;
  readonly blend: 'add' | 'normal';
  /** A ring round the dot in a darker or lighter shade of its colour (rev 3). */
  readonly ring?: boolean;
}
const LOOKS: Record<Exclude<LookId, 'now'>, Look> = {
  sharp: {
    name: 'Sharp',
    note: 'The same sparks in focus: a small solid core with a short, faint glow, so each one reads on its own. Less stretch along the path. Denser patches still glow brighter and whiter.',
    core: 0.3,
    minCore: 0.9,
    disc: false,
    coreAlpha: 1.6,
    nearBig: 0.3,
    nearFade: 0,
    halo: 0.9,
    haloAlpha: 0.32,
    streak: 0.5,
    twinkle: 0,
    glint: false,
    blend: 'add',
  },
  aura: {
    name: 'Aura',
    note: 'Sharp points over one soft cloud of light: the glow is taken off each spark and spread wide and faint, so together they make a warm haze round the flock while each spark stays crisp.',
    core: 0.26,
    minCore: 0.85,
    disc: false,
    coreAlpha: 1.7,
    nearBig: 0.3,
    nearFade: 0,
    halo: 3.4,
    haloAlpha: 0.085,
    streak: 0.35,
    twinkle: 0,
    glint: false,
    blend: 'add',
  },
  ringed: {
    name: 'Ringed',
    note: 'A small dot in the spark’s colour inside a slightly larger circle in a darker or lighter shade of the same colour, like a bead or a tiny planet with an atmosphere. Ring size and shade are in More.',
    core: 0.22,
    minCore: 0.8,
    disc: false,
    coreAlpha: 1.7,
    nearBig: 0.3,
    nearFade: 0,
    halo: 0,
    haloAlpha: 0,
    streak: 0.3,
    twinkle: 0,
    glint: false,
    blend: 'add',
    ring: true,
  },
};
const NOW_NOTE =
  'The game today: each spark is a soft round glow (most of it halo, a tiny bright centre), stretched along its path when it moves fast, added together, so a crowd melts into haze. Past the safe speed each spark also gets a soft amber glow. The sliders do not change Now.';

/* ============ colours (rev 2) ============ */
/** Five colours a spark can be; the sliders set each one's share of the flock. */
const COLOURS = [
  { key: 'c0', name: 'Gold', rgb: [255, 216, 154] },
  { key: 'c1', name: 'Rose', rgb: [255, 140, 175] },
  { key: 'c2', name: 'Violet', rgb: [190, 150, 255] },
  { key: 'c3', name: 'Mint', rgb: [140, 240, 200] },
  { key: 'c4', name: 'Sky', rgb: [140, 200, 255] },
] as const;
type ColourKey = (typeof COLOURS)[number]['key'];
/** Each spark's colour (index into COLOURS), from its own fixed draw, so moving a slider recolours only some. */
let colourOf = new Uint8Array(0);
let colourDraw = new Float32Array(0);
function assignColours(): void {
  const w = COLOURS.map((c) => Math.max(0, P[c.key]));
  const total = w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < colourOf.length; i++) {
    if (total <= 0) {
      colourOf[i] = 0;
      continue;
    }
    let u = (colourDraw[i] ?? 0) * total;
    let k = 0;
    while (k < w.length - 1 && u >= (w[k] ?? 0)) u -= w[k++] ?? 0;
    colourOf[i] = k;
  }
}

/* ============ the game's numbers (play-scene.ts) ============ */
const SPARK_HALF = 6.5;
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
const WAVE_MIN = 0.04;
const DENSITY_EASE = 6;
const FOLLOWER_RUSH_SCALE = 1.3;
const FOLLOWER_RUSH_ALPHA = 0.8;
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

const rgbHex = (c: readonly number[]) => ((c[0] ?? 0) << 16) | ((c[1] ?? 0) << 8) | (c[2] ?? 0);
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
/** Mixes two colours (0 to 1), as a hex tint. */
function mix(a: readonly number[], b: readonly number[], t: number): number {
  const r = (a[0] ?? 0) + ((b[0] ?? 0) - (a[0] ?? 0)) * t;
  const g = (a[1] ?? 0) + ((b[1] ?? 0) - (a[1] ?? 0)) * t;
  const bl = (a[2] ?? 0) + ((b[2] ?? 0) - (a[2] ?? 0)) * t;
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(bl);
}

/* ============ textures for the new looks ============ */
function canvasTexture(size: number, paint: (g: CanvasRenderingContext2D, c: number) => void): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  if (g) paint(g, size / 2);
  return Texture.from(canvas);
}
/** A solid white dot whose outer `edge` (share of its radius) fades, drawn at any size. */
const dotTex = (edge: number): Texture =>
  canvasTexture(128, (g, c) => {
    const e = Math.max(0.03, Math.min(0.9, edge));
    const gr = g.createRadialGradient(c, c, 0, c, c, c);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(1 - e, 'rgba(255,255,255,1)');
    gr.addColorStop(1 - e * 0.45, 'rgba(255,255,255,0.45)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, c * 2, c * 2);
  });
/** A flat disc, a little brighter at its crisp rim (a lantern, or a light out of focus). */
const discTex = (): Texture =>
  canvasTexture(64, (g, c) => {
    const gr = g.createRadialGradient(c, c, 0, c, c, c);
    gr.addColorStop(0, 'rgba(255,255,255,0.82)');
    gr.addColorStop(0.7, 'rgba(255,255,255,0.9)');
    gr.addColorStop(0.9, 'rgba(255,255,255,1)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, c * 2, c * 2);
  });
/** A smooth soft glow (no bright centre), for halos and the aura. */
const softTex = (): Texture =>
  canvasTexture(64, (g, c) => {
    const gr = g.createRadialGradient(c, c, 0, c, c, c);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.25, 'rgba(255,255,255,0.55)');
    gr.addColorStop(0.55, 'rgba(255,255,255,0.16)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, c * 2, c * 2);
  });
/**
 * A ring: clear inside `hole` (share of its radius, where the dot sits), then solid to a soft
 * outer edge. Rebuilt when the ring size changes, so it always meets the dot.
 */
const ringTex = (hole: number, edge: number): Texture =>
  canvasTexture(128, (g, c) => {
    const h = Math.max(0.05, Math.min(0.9, hole * 0.92));
    const outer = Math.max(h + 0.08, 1 - 0.35 * Math.max(0.03, edge));
    const gr = g.createRadialGradient(c, c, 0, c, c, c);
    gr.addColorStop(0, 'rgba(255,255,255,0)');
    gr.addColorStop(h, 'rgba(255,255,255,0)');
    gr.addColorStop(Math.min(0.97, h + 0.06), 'rgba(255,255,255,1)');
    gr.addColorStop(Math.min(0.99, outer), 'rgba(255,255,255,1)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, c * 2, c * 2);
  });
let ringFor = '';
function ringTexture(): Texture {
  const key = `${P.ringSize}/${P.edge}`;
  if (ringFor !== key || !T['ring']) {
    T['ring']?.destroy(true);
    T['ring'] = ringTex(1 / P.ringSize, P.edge);
    ringFor = key;
  }
  return T['ring']!;
}
let dotFor = -1;
function dotTexture2(): Texture {
  if (dotFor !== P.edge || !T['dot']) {
    T['dot']?.destroy(true);
    T['dot'] = dotTex(P.edge);
    dotFor = P.edge;
  }
  return T['dot']!;
}
/** The ring's colour: the dot's, darker (shade < 0) or lighter (shade > 0). */
function shadeOf(rgb: readonly number[], shade: number): number {
  if (shade >= 0) return mix(rgb, [255, 255, 255], 0.75 * shade);
  return mix(rgb, [0, 0, 0], 0.75 * -shade);
}

/** A four-point glint: two thin rays crossing. */
const glintTex = (): Texture =>
  canvasTexture(64, (g, c) => {
    for (const [w, h] of [
      [c, 1.6],
      [1.6, c],
    ] as const) {
      const gr = g.createRadialGradient(c, c, 0, c, c, c);
      gr.addColorStop(0, 'rgba(255,255,255,1)');
      gr.addColorStop(0.35, 'rgba(255,255,255,0.35)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.fillRect(c - w, c - h, w * 2, h * 2);
    }
  });

/* ============ the sim ============ */
let tuning: Tuning;
let sim: Sim;
const L = createLeaderSummary();
const rocks: RockList = createRockList();
let prevX = new Float32Array(0);
let prevY = new Float32Array(0);
let crowd = new Float32Array(0);
let phase = new Float32Array(0);
let rate = new Float32Array(0);

function build(): void {
  tuning = createTuning();
  sim = createSim({ tuning, sparks: P.sparks, seed: SEED });
  const n = sim.queries.getSparkCount();
  prevX = new Float32Array(n);
  prevY = new Float32Array(n);
  crowd = new Float32Array(n);
  phase = new Float32Array(n);
  rate = new Float32Array(n);
  colourOf = new Uint8Array(n);
  colourDraw = new Float32Array(n);
  let s = 12345;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) {
    phase[i] = rnd() * Math.PI * 2;
    rate[i] = 2 + rnd() * 6;
    colourDraw[i] = rnd();
  }
  assignColours();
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
interface Leg {
  readonly name: string;
  readonly seconds: number;
  readonly speed: number;
  /** Turn rate, rad/s, as a function of time into the leg. */
  readonly turn: (t: number) => number;
}
const LEGS: Leg[] = [
  { name: 'Resting', seconds: 4, speed: 0, turn: () => 0 },
  { name: 'Cruising', seconds: 6, speed: 160, turn: () => 0.12 },
  { name: 'Fast', seconds: 3.5, speed: 380, turn: () => 0 },
  { name: 'Wide U-turn', seconds: 4.5, speed: 210, turn: () => 0.7 },
  { name: 'Slow S-curves', seconds: 7, speed: 90, turn: (t) => 0.7 * Math.sin(t * 0.9) },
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

/** The leader's wanted velocity this step. */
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
  // Aim well ahead, round any planet in the way.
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
const haloLayer = new Container({ blendMode: 'add' });
const coreLayer = new Container({ blendMode: 'add' });
const topLayer = new Container({ blendMode: 'add' });
const leaderLayer = new Container({ blendMode: 'add' });
stage.addChild(starLayer, planetLayer, outlines, haloLayer, coreLayer, topLayer, leaderLayer);

let T: Record<string, Texture>;
let halos: Sprite[] = [];
let cores: Sprite[] = [];
let tops: Sprite[] = [];
let rushes: Sprite[] = [];
let leaderGlow: Sprite;
let leaderCore: Sprite;
const planetSprites: Sprite[] = [];
let W = 0;
let H = 0;

function makeSprites(n: number): void {
  for (const layer of [haloLayer, coreLayer, topLayer]) for (const c of layer.removeChildren()) c.destroy();
  const sp = (layer: Container) => {
    const s = new Sprite({ texture: Texture.WHITE, anchor: 0.5 });
    s.visible = false;
    layer.addChild(s);
    return s;
  };
  halos = [];
  cores = [];
  tops = [];
  rushes = [];
  for (let i = 0; i < n; i++) {
    halos.push(sp(haloLayer));
    cores.push(sp(coreLayer));
    tops.push(sp(topLayer));
    rushes.push(sp(topLayer));
  }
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
let showNow = false;

function draw(alpha: number, seconds: number, clock: number): void {
  const zoom = P.zoom;
  const a = sim.queries.getSparkArrays();
  const n = Math.min(sim.queries.getSparkCount(), cores.length);
  const li = L.index;
  const lerpX = (i: number) => (prevX[i] ?? 0) + ((a.posX[i] ?? 0) - (prevX[i] ?? 0)) * alpha;
  const lerpY = (i: number) => (prevY[i] ?? 0) + ((a.posY[i] ?? 0) - (prevY[i] ?? 0)) * alpha;
  camX = lerpX(li);
  camY = lerpY(li);
  const sx = (x: number) => (x - camX) * zoom + W / 2;
  const sy = (y: number) => (y - camY) * zoom + H / 2;

  // Stars, at half the camera's speed.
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
    outlines.circle(x, y, r).stroke({ width: 1.2, color: rgbHex(colours[look] ?? PLANET_HUES[0]), alpha: OUTLINE_ALPHA });
  }
  for (let k = used; k < planetSprites.length; k++) planetSprites[k]!.visible = false;

  // The flock's mean density and velocity, as the game works them out.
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
  const half = Math.max(SPARK_HALF * zoom, SPARK_HALF_FLOOR);
  const densityEase = Math.min(1, seconds * DENSITY_EASE);
  const safe = tuning.send.safeSpeed;
  const top = tuning.lead.topSpeed;

  const id: LookId = showNow ? 'now' : P.look;
  const look = id === 'now' ? undefined : LOOKS[id];
  coreLayer.blendMode = look && P.solid ? 'normal' : (look?.blend ?? 'add');
  haloLayer.blendMode = look?.ring && P.solid ? 'normal' : 'add';
  const coreTex = look ? (look.disc ? T['disc']! : dotTexture2()) : T['nowGold']!;

  for (let i = 0; i < n; i++) {
    const core = cores[i]!;
    const halo = halos[i]!;
    const over = tops[i]!;
    const rush = rushes[i]!;
    halo.visible = over.visible = rush.visible = false;
    core.visible = i !== li;
    if (!core.visible) continue;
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
    const light =
      (ORBIT_FAR_LIGHT + ORBIT_NEAR_LIGHT * near) * dim * (ORBIT_DENSE_BASE + ORBIT_DENSE_PER * Math.min(ORBIT_DENSE_CAP, ratio));
    const white = Math.min(
      1,
      ORBIT_WHITE_NEAR * near * near + ORBIT_WHITE_DENSE * Math.min(ORBIT_WHITE_CAP, Math.max(0, ratio - 1)),
    );
    const heading = a.heading[i] ?? 0;
    const rushOver = clamp01((speed - safe) / Math.max(1, top - safe));

    if (!look) {
      // Now: exactly as play-scene.ts.
      core.texture = coreTex;
      core.tint = 0xffffff;
      core.position.set(x, y);
      core.rotation = heading;
      core.width = size * 2 * streak;
      core.height = size * 2;
      core.alpha = Math.min(1, light);
      if (white > WAVE_MIN) {
        over.visible = true;
        over.texture = T['nowWhite']!;
        over.tint = 0xffffff;
        over.position.set(x, y);
        over.rotation = heading;
        over.width = core.width;
        over.height = core.height;
        over.alpha = Math.min(1, white * light);
      }
      if (rushOver > 0) {
        rush.visible = true;
        rush.texture = T['rush']!;
        rush.rotation = 0;
        rush.position.set(x, y);
        rush.width = rush.height = half * 2 * FOLLOWER_RUSH_SCALE;
        rush.alpha = rushOver * FOLLOWER_RUSH_ALPHA;
      }
      continue;
    }

    const tw = 1 - look.twinkle * P.twinkle * (0.5 + 0.5 * Math.sin(clock * (rate[i] ?? 3) + (phase[i] ?? 0)));
    const depthSize = 1 + look.nearBig * (near - 0.5) * 2;
    const r = Math.max(look.minCore, size * look.core * P.size * depthSize);
    const st = 1 + (streak - 1) * look.streak * P.streak;
    // Its colour to warm white with density and nearness; warmer past the safe speed (FLK-84).
    const base = mix(COLOURS[colourOf[i] ?? 0]?.rgb ?? SPARK_GOLD, ORBIT_WHITE, white);
    const baseRgb = [(base >> 16) & 255, (base >> 8) & 255, base & 255];
    const tint = rushOver > 0 ? mix(baseRgb, RUSH_AMBER, rushOver * 0.6) : base;
    const fade = 1 - look.nearFade * Math.max(0, near - 0.5) * 2;
    core.texture = coreTex;
    core.tint = tint;
    core.position.set(x, y);
    core.rotation = heading;
    core.width = r * 2 * st;
    core.height = r * 2;
    core.alpha =
      P.opacity > 0
        ? Math.min(1, (P.opacity / 100) * tw * fade)
        : Math.min(1, light * look.coreAlpha * P.bright * tw * fade * (1 + 0.4 * white));
    if (look.ring) {
      halo.visible = true;
      halo.texture = ringTexture();
      halo.tint = shadeOf([(tint >> 16) & 255, (tint >> 8) & 255, tint & 255], P.shade);
      halo.position.set(x, y);
      halo.rotation = heading;
      halo.width = r * P.ringSize * 2 * st;
      halo.height = r * P.ringSize * 2;
      halo.alpha = core.alpha;
    } else if (look.halo > 0 && look.haloAlpha * P.glow > 0.001) {
      halo.visible = true;
      halo.texture = T['soft']!;
      halo.tint = tint;
      halo.position.set(x, y);
      halo.rotation = heading;
      const hr = size * look.halo * P.size;
      halo.width = hr * 2 * Math.sqrt(st);
      halo.height = hr * 2;
      halo.alpha = Math.min(1, light * look.haloAlpha * P.glow * tw);
    }
    if (look.glint && near > 0.72) {
      const g = ((near - 0.72) / 0.28) * tw;
      if (g > 0.05) {
        over.visible = true;
        over.texture = T['glint']!;
        over.tint = tint;
        over.position.set(x, y);
        over.rotation = 0.35;
        over.width = over.height = r * 9;
        over.alpha = Math.min(1, g * light * 0.9 * P.bright * P.glow);
      }
    }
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

/* ============ loop and UI ============ */
let last = 0;
let acc = 0;
let clock = 0;
let chipT = 0;
let frames = 0;
let reduce = false;
function frame(now: number): void {
  const rdt = Math.min(0.1, (now - last) / 1000);
  last = now;
  const dt = 1 / tuning.sim.hz;
  acc += reduce ? rdt * 0.3 : rdt;
  clock += rdt;
  let steps = 0;
  while (acc >= dt && steps < 6) {
    stepOnce(dt);
    acc -= dt;
    steps++;
  }
  if (steps === 6) acc = 0;
  draw(acc / dt, rdt, clock);
  frames++;
  chipT -= rdt;
  if (chipT <= 0) {
    $('leg').textContent = `${pilot.text} · ${Math.round(Math.hypot(pilot.vx, pilot.vy))} px/s`;
    $('fps').textContent = String(Math.round(frames / (0.5 - chipT)));
    frames = 0;
    chipT = 0.5;
  }
  requestAnimationFrame(frame);
}

const SLIDERS = ['size', 'glow', 'bright', 'streak', 'twinkle', 'ringSize', 'shade', 'opacity', 'edge', 'sparks', 'zoom'] as const;
function fmt(k: (typeof SLIDERS)[number], v: number): string {
  if (k === 'sparks') return String(v);
  if (k === 'opacity') return v <= 0 ? 'auto' : `${v}%`;
  if (k === 'edge') return v <= 0.06 ? 'crisp' : `${Math.round(v * 100)}%`;
  if (k === 'shade') return v < -0.02 ? `dark ${Math.round(-v * 100)}%` : v > 0.02 ? `light ${Math.round(v * 100)}%` : 'same';
  return `${v.toFixed(2)}×`;
}
function syncUI(): void {
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-look]'))
    b.setAttribute('aria-pressed', String(b.dataset['look'] === P.look));
  for (const k of SLIDERS) {
    ($('s-' + k) as HTMLInputElement).value = String(P[k]);
    $('o-' + k).textContent = fmt(k, P[k]);
  }
  $('auto').setAttribute('aria-pressed', String(P.auto));
  $('solid').setAttribute('aria-pressed', String(P.solid));
  $('auto').textContent = P.auto ? 'Autopilot' : 'You steer';
  const look = P.look === 'now' ? undefined : LOOKS[P.look];
  $('note').textContent = look ? look.note : NOW_NOTE;
  $('sub').textContent = `Mockup UI-009 · ${showNow ? 'Now (held)' : look ? look.name : 'Now'}`;
  $('peek').hidden = P.look === 'now';
  syncColours();
}
function syncColours(): void {
  const total = COLOURS.reduce((a, c) => a + Math.max(0, P[c.key]), 0);
  for (const c of COLOURS) {
    ($('s-' + c.key) as HTMLInputElement).value = String(P[c.key]);
    $('o-' + c.key).textContent = total > 0 ? `${Math.round((100 * P[c.key]) / total)}%` : '0%';
  }
}
function setColours(w: readonly number[]): void {
  COLOURS.forEach((c, k) => (P[c.key as ColourKey] = w[k] ?? 0));
  assignColours();
  save();
  syncColours();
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
    nowGold: glowTexture(SPARK_GOLD),
    nowWhite: glowTexture(ORBIT_WHITE),
    rush: glowTexture(RUSH_AMBER),
    star: dotTexture(),
    halo: haloTexture([150, 140, 220]),
    startGlow: glowTexture(LEADER_GOLD),
    disc: discTex(),
    soft: softTex(),
    glint: glintTex(),
    ...planetTex,
  };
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

  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-look]')) {
    b.addEventListener('click', () => {
      P.look = b.dataset['look'] as LookId;
      save();
      syncUI();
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
  for (const c of COLOURS) {
    const el = $('s-' + c.key) as HTMLInputElement;
    el.addEventListener('input', () => {
      P[c.key] = Number(el.value);
      assignColours();
      save();
      syncColours();
    });
  }
  $('allGold').addEventListener('click', () => setColours([100, 0, 0, 0, 0]));
  $('evenMix').addEventListener('click', () => setColours([100, 100, 100, 100, 100]));
  const peek = $('peek');
  const peekOn = (on: boolean) => {
    showNow = on;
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
  $('solid').addEventListener('click', () => {
    P.solid = !P.solid;
    save();
    syncUI();
  });
  $('reduce').addEventListener('click', () => {
    reduce = !reduce;
    $('reduce').setAttribute('aria-pressed', String(reduce));
  });
  $('reset').addEventListener('click', () => {
    P = { ...DEF, look: P.look, auto: P.auto };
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
  say('Switch looks below · hold “Now” to see the game today');
  requestAnimationFrame((t) => {
    last = t;
    frame(t);
  });
}
void main();
