/**
 * Mockup UI-013: healing (PH2.4, LGT-10). One lit zone and one hearth heal the flock: inside the
 * lit zone every spark heals slowly (WLD-11), within reach of the hearth fast (orbiting a friendly
 * settlement, SOC-55, DEC-0020); where both reach, the rates add up to a cap a second (LGT-10).
 * Light already shows as size and brightness (LGT-09, Shrink), so a healing spark grows back on
 * its own. Three switches:
 * - Zone: how the lit zone shows. Wash (a soft warm pool of light), Edge (a thin warm line round
 *   it), Dust (faint warm motes drifting in it), None.
 * - Hearth: how the hearth shows. Glow (lit from within), Corona (a crisp ring at its reach),
 *   Flame (a small flickering light on its surface).
 * - Healing: what a healing spark does besides growing back. Grow (nothing more), Glimmer (it
 *   twinkles a little brighter while it heals), Wisps (rev 2: Glimmer, and at the hearth thin
 *   wisps of light drift from it to the sparks it heals; rev 1 had Motes, dots, there).
 * Runs the game's real simulation (src/sim, the Orbits flock, planets, impacts) and draws it as
 * play-scene.ts does (Sharp, UI-009 rev 4; Shrink, UI-011). Healing is the mockup's own, written
 * into the sim's light; the hearth is the field planet nearest 1,500 px from the start. The
 * autopilot laps the zone, goes out into the dark and is hurt (staged), orbits the hearth, goes
 * out and is hurt again, and comes back. Built into one page by build.mjs.
 */
import { autoDetectRenderer, Container, Graphics, Sprite, Texture, type Renderer } from 'pixi.js';
import { createTuning, type Tuning } from '../../src/config/tuning';
import { createLeaderSummary, createSim, type Sim } from '../../src/sim';
import { createRockList, routeAround, START_PLANET_LOOK, type RockList } from '../../src/sim/rocks';
import { GONE } from '../../src/sim/state';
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

type ZoneId = 'wash' | 'edge' | 'dust' | 'none';
type HearthId = 'glow' | 'corona' | 'flame';
type CueId = 'grow' | 'glimmer' | 'wisps';
const ZONE_IDS: ZoneId[] = ['wash', 'edge', 'dust', 'none'];
const HEARTH_IDS: HearthId[] = ['glow', 'corona', 'flame'];
const CUE_IDS: CueId[] = ['grow', 'glimmer', 'wisps'];
const $ = (id: string) => document.getElementById(id) as HTMLElement;
const SEED = 20261222;
const KEY = 'ui013';

