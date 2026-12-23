/**
 * Mockup UI-012: how a spark left waiting shows (PH2.3, FLK-10, DEC-0091). A spark left behind
 * more than `group.leaveDistance` from its group stops and waits where it stopped, keeping all
 * its light, until a group passes within `group.gatherReach` and takes it back (FLK-11, FLK-14,
 * DEC-0078). Light already shows as size and brightness (LGT-09, Shrink), so a waiting spark must
 * not look fainter or smaller: that would read as hurt. Four ways, behind one switch:
 * - Same: no difference, as the game is today; a still dot among the moving flock.
 * - Ring: a thin, crisp ring round the dot while it waits.
 * - Beacon: every few seconds a thin ring spreads out from it and fades, like a call.
 * - Cool: its gold cools to a pale blue while it waits, and warms again once found.
 * Options: a glint when a waiting spark is found, and tiny marks at the screen's edge pointing
 * to waiting sparks off screen. Runs the game's real simulation (src/sim, the Orbits flock) and
 * draws it as play-scene.ts does (Sharp, UI-009 rev 4; Shrink, UI-011). The autopilot laps a
 * circuit and leaves a few sparks behind each lap, then passes them again so they are found.
 * Leaving is staged: here a spark is let go of on the spot instead of falling 1,500 px behind.
 * Built into one page by build.mjs.
 */
import { autoDetectRenderer, Container, Graphics, Sprite, Texture, type Renderer } from 'pixi.js';
import { createTuning, type Tuning } from '../../src/config/tuning';
import { createLeaderSummary, createSim, type Sim } from '../../src/sim';
import { groupRadius } from '../../src/sim/groups/system';
import { createRockList, routeAround, START_PLANET_LOOK, type RockList } from '../../src/sim/rocks';
import { GONE, LONE } from '../../src/sim/state';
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

type WayId = 'same' | 'ring' | 'beacon' | 'cool';
const WAY_IDS: WayId[] = ['same', 'ring', 'beacon', 'cool'];
const $ = (id: string) => document.getElementById(id) as HTMLElement;
const SEED = 20261222;
const KEY = 'ui012';

const DEF = {
  way: 'ring' as WayId,
  /** Ring and Beacon: the ring's size, as a multiple of the dot's radius, and its opacity. */
  ringSize: 3,
  ringAlpha: 0.55,
  /** Beacon: seconds between calls, and how far a call spreads (multiples of the dot's radius). */
  every: 3,
  reach: 9,
  /** How cool a waiting spark (Cool) or its ring (Ring, Beacon) is: 0 gold, 1 pale blue. */
  cool: 0.7,
  /** A glint when a waiting spark is found again. */
  glint: true,
  /** Tiny marks at the screen's edge for waiting sparks off screen, within `edgeRange` px. */
  edge: false,
  /** How many sparks each lap leaves behind. */
  leave: 6,
  zoom: 0.8,
  /** The camera: on your spark, as in Lead, or still over the whole circuit. */
  circuit: false,
  sparks: 1000,
  auto: true,
};
let P = { ...DEF };
try {
  const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<typeof DEF> | null;
  if (saved) P = { ...DEF, ...saved };
  if (!WAY_IDS.includes(P.way)) P.way = 'ring';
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
  same: {
    name: 'Same',
    note: 'No difference, as the game is today. A waiting spark is a still gold dot while the flock moves; you tell it is alone only by it not following.',
  },
  ring: {
    name: 'Ring',
    note: 'A thin, crisp ring round the dot while it waits, so a spark on its own reads at a glance, even among a passing flock. The dot itself is unchanged: its size and brightness still show only its light.',
  },
  beacon: {
    name: 'Beacon',
    note: 'Every few seconds a thin ring spreads out from it and fades, like a call. It catches the eye from farther away than a ring, and moves only now and then. With reduced motion it is a still ring.',
  },
  cool: {
    name: 'Cool',
    note: 'Its gold cools to a pale blue while it waits, and warms back to gold once a group takes it in. No extra shapes: only its colour says it is alone. Cool sets how blue.',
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
const CORE_HALF = 8;
const CORE_ALPHA = 0.95;
const LEADER_MIN_SCALE = 0.8;
const STAR_PARALLAX = 0.5;
const HALO_ALPHA = 0.08;
const START_GLOW_RADII = 1.4;
const START_GLOW_ALPHA = 0.3;
const OUTLINE_ALPHA = 0.35;

/* ============ waiting ============ */
/** The pale blue of Send and the brake toast (UI-007, UI-010). */
const COOL = [191, 230, 255] as const;
/** How fast the waiting look eases in once a spark waits, and out once found, 1/s. */
const WAIT_IN = 1.5;
const WAIT_OUT = 3;
/** A beacon call lasts this long, s. */
const CALL_SECONDS = 1.6;
/** The glint when found: how long, s, and how wide, multiples of the dot's radius. */
const GLINT_SECONDS = 0.6;
const GLINT_REACH = 7;
/** Edge marks: waiting sparks this far from the screen's middle, world px, at most. */
const EDGE_RANGE = 2500;
/** A spark left behind here drifts this long before any group can take it (the sim's `loose`). */
const LEFT_DRIFT = 2.5;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
function mix(a: readonly number[], b: readonly number[], t: number): number {
  const r = (a[0] ?? 0) + ((b[0] ?? 0) - (a[0] ?? 0)) * t;
  const g = (a[1] ?? 0) + ((b[1] ?? 0) - (a[1] ?? 0)) * t;
  const bl = (a[2] ?? 0) + ((b[2] ?? 0) - (a[2] ?? 0)) * t;
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(bl);
}
const rgbOf = (hex: number) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];

/* ============ the sim ============ */
let tuning: Tuning;
let sim: Sim;
const L = createLeaderSummary();
const rocks: RockList = createRockList();
let prevX = new Float32Array(0);
let prevY = new Float32Array(0);
let crowd = new Float32Array(0);
/** How much of the waiting look each spark shows, 0 to 1, eased. */
let waitShown = new Float32Array(0);
/** Each spark's beacon phase, s, so calls never sync up. */
let phase = new Float32Array(0);
/** Seconds since each spark was found again, for its glint (Infinity: none). */
let foundAgo = new Float32Array(0);
let wasLone = new Uint8Array(0);
let rnd = () => 0;
let waiting = 0;
let found = 0;

function build(): void {
  tuning = createTuning();
  sim = createSim({ tuning, sparks: P.sparks, seed: SEED });
  const n = sim.queries.getSparkCount();
  prevX = new Float32Array(n);
  prevY = new Float32Array(n);
  crowd = new Float32Array(n);
  waitShown = new Float32Array(n);
  phase = new Float32Array(n);
  foundAgo = new Float32Array(n).fill(Infinity);
  wasLone = new Uint8Array(n);
  let s = 4242;
  rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) phase[i] = rnd() * 10;
  found = 0;
  capture();
  pilot.reset();
  makeSprites(n);
}
function capture(): void {
  const a = sim.queries.getSparkArrays();
  prevX.set(a.posX.subarray(0, prevX.length));
  prevY.set(a.posY.subarray(0, prevY.length));
}

/**
 * Leaves `count` sparks of your flock behind where they are: the ones farthest behind you. In the
 * game a spark is left behind only once it falls 1,500 px behind (FLK-14); here it is let go of on
 * the spot so it waits on the circuit. The real Groups and Steering then do the rest: it slows to
 * a stop, waits, and rejoins when a group passes (FLK-11).
 */
function leave(count: number): void {
  const a = sim.queries.getSparkArrays();
  const group = a.group as Uint8Array;
  const loose = a.loose as Float32Array;
  const n = sim.queries.getSparkCount();
  sim.queries.getLeader(L);
  const sp = Math.hypot(L.velX, L.velY);
  const hx = sp > 1 ? L.velX / sp : Math.cos(pilot.heading);
  const hy = sp > 1 ? L.velY / sp : Math.sin(pilot.heading);
  const back: { i: number; d: number }[] = [];
  for (let i = 0; i < n; i++) {
    if (i === L.index || group[i] !== 0) continue;
    const along = ((a.posX[i] ?? 0) - L.x) * hx + ((a.posY[i] ?? 0) - L.y) * hy;
    back.push({ i, d: along + rnd() * 40 });
  }
  back.sort((p, q) => p.d - q.d);
  for (let k = 0; k < Math.min(count, back.length); k++) {
    const i = back[k]!.i;
    group[i] = LONE;
    loose[i] = LEFT_DRIFT;
  }
  if (count > 0) say(`${count} sparks left behind: they stop and wait`);
}