const DEF = {
  zone: 'wash' as ZoneId,
  hearth: 'glow' as HearthId,
  cue: 'wisps' as CueId,
  /** Wisps: how many (× the default), and how long each one's tail is, a share of its path. */
  wisps: 1,
  wispLen: 0.5,
  /** Wisps: how bright at most (rev 3: faint, like smoke), and how wide their haze is. */
  wispAlpha: 0.11,
  wispWide: 2,
  /** Light a second, per spark: in the lit zone, near the hearth, and the most from both (LGT-10). */
  zoneRate: 2,
  hearthRate: 10,
  cap: 15,
  /** The lit zone's radius, px, round the warm start planet. */
  zoneR: 700,
  /** How far past the hearth's surface it heals, px. */
  reach: 160,
  /** How strongly the zone and the hearth show, 0 to 1.5. */
  look: 1,
  zoom: 0.5,
  sparks: 1000,
  auto: true,
};
let P = { ...DEF };
try {
  const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<typeof DEF> | null;
  if (saved) P = { ...DEF, ...saved };
  if (!ZONE_IDS.includes(P.zone)) P.zone = DEF.zone;
  if (!HEARTH_IDS.includes(P.hearth)) P.hearth = DEF.hearth;
  if (!CUE_IDS.includes(P.cue)) P.cue = DEF.cue;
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

const ZONES: Record<ZoneId, { name: string; note: string }> = {
  wash: {
    name: 'Wash',
    note: 'Zone: Wash. A soft, warm pool of light over the whole zone, fading out at its edge, as if light falls there. In PH3 the dark outside lit places gets deeper (VIS-03), so this is the look that grows into it.',
  },
  edge: {
    name: 'Edge',
    note: 'Zone: Edge. A thin, crisp warm line round the zone and nothing inside it, so you see exactly where healing starts and stops.',
  },
  dust: {
    name: 'Dust',
    note: 'Zone: Dust. Faint warm motes drift slowly inside the zone, thinning out at its edge; no line, no wash. Still with reduced motion.',
  },
  none: {
    name: 'None',
    note: 'Zone: None. Nothing marks the zone; you know you are in it only because your sparks grow back.',
  },
};
const HEARTHS: Record<HearthId, { name: string; note: string }> = {
  glow: {
    name: 'Glow',
    note: 'Hearth: Glow. The planet is lit warm from within and breathes slowly, with a faint warm light round it. Its reach is not drawn.',
  },
  corona: {
    name: 'Corona',
    note: 'Hearth: Corona. The planet as it is, with a warm ring close round it and a thin, crisp ring where its healing reaches: fly inside the outer ring to heal.',
  },
  flame: {
    name: 'Flame',
    note: 'Hearth: Flame. A small flame of light flickers on the planet’s surface, like a fire someone keeps there, with a little warm glow round it.',
  },
};
const CUES: Record<CueId, { name: string; note: string }> = {
  grow: {
    name: 'Grow',
    note: 'Healing: Grow. A healing spark only grows back to its full size and brightness (Shrink, UI-011).',
  },
  glimmer: {
    name: 'Glimmer',
    note: 'Healing: Glimmer. While it heals, a spark twinkles a little brighter and whiter, each at its own pace, and stops once it is full. A steady brightening with reduced motion.',
  },
  wisps: {
    name: 'Wisps',
    note: 'Healing: Wisps (rev 3). Glimmer, and at the hearth faint wisps of light drift like smoke from the planet to the sparks it is healing: barely there, but you notice them if you look. In the zone, Glimmer only. Glimmer alone with reduced motion.',
  },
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
const LEADER_GLOW_FLOOR = 0.15;
const CORE_HALF = 8;
const CORE_ALPHA = 0.95;
const LEADER_MIN_SCALE = 0.8;
const STAR_PARALLAX = 0.5;
const HALO_ALPHA = 0.08;
const START_GLOW_RADII = 1.4;
const START_GLOW_ALPHA = 0.3;
const OUTLINE_ALPHA = 0.35;

/* ============ healing ============ */
/** The hearth's warm light (between the start planet's and your spark's gold). */
const HEARTH = [255, 196, 120] as const;
/** The lit zone's warm light. */
const ZONE_WARM = [255, 214, 160] as const;
/** Glimmer: how much whiter and brighter a healing spark gets at its peak, and how fast it twinkles. */
const GLIMMER_WHITE = 0.45;
const GLIMMER_GLOW = 0.8;
const GLIMMER_PACE = 2.4;
/** Wisps: how long one lives, s; the most alive at once and set off a second; per healing spark; segments drawn. */
const WISP_SECONDS = 2.8;
const WISP_MAX = 45;
const WISP_RATE_CAP = 40;
const WISP_PER_SPARK = 0.05;
const WISP_SEGMENTS = 10;
/** Dust in the zone: motes per 10,000 px² of zone, and the most. */
const DUST_DENSITY = 2.6;
const DUST_MAX = 1400;
/** The staged hit: share of the flock hurt, and how much each loses. Never below `HURT_FLOOR`. */
const HURT_SHARE = 0.7;
const HURT_MIN = 25;
const HURT_MORE = 55;
const HURT_FLOOR = 6;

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
const found: RockList = createRockList();
let prevX = new Float32Array(0);
let prevY = new Float32Array(0);
let crowd = new Float32Array(0);
/** Each spark's light as drawn, 0 to 1, eased towards the sim's (`light.showEase`). */
let shown = new Float32Array(0);
/** How each spark heals this step: 0 not, 1 in the zone, 2 at the hearth (or both). */
let healing = new Uint8Array(0);
/** How much of the Glimmer each spark shows, eased in and out. */
let glim = new Float32Array(0);
let phase = new Float32Array(0);
let rnd = () => 0;
/** The lit zone's middle (the warm start planet) and the hearth planet. */
const zone = { x: 0, y: 0 };
const hearth = { x: 0, y: 0, r: 60, id: 0 };
/** What the flock is healing at, for the chip: light a second where your spark is. */
let hereRate = 0;
let meanLight = 100;

function build(): void {
  tuning = createTuning();
  sim = createSim({ tuning, sparks: P.sparks, seed: SEED });
  const n = sim.queries.getSparkCount();
  prevX = new Float32Array(n);
  prevY = new Float32Array(n);
  crowd = new Float32Array(n);
  shown = new Float32Array(n).fill(1);
  healing = new Uint8Array(n);
  glim = new Float32Array(n);
  phase = new Float32Array(n);
  let s = 4242;
  rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) phase[i] = rnd() * 10;
  zone.x = tuning.field.startPlanetX;
  zone.y = tuning.field.startPlanetY;
  pickHearth();
  makeDust();
  motes.length = 0;
  capture();
  pilot.reset();
  makeSprites(n);
}
function capture(): void {
  const a = sim.queries.getSparkArrays();
  prevX.set(a.posX.subarray(0, prevX.length));
  prevY.set(a.posY.subarray(0, prevY.length));
}

/** The hearth: the field planet of middling size nearest 1,500 px from the zone's middle. */
function pickHearth(): void {
  sim.queries.getRocks(zone.x - 2200, zone.y - 2200, zone.x + 2200, zone.y + 2200, 0, found);
  let best = Infinity;
  for (let k = 0; k < found.count; k++) {
    if (found.look[k] === START_PLANET_LOOK) continue;
    const r = found.r[k] ?? 0;
    const d = Math.hypot((found.x[k] ?? 0) - zone.x, (found.y[k] ?? 0) - zone.y);
    const score = Math.abs(d - 1500) + Math.abs(r - 62) * 6;
    if (score < best) {
      best = score;
      hearth.x = found.x[k] ?? 0;
      hearth.y = found.y[k] ?? 0;
      hearth.r = r;
      hearth.id = found.id[k] ?? 0;
    }
  }
}

/** Heals every spark by where it is (LGT-10), written into the sim's light. */
function heal(dt: number): void {
  const a = sim.queries.getSparkArrays();
  const light = a.light as Float32Array;
  const n = Math.min(sim.queries.getSparkCount(), healing.length);
  const zr2 = P.zoneR * P.zoneR;
  const hr = hearth.r + P.reach;
  const hr2 = hr * hr;
  let sum = 0;
  let count = 0;
  for (let i = 0; i < n; i++) {
    if (a.group[i] === GONE) {
      healing[i] = 0;
      continue;
    }
    const x = a.posX[i] ?? 0;
    const y = a.posY[i] ?? 0;
    const inZone = (x - zone.x) ** 2 + (y - zone.y) ** 2 < zr2;
    const atHearth = (x - hearth.x) ** 2 + (y - hearth.y) ** 2 < hr2;
    const rate = Math.min(P.cap, (inZone ? P.zoneRate : 0) + (atHearth ? P.hearthRate : 0));
    if (i === L.index) hereRate = rate;
    const l = light[i] ?? 100;
    sum += l;
    count++;
    if (rate <= 0 || l >= 100) {
      healing[i] = 0;
      continue;
    }
    healing[i] = atHearth ? 2 : 1;
    light[i] = Math.min(100, l + rate * dt);
  }
  meanLight = count > 0 ? sum / count : 100;
}

/** Staged: a hard landing hurts most of the flock (here staged; in play, hits past `impact.hard`). */
function hurt(): void {
  const a = sim.queries.getSparkArrays();
  const light = a.light as Float32Array;
  const n = sim.queries.getSparkCount();
  for (let i = 0; i < n; i++) {
    if (a.group[i] === GONE || rnd() > HURT_SHARE) continue;
    const floor = i === L.index ? tuning.light.youMin : HURT_FLOOR;
    light[i] = Math.max(floor, (light[i] ?? 100) - HURT_MIN - rnd() * HURT_MORE);
  }
  say('Staged: a hard landing hurts most of the flock');
}

/* ============ the autopilot ============ */
type Leg = 'zone' | 'dark1' | 'hearth' | 'dark2';
const LEG_TEXT: Record<Leg, string> = {
  zone: 'Lapping the lit zone',
  dark1: 'Out into the dark',
  hearth: 'Orbiting the hearth',
  dark2: 'Out into the dark',
};
const ZONE_SECONDS = 18;
const HEARTH_SECONDS = 14;
const TRAVEL = 150;
const LAP = 95;
const pilot = {
  vx: 0,
  vy: 0,
  tx: 0,
  ty: 0,
  leg: 'zone' as Leg,
  /** Seconds spent in this leg (lapping or orbiting only once there). */
  t: 0,
  text: '',
  reset() {
    this.vx = this.vy = 0;
    this.tx = this.ty = 0;
    this.leg = 'dark1';
    this.t = 0;
  },
};
const way = { x: 0, y: 0 };

/** Out in the dark: a point beside the line from the zone to the hearth, clear of both. */
function darkPoint(side: number): { x: number; y: number } {
  const dx = hearth.x - zone.x;
  const dy = hearth.y - zone.y;
  const d = Math.hypot(dx, dy) || 1;
  const ang = Math.atan2(dy, dx) + side * 1.25;
  const out = Math.max(P.zoneR + 450, d * 0.8);
  return { x: zone.x + Math.cos(ang) * out, y: zone.y + Math.sin(ang) * out };
}

function toward(x: number, y: number, speed: number, margin: number, want: { x: number; y: number }): number {
  routeAround(L.x, L.y, x, y, rocks, margin, way);
  const wx = way.x - L.x;
  const wy = way.y - L.y;
  const d = Math.hypot(wx, wy) || 1;
  want.x = (wx / d) * speed;
  want.y = (wy / d) * speed;
  return Math.hypot(x - L.x, y - L.y);
}

/** Lap a circle of radius `R` round (`cx`, `cy`), going the way the leader already turns. */
function lap(cx: number, cy: number, R: number, speed: number, want: { x: number; y: number }): void {
  const ang = Math.atan2(L.y - cy, L.x - cx);
  const ahead = ang + 0.45;
  toward(cx + Math.cos(ahead) * R, cy + Math.sin(ahead) * R, speed, 26, want);
}

function drive(dt: number): { x: number; y: number } {
  const want = { x: 0, y: 0 };
  if (!P.auto) {
    const dist = Math.hypot(pilot.tx - L.x, pilot.ty - L.y);
    if (dist > 6) {
      const s = Math.min(TRAVEL, Math.sqrt(2 * 120 * Math.max(0, dist - 2)));
      toward(pilot.tx, pilot.ty, s, 16, want);
      pilot.text = 'Going where you tapped';
    } else pilot.text = 'At rest';
    return want;
  }
  pilot.text = LEG_TEXT[pilot.leg];
  if (pilot.leg === 'zone') {
    const R = Math.max(220, P.zoneR * 0.55);
    const off = Math.hypot(L.x - zone.x, L.y - zone.y);
    if (off > R + 120) toward(zone.x, zone.y, TRAVEL, 30, want);
    else {
      lap(zone.x, zone.y, R, LAP, want);
      pilot.t += dt;
    }
    if (pilot.t > ZONE_SECONDS) next('dark1');
  } else if (pilot.leg === 'hearth') {
    const R = hearth.r + Math.min(70, P.reach * 0.5);
    const off = Math.hypot(L.x - hearth.x, L.y - hearth.y);
    if (off > R + 90) toward(hearth.x, hearth.y, TRAVEL, 30, want);
    else {
      lap(hearth.x, hearth.y, R, LAP * 0.8, want);
      pilot.t += dt;
    }
    if (pilot.t > HEARTH_SECONDS) next('dark2');
  } else {
    const p = darkPoint(pilot.leg === 'dark1' ? 1 : -1);
    if (toward(p.x, p.y, TRAVEL, 30, want) < 90) {
      hurt();
      next(pilot.leg === 'dark1' ? 'hearth' : 'zone');
    }
  }
  return want;
}
function next(leg: Leg): void {
  pilot.leg = leg;
  pilot.t = 0;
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
  (a.velX as Float32Array)[L.index] = pilot.vx;
  (a.velY as Float32Array)[L.index] = pilot.vy;
  capture();
  sim.step();
  heal(dt);
}

/* ============ motes and dust ============ */
interface Wisp {
  /** The spark it flies to. */
  i: number;
  /** Where it set off, on the hearth's surface. */
  x0: number;
  y0: number;
  /** How far through its life it is, 0 to 1; how much it bows; its ripple and phase; its life, s. */
  t: number;
  bend: number;
  wave: number;
  ph: number;
  life: number;
}
const motes: Wisp[] = [];
let moteDebt = 0;

interface Dust {
  x: number;
  y: number;
  /** Its drift: a slow circle of this radius and pace, and a twinkle phase. */
  r: number;
  pace: number;
  ph: number;
  a: number;
}
let dust: Dust[] = [];
function makeDust(): void {
  let s = 777;
  const rd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const area = Math.PI * P.zoneR * P.zoneR;
  const count = Math.min(DUST_MAX, Math.round((area / 10000) * DUST_DENSITY));
  dust = [];
  for (let k = 0; k < count; k++) {
    // Thinning towards the edge: more near the middle.
    const d = P.zoneR * Math.sqrt(rd()) * (0.55 + 0.45 * rd());
    const ang = rd() * Math.PI * 2;
    dust.push({
      x: zone.x + Math.cos(ang) * d,
      y: zone.y + Math.sin(ang) * d,
      r: 8 + rd() * 30,
      pace: (0.05 + rd() * 0.12) * (rd() < 0.5 ? -1 : 1),
      ph: rd() * 10,
      a: 0.45 + rd() * 0.55,
    });
  }
}

/* ============ drawing ============ */
let renderer: Renderer;
const stage = new Container();
const starLayer = new Container();
const zoneLayer = new Container({ blendMode: 'add' });
const zoneLines = new Graphics();
const planetLayer = new Container();
const outlines = new Graphics();
const hearthLayer = new Container({ blendMode: 'add' });
const hearthLines = new Graphics();
const sparkLayer = new Container({ blendMode: 'add' });
const moteLayer = new Graphics();
const leaderLayer = new Container({ blendMode: 'add' });
stage.addChild(starLayer, zoneLayer, zoneLines, planetLayer, outlines, hearthLayer, hearthLines, sparkLayer, moteLayer, leaderLayer);

let T: Record<string, Texture>;
let glows: Sprite[] = [];
let dots: Sprite[] = [];
let leaderGlow: Sprite;
let leaderCore: Sprite;
let wash: Sprite;
let hearthWarm: Sprite;
let hearthCore: Sprite;
let flameGlow: Sprite;
let flameDot: Sprite;
const planetSprites: Sprite[] = [];
let W = 0;
let H = 0;

/** A pool of light: flat in the middle, fading out over the outer third. */
function poolTexture(): Texture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.85)');
  grad.addColorStop(0.8, 'rgba(255,255,255,0.35)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return Texture.from(c);
}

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
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

function render(alpha: number, seconds: number, clock: number): void {
  const zoom = P.zoom;
  const a = sim.queries.getSparkArrays();
  const n = Math.min(sim.queries.getSparkCount(), dots.length);
  const li = L.index;
  const group = a.group;
  const lerpX = (i: number) => (prevX[i] ?? 0) + ((a.posX[i] ?? 0) - (prevX[i] ?? 0)) * alpha;
  const lerpY = (i: number) => (prevY[i] ?? 0) + ((a.posY[i] ?? 0) - (prevY[i] ?? 0)) * alpha;
  camX = lerpX(li);
  camY = lerpY(li);
  const sx = (x: number) => (x - camX) * zoom + W / 2;
  const sy = (y: number) => (y - camY) * zoom + H / 2;
  const still = reducedMotion.matches;
  const look = P.look;

  const ox = -((camX * STAR_PARALLAX) % STAR_TILE);
  const oy = -((camY * STAR_PARALLAX) % STAR_TILE);
  starLayer.position.set(ox > 0 ? ox - STAR_TILE : ox, oy > 0 ? oy - STAR_TILE : oy);

  // The lit zone.
  const zx = sx(zone.x);
  const zy = sy(zone.y);
  const zr = P.zoneR * zoom;
  wash.visible = P.zone === 'wash';
  wash.position.set(zx, zy);
  wash.width = wash.height = zr * 2.1;
  wash.alpha = 0.11 * look;
  zoneLines.clear();
  if (P.zone === 'edge') {
    zoneLines.circle(zx, zy, zr).stroke({ width: 1.2, color: hex(ZONE_WARM), alpha: Math.min(1, 0.4 * look) });
  } else if (P.zone === 'dust') {
    const margin = 10;
    for (const d of dust) {
      const ang = d.ph + (still ? 0 : clock * d.pace);
      const x = sx(d.x + Math.cos(ang) * d.r);
      const y = sy(d.y + Math.sin(ang) * d.r);
      if (x < -margin || x > W + margin || y < -margin || y > H + margin) continue;
      const tw = still ? 0.8 : 0.6 + 0.4 * Math.sin(clock * 0.9 + d.ph * 3);
      zoneLines.circle(x, y, Math.max(1, 1.5 * Math.min(1.6, zoom * 1.6))).fill({ color: hex(HEARTH), alpha: Math.min(1, d.a * tw * look) });
    }
  }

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
    const lookOf = rocks.look[k] ?? 0;
    const isHearth = rocks.id[k] === hearth.id;
    const ring = pooled(T['halo']!);
    ring.position.set(x, y);
    ring.width = ring.height = r * 2 * HALO_RADII;
    ring.alpha = HALO_ALPHA * Math.min(1, tuning.rock.pull);
    const lit = isHearth && P.hearth === 'glow';
    const body = pooled(lit ? T['hearthPlanet']! : (T['planet' + lookOf] ?? T['planet0']!));
    body.position.set(x, y);
    body.width = body.height = r * 2;
    if (lookOf === START_PLANET_LOOK) {
      const warm = pooled(T['startGlow']!);
      warm.blendMode = 'add';
      warm.position.set(x, y);
      warm.width = warm.height = r * 2 * START_GLOW_RADII;
      warm.alpha = START_GLOW_ALPHA;
    }
    const c = lit ? HEARTH : (colours[lookOf] ?? PLANET_HUES[0]);
    outlines.circle(x, y, r).stroke({ width: lit ? 1.6 : 1.2, color: hex(c), alpha: lit ? Math.min(1, 0.85 * look) : OUTLINE_ALPHA });
  }
  for (let k = used; k < planetSprites.length; k++) planetSprites[k]!.visible = false;

  // The hearth.
  const hx = sx(hearth.x);
  const hy = sy(hearth.y);
  const hr = hearth.r * zoom;
  const breathe = still ? 1 : 1 + 0.12 * Math.sin(clock * 1.3);
  hearthWarm.visible = hearthCore.visible = P.hearth === 'glow';
  hearthWarm.position.set(hx, hy);
  hearthWarm.width = hearthWarm.height = hr * 2 * 3.2;
  hearthWarm.alpha = Math.min(1, 0.5 * look * breathe);
  hearthCore.position.set(hx, hy);
  hearthCore.width = hearthCore.height = hr * 2 * 1.3 * breathe;
  hearthCore.alpha = Math.min(1, 0.95 * look);
  hearthLines.clear();
  if (P.hearth === 'corona') {
    hearthLines.circle(hx, hy, hr * 1.22).stroke({ width: 2, color: hex(HEARTH), alpha: Math.min(1, 0.7 * look) });
    hearthLines.circle(hx, hy, (hearth.r + P.reach) * zoom).stroke({ width: 1.2, color: hex(HEARTH), alpha: Math.min(1, 0.4 * look) });
  }
  const flameOn = P.hearth === 'flame';
  flameGlow.visible = flameDot.visible = flameOn;
  if (flameOn) {
    const flick = still ? 1 : 0.8 + 0.12 * Math.sin(clock * 9.1) + 0.08 * Math.sin(clock * 23.7 + 1);
    const fx = hx;
    const fy = hy - hr * 0.98;
    const f = Math.max(3.5, hr * 0.2);
    flameGlow.position.set(fx, fy);
    flameGlow.width = flameGlow.height = f * 9 * flick;
    flameGlow.alpha = Math.min(1, 0.55 * look * flick);
    flameDot.position.set(fx, fy - f * 0.25);
    flameDot.width = f * 1.5 * flick;
    flameDot.height = f * 2.4 * flick;
    flameDot.alpha = Math.min(1, 0.95 * flick);
  }

  // The flock, as the game draws it.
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
  const lightEase = Math.min(1, seconds * tuning.light.showEase);
  const safe = tuning.send.safeSpeed;
  const top = tuning.lead.topSpeed;
  const { shrinkTo, dimTo } = tuning.light;
  const glimmerOn = P.cue === 'glimmer' || P.cue === 'wisps';

  for (let i = 0; i < n; i++) {
    const target = clamp01((a.light[i] ?? 100) / 100);
    const lit = (shown[i] ?? 1) + (target - (shown[i] ?? 1)) * lightEase;
    shown[i] = lit;
    const healingNow = (healing[i] ?? 0) > 0;
    const g0 = glim[i] ?? 0;
    glim[i] = healingNow && glimmerOn ? Math.min(1, g0 + seconds * 2) : Math.max(0, g0 - seconds * 1.2);
    const dot = dots[i]!;
    const glow = glows[i]!;
    const g = group[i] ?? 0;
    dot.visible = glow.visible = i !== li && g !== GONE;
    if (!dot.visible) continue;
    const sizeBy = shrinkTo + (1 - shrinkTo) * lit;
    const dimBy = dimTo + (1 - dimTo) * lit;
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
    // Glimmer: a twinkle while it heals, each spark at its own pace; steady with reduced motion.
    const gl = glim[i] ?? 0;
    const tw = gl > 0 ? gl * (still ? 0.6 : 0.5 + 0.5 * Math.sin(clock * GLIMMER_PACE * Math.PI + (phase[i] ?? 0) * 6.28)) : 0;
    const white =
      Math.min(1, ORBIT_WHITE_NEAR * near * near + ORBIT_WHITE_DENSE * Math.min(ORBIT_WHITE_CAP, Math.max(0, ratio - 1))) * lit +
      GLIMMER_WHITE * tw;
    const rushing = clamp01((speed - safe) / Math.max(1, top - safe));
    let tint = mix(SPARK_GOLD, ORBIT_WHITE, Math.min(1, white));
    if (rushing > 0) tint = mix(rgbOf(tint), RUSH_AMBER, rushing * SHARP_RUSH_WARM);
    const r = Math.max(SHARP_CORE_MIN, size * SHARP_CORE * (1 + SHARP_NEAR_BIG * (near - 0.5) * 2)) * sizeBy;
    const along = 1 + (streak - 1) * SHARP_STREAK;
    const heading = a.heading[i] ?? 0;
    dot.tint = tint;
    dot.position.set(x, y);
    dot.rotation = heading;
    dot.width = r * 2 * along;
    dot.height = r * 2;
    dot.alpha = Math.min(1, SHARP_OPACITY * dimBy * (1 + 0.35 * tw));
    glow.tint = tint;
    glow.position.set(x, y);
    glow.rotation = heading;
    glow.width = size * SHARP_GLOW * 2 * Math.sqrt(along) * sizeBy;
    glow.height = size * SHARP_GLOW * 2 * sizeBy;
    glow.alpha = Math.min(1, bright * SHARP_GLOW_ALPHA * (lit + GLIMMER_GLOW * tw));
    glow.visible = glow.alpha > 0.003;
  }

  // Wisps from the hearth to the sparks it heals (rev 2): thin curving streaks with fading tails.
  moteLayer.clear();
  if (P.cue === 'wisps' && !still) {
    let atHearth = 0;
    for (let i = 0; i < n; i++) if (healing[i] === 2) atHearth++;
    moteDebt += seconds * Math.min(WISP_RATE_CAP, atHearth * WISP_PER_SPARK) * P.wisps;
    while (moteDebt >= 1 && motes.length < WISP_MAX * P.wisps && atHearth > 0) {
      moteDebt -= 1;
      // A random spark the hearth is healing.
      let pick = Math.floor(rnd() * n);
      for (let tries = 0; tries < n && healing[pick] !== 2; tries++) pick = (pick + 1) % n;
      const ang = Math.atan2((a.posY[pick] ?? 0) - hearth.y, (a.posX[pick] ?? 0) - hearth.x) + (rnd() - 0.5) * 1.4;
      motes.push({
        i: pick,
        x0: hearth.x + Math.cos(ang) * hearth.r * 0.92,
        y0: hearth.y + Math.sin(ang) * hearth.r * 0.92,
        t: 0,
        bend: (rnd() - 0.5) * 1.1,
        wave: 0.05 + rnd() * 0.08,
        ph: rnd() * 6.28,
        life: WISP_SECONDS * (0.8 + rnd() * 0.5),
      });
    }
    if (atHearth === 0) moteDebt = 0;
  } else motes.length = 0;
  const wispTint = mix(HEARTH, ORBIT_WHITE, 0.35);
  const wispWidth = Math.max(1, 1.4 * Math.min(1.6, zoom * 1.4));
  for (let k = motes.length - 1; k >= 0; k--) {
    const m = motes[k]!;
    m.t += seconds / m.life;
    if (m.t >= 1) {
      motes.splice(k, 1);
      continue;
    }
    const tx = lerpX(m.i);
    const ty = lerpY(m.i);
    const dx = tx - m.x0;
    const dy = ty - m.y0;
    // A point along its path: a bow to one side and a slow ripple, so it drifts like smoke.
    const at = (e: number, out: number[]) => {
      const side = m.bend * Math.sin(Math.PI * e) + m.wave * Math.sin(e * 7 + m.ph + clock * 1.2) * Math.sin(Math.PI * e);
      out[0] = sx(m.x0 + dx * e - dy * side);
      out[1] = sy(m.y0 + dy * e + dx * side);
      return out;
    };
    const head = 1 - (1 - m.t) ** 2.2;
    const tail = Math.max(0, head - P.wispLen);
    const fade = Math.min(1, m.t * 6) * (1 - m.t ** 3);
    const p0 = [0, 0];
    const p1 = [0, 0];
    at(tail, p0);
    for (let s2 = 1; s2 <= WISP_SEGMENTS; s2++) {
      const f = s2 / WISP_SEGMENTS;
      at(tail + (head - tail) * f, p1);
      moteLayer
        .moveTo(p0[0]!, p0[1]!)
        .lineTo(p1[0]!, p1[1]!)
        .stroke({ width: wispWidth * P.wispWide * (1.5 + 2 * m.t), color: wispTint, alpha: P.wispAlpha * 0.35 * fade * f, cap: 'round' })
        .moveTo(p0[0]!, p0[1]!)
        .lineTo(p1[0]!, p1[1]!)
        .stroke({ width: wispWidth * (0.5 + 0.5 * f), color: wispTint, alpha: P.wispAlpha * fade * f, cap: 'round' });
      p0[0] = p1[0]!;
      p0[1] = p1[1]!;
    }
  }

  // Your spark, as the game draws it: it shows its light too.
  const youLit = clamp01(shown[li] ?? 1);
  const lx = sx(lerpX(li));
  const ly = sy(lerpY(li));
  const scale = Math.max(zoom, LEADER_MIN_SCALE) * (shrinkTo + (1 - shrinkTo) * youLit);
  const yt = glim[li] ?? 0;
  leaderGlow.position.set(lx, ly);
  leaderGlow.width = leaderGlow.height = LEADER_HALF * 2 * scale;
  leaderGlow.alpha = Math.min(1, LEADER_ALPHA * (LEADER_GLOW_FLOOR + (1 - LEADER_GLOW_FLOOR) * youLit) * (1 + 0.3 * yt));
  leaderCore.position.set(lx, ly);
  leaderCore.width = leaderCore.height = CORE_HALF * 2 * scale;
  leaderCore.alpha = CORE_ALPHA * (dimTo + (1 - dimTo) * youLit);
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
  render(acc / dt, scaled, clock);
  frames++;
  chipT -= rdt;
  if (chipT <= 0) {
    $('leg').textContent = pilot.text;
    $('mean').textContent = `${Math.round(meanLight)}%`;
    $('rate').textContent = meanLight >= 99.95 ? 'all full' : hereRate > 0 ? `healing +${hereRate % 1 ? hereRate.toFixed(1) : hereRate}/s` : 'not healing';
    $('fps').textContent = String(Math.round(frames / (0.5 - chipT)));
    frames = 0;
    chipT = 0.5;
  }
  requestAnimationFrame(frame);
}