/* ============ the autopilot: laps of a circuit ============ */
const CIRCUIT_R = 300;
const CRUISE = 115;
const pilot = {
  heading: -Math.PI / 2,
  vx: 0,
  vy: 0,
  tx: 0,
  ty: 0,
  cx: 0,
  cy: 0,
  /** Angle travelled round the circuit since the last leaving, rad. */
  run: 0,
  lastAngle: 0,
  started: false,
  text: '',
  reset() {
    this.vx = this.vy = 0;
    this.heading = -Math.PI / 2;
    this.tx = this.ty = 0;
    this.started = false;
    this.run = 0;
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
      const s = Math.min(160, Math.sqrt(2 * 120 * Math.max(0, dist - 2)));
      want.x = (wx / d) * s;
      want.y = (wy / d) * s;
      pilot.text = 'Going where you tapped';
    } else pilot.text = 'At rest';
    return want;
  }
  if (!pilot.started) {
    // The circuit's middle sits to your right, so the first lap starts straight ahead.
    pilot.started = true;
    pilot.cx = L.x + CIRCUIT_R;
    pilot.cy = L.y;
    pilot.lastAngle = Math.atan2(L.y - pilot.cy, L.x - pilot.cx);
    pilot.run = Math.PI * 1.2;
  }
  const ang = Math.atan2(L.y - pilot.cy, L.x - pilot.cx);
  let da = ang - pilot.lastAngle;
  if (da > Math.PI) da -= Math.PI * 2;
  if (da < -Math.PI) da += Math.PI * 2;
  pilot.lastAngle = ang;
  pilot.run += Math.abs(da);
  // Once a lap, leave a few behind; the next lap passes them and takes them back.
  if (pilot.run > Math.PI * 2) {
    pilot.run = 0;
    leave(P.leave);
  }
  pilot.text = 'Lapping a circuit';
  const ahead = ang + 0.5;
  const ax = pilot.cx + Math.cos(ahead) * CIRCUIT_R;
  const ay = pilot.cy + Math.sin(ahead) * CIRCUIT_R;
  routeAround(L.x, L.y, ax, ay, rocks, 30, way);
  const wx = way.x - L.x;
  const wy = way.y - L.y;
  const d = Math.hypot(wx, wy) || 1;
  want.x = (wx / d) * CRUISE;
  want.y = (wy / d) * CRUISE;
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
  (a.velX as Float32Array)[L.index] = pilot.vx;
  (a.velY as Float32Array)[L.index] = pilot.vy;
  capture();
  sim.step();
  // Found again: a spark that was waiting is in a group once more (FLK-11).
  const group = a.group;
  const n = Math.min(sim.queries.getSparkCount(), wasLone.length);
  waiting = 0;
  for (let i = 0; i < n; i++) {
    const g = group[i] ?? 0;
    const lone = g === LONE ? 1 : 0;
    if (lone) waiting++;
    if (wasLone[i] === 1 && !lone && g !== GONE) {
      foundAgo[i] = 0;
      found++;
    }
    wasLone[i] = lone;
  }
}

/* ============ drawing ============ */
let renderer: Renderer;
const stage = new Container();
const starLayer = new Container();
const planetLayer = new Container();
const outlines = new Graphics();
const sparkLayer = new Container({ blendMode: 'add' });
const rings = new Graphics();
const leaderLayer = new Container({ blendMode: 'add' });
const edgeMarks = new Graphics();
stage.addChild(starLayer, planetLayer, outlines, sparkLayer, rings, leaderLayer, edgeMarks);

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
let reachShown = false;

function render(alpha: number, seconds: number, clock: number): void {
  const whole = P.circuit && P.auto && pilot.started;
  // The whole circuit fits the screen's width, with room for the flock round it.
  const zoom = whole ? Math.min(W, H) / 2 / (CIRCUIT_R + 90) : P.zoom;
  const a = sim.queries.getSparkArrays();
  const n = Math.min(sim.queries.getSparkCount(), dots.length);
  const li = L.index;
  const group = a.group;
  const lerpX = (i: number) => (prevX[i] ?? 0) + ((a.posX[i] ?? 0) - (prevX[i] ?? 0)) * alpha;
  const lerpY = (i: number) => (prevY[i] ?? 0) + ((a.posY[i] ?? 0) - (prevY[i] ?? 0)) * alpha;
  if (whole) {
    camX = pilot.cx;
    camY = pilot.cy;
  } else {
    camX = lerpX(li);
    camY = lerpY(li);
  }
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
    outlines.circle(x, y, r).stroke({ width: 1.2, color: mix(c, c, 0), alpha: OUTLINE_ALPHA });
  }
  for (let k = used; k < planetSprites.length; k++) planetSprites[k]!.visible = false;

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
  const still = reducedMotion.matches;
  const { shrinkTo, dimTo } = tuning.light;
  const ringTint = mix(SPARK_GOLD, COOL, P.cool);
  rings.clear();
  edgeMarks.clear();

  for (let i = 0; i < n; i++) {
    const dot = dots[i]!;
    const glow = glows[i]!;
    const g = group[i] ?? 0;
    dot.visible = glow.visible = i !== li && g !== GONE;
    if (!dot.visible) continue;
    const lone = g === LONE;
    const w0 = waitShown[i] ?? 0;
    const w = lone ? Math.min(1, w0 + seconds * WAIT_IN) : Math.max(0, w0 - seconds * WAIT_OUT);
    waitShown[i] = w;
    foundAgo[i] = (foundAgo[i] ?? Infinity) + seconds;

    const lit = clamp01((a.light[i] ?? 100) / 100);
    const sizeBy = shrinkTo + (1 - shrinkTo) * lit;
    const dimBy = dimTo + (1 - dimTo) * lit;
    const wx = lerpX(i);
    const wy = lerpY(i);
    const x = sx(wx);
    const y = sy(wy);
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
    const white =
      Math.min(1, ORBIT_WHITE_NEAR * near * near + ORBIT_WHITE_DENSE * Math.min(ORBIT_WHITE_CAP, Math.max(0, ratio - 1))) * lit;
    const rushing = clamp01((speed - safe) / Math.max(1, top - safe));
    let tint = mix(SPARK_GOLD, ORBIT_WHITE, white);
    if (P.way === 'cool' && w > 0) tint = mix(rgbOf(tint), COOL, P.cool * w);
    if (rushing > 0) tint = mix(rgbOf(tint), RUSH_AMBER, rushing * SHARP_RUSH_WARM);
    const r = Math.max(SHARP_CORE_MIN, size * SHARP_CORE * (1 + SHARP_NEAR_BIG * (near - 0.5) * 2)) * sizeBy;
    const along = 1 + (streak - 1) * SHARP_STREAK;
    const heading = a.heading[i] ?? 0;
    dot.texture = T['dot']!;
    dot.tint = tint;
    dot.position.set(x, y);
    dot.rotation = heading;
    dot.width = r * 2 * along;
    dot.height = r * 2;
    dot.alpha = SHARP_OPACITY * dimBy;
    glow.tint = tint;
    glow.position.set(x, y);
    glow.rotation = heading;
    glow.width = size * SHARP_GLOW * 2 * Math.sqrt(along) * sizeBy;
    glow.height = size * SHARP_GLOW * 2 * sizeBy;
    glow.alpha = Math.min(1, bright * SHARP_GLOW_ALPHA * lit);
    glow.visible = glow.alpha > 0.003;

    // The waiting look, round the dot (never the dot's own size or brightness: those are light).
    const ringR = Math.max(r * P.ringSize, 3.5);
    const onScreen = x > -40 && x < W + 40 && y > -40 && y < H + 40;
    if (w > 0 && onScreen) {
      if (P.way === 'ring' || (P.way === 'beacon' && still)) {
        rings.circle(x, y, ringR).stroke({ width: 1, color: ringTint, alpha: P.ringAlpha * w });
      } else if (P.way === 'beacon') {
        const t = (clock + (phase[i] ?? 0)) % P.every;
        if (t < CALL_SECONDS) {
          const f = t / CALL_SECONDS;
          const ease = 1 - (1 - f) * (1 - f);
          const rr = ringR + (Math.max(r * P.reach, ringR + 6) - ringR) * ease;
          rings.circle(x, y, rr).stroke({ width: 1, color: ringTint, alpha: P.ringAlpha * w * (1 - f) });
        }
      }
    }
    // Found again: a quick ring that spreads and fades (FLK-11).
    const ago = foundAgo[i] ?? Infinity;
    if (P.glint && ago < GLINT_SECONDS && onScreen) {
      const f = ago / GLINT_SECONDS;
      const rr = still ? ringR : ringR + (r * GLINT_REACH - ringR) * (1 - (1 - f) * (1 - f));
      rings.circle(x, y, rr).stroke({ width: 1.2, color: mix(SPARK_GOLD, ORBIT_WHITE, 0.6), alpha: 0.8 * (1 - f) });
    }
    // Edge marks: a tiny dot at the screen's edge, towards a waiting spark off screen.
    if (P.edge && lone && !onScreen) {
      const dx = wx - camX;
      const dy = wy - camY;
      if (Math.hypot(dx, dy) <= EDGE_RANGE) {
        const m = 14;
        const k = Math.min((W / 2 - m) / Math.max(1e-6, Math.abs(dx * zoom)), (H / 2 - m) / Math.max(1e-6, Math.abs(dy * zoom)));
        edgeMarks.circle(W / 2 + dx * zoom * k, H / 2 + dy * zoom * k, 2.2).fill({ color: ringTint, alpha: 0.75 });
      }
    }
  }

  // Where a waiting spark is taken back: your flock's edge plus `group.gatherReach` (More, Show reach).
  if (reachShown) {
    const reach = groupRadius(tuning, Math.max(0, members - waiting - 1)) + tuning.group.gatherReach;
    rings.circle(sx(lerpX(li)), sy(lerpY(li)), reach * zoom).stroke({ width: 1, color: 0xffffff, alpha: 0.18 });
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
let slow = false;
function frame(now: number): void {
  const rdt = Math.min(0.1, (now - last) / 1000);
  last = now;
  const dt = 1 / tuning.sim.hz;
  acc += slow ? rdt * 0.3 : rdt;
  clock += slow ? rdt * 0.3 : rdt;
  let steps = 0;
  while (acc >= dt && steps < 6) {
    stepOnce(dt);
    acc -= dt;
    steps++;
  }
  if (steps === 6) acc = 0;
  render(acc / dt, slow ? rdt * 0.3 : rdt, clock);
  frames++;
  chipT -= rdt;
  if (chipT <= 0) {
    $('leg').textContent = `${pilot.text} · ${Math.round(Math.hypot(pilot.vx, pilot.vy))} px/s`;
    $('waiting').textContent = String(waiting);
    $('found').textContent = String(found);
    $('fps').textContent = String(Math.round(frames / (0.5 - chipT)));
    frames = 0;
    chipT = 0.5;
  }
  requestAnimationFrame(frame);
}

const SLIDERS = ['ringSize', 'ringAlpha', 'every', 'reach', 'cool', 'leave', 'zoom', 'sparks'] as const;
type SliderKey = (typeof SLIDERS)[number];
function fmt(k: SliderKey, v: number): string {
  if (k === 'sparks' || k === 'leave') return String(v);
  if (k === 'ringAlpha' || k === 'cool') return `${Math.round(v * 100)}%`;
  if (k === 'every') return `${v.toFixed(1)} s`;
  return `${v.toFixed(1)}×`;
}
function syncUI(): void {
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-way]'))
    b.setAttribute('aria-pressed', String(b.dataset['way'] === P.way));
  for (const k of SLIDERS) {
    ($('s-' + k) as HTMLInputElement).value = String(P[k]);
    $('o-' + k).textContent = fmt(k, P[k]);
  }
  for (const k of ['glint', 'edge', 'circuit'] as const) $(k).setAttribute('aria-pressed', String(P[k]));
  $('reach-t').setAttribute('aria-pressed', String(reachShown));
  $('auto').setAttribute('aria-pressed', String(P.auto));
  $('auto').textContent = P.auto ? 'Autopilot' : 'You steer';
  $('note').textContent = WAYS[P.way].note;
  $('sub').textContent = `Mockup UI-012 · ${WAYS[P.way].name}`;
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

  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-way]')) {
    b.addEventListener('click', () => {
      P.way = b.dataset['way'] as WayId;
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
  for (const k of ['glint', 'edge', 'circuit'] as const) {
    $(k).addEventListener('click', () => {
      P[k] = !P[k];
      save();
      syncUI();
    });
  }
  $('reach-t').addEventListener('click', () => {
    reachShown = !reachShown;
    syncUI();
  });
  $('leave').addEventListener('click', () => leave(P.leave));
  $('zin').addEventListener('click', () => {
    P.zoom = Math.min(4.4, +(P.zoom * 1.5).toFixed(2));
    save();
    syncUI();
  });
  $('zout').addEventListener('click', () => {
    P.zoom = Math.max(0.3, +(P.zoom / 1.5).toFixed(2));
    save();
    syncUI();
  });
  $('auto').addEventListener('click', () => {
    P.auto = !P.auto;
    save();
    pilot.tx = L.x;
    pilot.ty = L.y;
    pilot.started = false;
    if (!P.auto) say('Tap where your spark should go: fly past waiting sparks to take them back');
    syncUI();
  });
  $('slow').addEventListener('click', () => {
    slow = !slow;
    $('slow').setAttribute('aria-pressed', String(slow));
  });
  $('reset').addEventListener('click', () => {
    P = { ...DEF, way: P.way, auto: P.auto };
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
    say('Going there: pass within reach of a waiting spark to take it back');
  });

  build();
  syncUI();
  say('Each lap leaves a few sparks behind; the next lap takes them back');
  requestAnimationFrame((t) => {
    last = t;
    frame(t);
  });
}
void main();