const SLIDERS = ['zoneRate', 'hearthRate', 'cap', 'zoneR', 'reach', 'wisps', 'wispLen', 'wispAlpha', 'wispWide', 'look', 'zoom', 'sparks'] as const;
type SliderKey = (typeof SLIDERS)[number];
function fmt(k: SliderKey, v: number): string {
  if (k === 'sparks') return String(v);
  if (k === 'zoneRate' || k === 'hearthRate' || k === 'cap') {
    const full = v > 0 ? ` · ${Math.round(100 / v)} s` : '';
    return `${v % 1 ? v.toFixed(1) : v}/s${full}`;
  }
  if (k === 'zoneR' || k === 'reach') return `${v} px`;
  if (k === 'look' || k === 'wispLen' || k === 'wispAlpha') return `${Math.round(v * 100)}%`;
  if (k === 'wisps' || k === 'wispWide') return `${v.toFixed(1)}×`;
  return `${v.toFixed(1)}×`;
}
function syncUI(): void {
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-zone]'))
    b.setAttribute('aria-pressed', String(b.dataset['zone'] === P.zone));
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-hearth]'))
    b.setAttribute('aria-pressed', String(b.dataset['hearth'] === P.hearth));
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-cue]'))
    b.setAttribute('aria-pressed', String(b.dataset['cue'] === P.cue));
  for (const k of SLIDERS) {
    ($('s-' + k) as HTMLInputElement).value = String(P[k]);
    $('o-' + k).textContent = fmt(k, P[k]);
  }
  $('auto').setAttribute('aria-pressed', String(P.auto));
  $('auto').textContent = P.auto ? 'Autopilot' : 'You steer';
  $('note-zone').textContent = ZONES[P.zone].note;
  $('note-hearth').textContent = HEARTHS[P.hearth].note;
  $('note-cue').textContent = CUES[P.cue].note;
  $('sub').textContent = `Mockup UI-013 rev 3 · ${ZONES[P.zone].name} · ${HEARTHS[P.hearth].name} · ${CUES[P.cue].name}`;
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
    antialias: true,
    background: 0x000000,
    backgroundAlpha: 1,
  });
  host.append(renderer.canvas);
  renderer.canvas.setAttribute('aria-hidden', 'true');
  const planetTex: Record<string, Texture> = {};
  [...PLANET_HUES, START_PLANET_HUE].forEach((hue, k) => (planetTex['planet' + k] = planetTexture(hue)));
  T = {
    glow: softGlowTexture(),
    dot: sparkDotTexture(SHARP_EDGE),
    star: dotTexture(),
    halo: haloTexture(HALO_LILAC),
    startGlow: glowTexture(LEADER_GOLD),
    hearthPlanet: planetTexture(HEARTH),
    ...planetTex,
  };
  wash = new Sprite({ texture: poolTexture(), anchor: 0.5, tint: hex(ZONE_WARM) });
  zoneLayer.addChild(wash);
  hearthWarm = new Sprite({ texture: glowTexture(HEARTH), anchor: 0.5 });
  hearthCore = new Sprite({ texture: glowTexture(LEADER_GOLD), anchor: 0.5 });
  flameGlow = new Sprite({ texture: glowTexture(HEARTH), anchor: 0.5 });
  flameDot = new Sprite({ texture: sparkDotTexture(0.3), anchor: 0.5, tint: mix(LEADER_GOLD, CORE_WHITE, 0.5) });
  hearthLayer.addChild(hearthWarm, hearthCore, flameGlow, flameDot);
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

  const pick = <K extends 'zone' | 'hearth' | 'cue'>(attr: K) => {
    for (const b of document.querySelectorAll<HTMLButtonElement>(`[data-${attr}]`)) {
      b.addEventListener('click', () => {
        (P as Record<string, unknown>)[attr] = b.dataset[attr];
        save();
        syncUI();
      });
    }
  };
  pick('zone');
  pick('hearth');
  pick('cue');
  for (const k of SLIDERS) {
    const el = $('s-' + k) as HTMLInputElement;
    el.addEventListener('input', () => {
      P[k] = Number(el.value);
      $('o-' + k).textContent = fmt(k, P[k]);
      if (k === 'zoneR') makeDust();
      save();
    });
    if (k === 'sparks') el.addEventListener('change', () => build());
  }
  $('hurt').addEventListener('click', () => hurt());
  $('zin').addEventListener('click', () => {
    P.zoom = Math.min(4.4, +(P.zoom * 1.5).toFixed(2));
    save();
    syncUI();
  });
  $('zout').addEventListener('click', () => {
    P.zoom = Math.max(0.2, +(P.zoom / 1.5).toFixed(2));
    save();
    syncUI();
  });
  $('auto').addEventListener('click', () => {
    P.auto = !P.auto;
    save();
    pilot.tx = L.x;
    pilot.ty = L.y;
    if (P.auto) next('zone');
    else say('Tap where your spark should go: try the lit zone and the hearth');
    syncUI();
  });
  $('slow').addEventListener('click', () => {
    slow = !slow;
    $('slow').setAttribute('aria-pressed', String(slow));
  });
  $('reset').addEventListener('click', () => {
    P = { ...DEF, zone: P.zone, hearth: P.hearth, cue: P.cue, auto: P.auto };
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
    pilot.tx = L.x + (e.clientX - W / 2) / P.zoom;
    pilot.ty = L.y + (e.clientY - H / 2) / P.zoom;
    say('Going there');
  });

  build();
  syncUI();
  say('The flock heads out into the dark, gets hurt, and heals at the hearth and in the lit zone');
  requestAnimationFrame((t) => {
    last = t;
    frame(t);
  });
}
void main();
