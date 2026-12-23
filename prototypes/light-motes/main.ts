/**
 * Mockup UI-014: loose light motes and the collected-light pool (PH2.5). Motes of loose light drift
 * in the dark, in drifts and alone; the flock gathers them by passing through, and what it gathers
 * goes into one shared pool, not into any spark (flock-and-light.md, Collected light). Later the
 * pool feeds beacons (PH4.3) and hearths (PH6); for now it can heal at once (the healing table's
 * "Spending collected light"). Four switches:
 * - Motes: how a loose mote looks. Seed (a crisp pale point), Ember (a soft warm orb that
 *   breathes), Star (a tiny four-pointed glint).
 * - Gather: what gathering one shows. Absorb (drawn into the spark that touched it, which flashes),
 *   To you (it flies to your spark), Pop (a small ring where it was).
 * - Pool: whether the pool shows in play (the open item in flock-and-light.md). None, Halo (a warm
 *   halo round your spark grows), Orbit (motes circle your spark, more the fuller), Corner (a small
 *   orb at the top of the screen fills).
 * - Spend: how it heals. Not yet (it only gathers for now), Button (a Heal button shows while
 *   anyone is hurt; it pours the pool into the dimmest sparks first over a second), Auto (the pool
 *   flows into hurt sparks on its own).
 * Runs the game's real simulation (src/sim: the Orbits flock, planets, impacts, PH2.4's healing in
 * the lit zone and at the hearth) and draws it as play-scene.ts does (Sharp, Shrink, Wash, Glow,
 * Glimmer). The motes and the pool are the mockup's own, written into the sim's light. The
 * autopilot flies through drifts, is hurt (staged), gathers more and spends. Built by build.mjs.
 */
import { autoDetectRenderer, Container, Graphics, Sprite, Texture, type Renderer } from 'pixi.js';
import { createTuning, type Tuning } from '../../src/config/tuning';
import { createLeaderSummary, createSim, type Sim } from '../../src/sim';
import { createRockList, HEARTH_LOOK, routeAround, START_PLANET_LOOK, type RockList } from '../../src/sim/rocks';
import { GONE } from '../../src/sim/state';
import {
  dotTexture,
  glowTexture,
  haloTexture,
  HALO_RADII,
  HALO_LILAC,
  HEARTH_HUE,
  planetTexture,
  poolTexture,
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
  ZONE_WARM,
} from '../../src/render/textures';

type MoteId = 'seed' | 'ember' | 'star';
type GatherId = 'absorb' | 'toyou' | 'pop';
type PoolId = 'none' | 'halo' | 'orbit' | 'corner';
type SpendId = 'later' | 'button' | 'auto';
const MOTE_IDS: MoteId[] = ['seed', 'ember', 'star'];
const GATHER_IDS: GatherId[] = ['absorb', 'toyou', 'pop'];
const POOL_IDS: PoolId[] = ['none', 'halo', 'orbit', 'corner'];
const SPEND_IDS: SpendId[] = ['later', 'button', 'auto'];
const $ = (id: string) => document.getElementById(id) as HTMLElement;
const SEED = 20261223;
const KEY = 'ui014';

const DEF = {
  mote: 'seed' as MoteId,
  gather: 'absorb' as GatherId,
  pool: 'orbit' as PoolId,
  spend: 'button' as SpendId,
  /** Light one mote adds to the pool (100: one spark's full light). */
  worth: 100,
  /** Motes in each drift. */
  drift: 20,
  /** How close a spark must pass to gather a mote, px. */
  reach: 16,
  /** The pool at which Halo, Orbit and Corner look full. */
  full: 3000,
  /** Spend: Auto heals each hurt spark this much light a second while the pool lasts. */
  autoRate: 20,
  /** Mote look: size (× the default), opacity at most, warmth (0 cool white to 1 gold). */
  size: 1,
  alpha: 0.85,
  warm: 0.35,
  zoom: 0.6,
  sparks: 1000,
  auto: true,
};
let P = { ...DEF };
try {
  const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<typeof DEF> | null;
  if (saved) P = { ...DEF, ...saved };
  if (!MOTE_IDS.includes(P.mote)) P.mote = DEF.mote;
  if (!GATHER_IDS.includes(P.gather)) P.gather = DEF.gather;
  if (!POOL_IDS.includes(P.pool)) P.pool = DEF.pool;
  if (!SPEND_IDS.includes(P.spend)) P.spend = DEF.spend;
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

const MOTES: Record<MoteId, { name: string; note: string }> = {
  seed: {
    name: 'Seed',
    note: 'Motes: Seed. A crisp, pale point of light with a faint tight glow, twinkling slowly as it drifts. Smaller and whiter than a spark, so it never reads as one of yours.',
  },
  ember: {
    name: 'Ember',
    note: 'Motes: Ember. A soft warm orb with a small bright heart that breathes slowly, easier to see from far off but softer than your sparks.',
  },
  star: {
    name: 'Star',
    note: 'Motes: Star. A tiny four-pointed glint that turns slowly and now and then flares, like light catching on something; unlike anything else in the sky.',
  },
};
const GATHERS: Record<GatherId, { name: string; note: string }> = {
  absorb: {
    name: 'Absorb',
    note: 'Gather: Absorb. When a spark passes close, the mote is drawn into it in a quick streak and the spark flashes whiter for a moment. The light goes to the pool, not to that spark.',
  },
  toyou: {
    name: 'To you',
    note: 'Gather: To you. The mote leaves where it was touched and flies in a soft arc to your own spark, which brightens a little as it arrives: the pool is yours to spend.',
  },
  pop: {
    name: 'Pop',
    note: 'Gather: Pop. The mote is gone the moment a spark touches it, with a small pale ring where it was, like the glint of a spark found again (UI-012).',
  },
};
const POOLS: Record<PoolId, { name: string; note: string }> = {
  none: {
    name: 'None',
    note: 'Pool: None. Nothing shows the pool while you play; the Journal shows it later (PH4.6). With Spend: Button, the button itself says there is light to spend.',
  },
  halo: {
    name: 'Halo',
    note: 'Pool: Halo. A faint warm halo round your spark grows wider and brighter as the pool fills. Your spark’s own light still shows as its size (Shrink).',
  },
  orbit: {
    name: 'Orbit',
    note: 'Pool: Orbit. Motes you have gathered circle your spark slowly, more of them the fuller the pool (up to 24), and leave as you spend it.',
  },
  corner: {
    name: 'Corner',
    note: 'Pool: Corner. A small orb at the top of the screen fills with light as the pool grows; no number (NO-09).',
  },
};
const SPENDS: Record<SpendId, { name: string; note: string }> = {
  later: {
    name: 'Not yet',
    note: 'Spend: Not yet. For now the pool only gathers; it is spent on beacons (PH4.3) and hearths (PH6) when they come.',
  },
  button: {
    name: 'Button',
    note: 'Spend: Button. While any spark is hurt and the pool holds light, a small Heal button floats above the corner. A tap pours the pool into the dimmest sparks first, over a second, and they glimmer as they grow back.',
  },
  auto: {
    name: 'Auto',
    note: 'Spend: Auto. Whenever a spark is hurt, the pool flows into it on its own, quickly (On its own), until the pool is empty. No choice, and nothing saved for later.',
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
const ZONE_WASH_ACROSS = 2.1;
const ZONE_WASH_ALPHA = 0.11;
const HEARTH_AURA_ACROSS = 6.4;
const HEARTH_AURA_ALPHA = 0.5;
const HEARTH_CORE_ACROSS = 2.6;
const HEARTH_CORE_ALPHA = 0.95;
const HEARTH_BREATHE = 0.12;
const HEARTH_BREATHE_PACE = 1.3;
const GLIMMER_RISE = 0.0005;
const GLIMMER_WHITE = 0.45;
const GLIMMER_DOT = 0.35;
const GLIMMER_GLOW = 0.8;
const GLIMMER_PACE = 1.2;
const GLIMMER_STEADY = 0.6;
const GLIMMER_IN = 2;
const GLIMMER_OUT = 1.2;
const LEADER_GLIMMER = 0.3;

/* ============ motes ============ */
/** Mote colours: Warmth mixes from the cool to the gold; the middle is a pale cream. */
const MOTE_COOL = [232, 242, 255] as const;
const MOTE_CREAM = [255, 244, 214] as const;
const MOTE_GOLD = [255, 214, 140] as const;
/** World half-size of a mote's dot, px, and the least zoom its size follows (so it stays readable). */
const MOTE_HALF = 3.2;
const MOTE_ZOOM_FLOOR = 0.6;
/** Drifts: how many, how far from the start planet, and lone motes. */
const DRIFTS = 12;
const DRIFT_NEAR = 1000;
const DRIFT_FAR = 3000;
const LONE = 60;
/** A gathered drift (or lone mote) comes back after this long, here only. */
const BACK_SECONDS = 40;
/** How long gathering shows: Absorb, To you, Pop (s). */
const ABSORB_SECONDS = 0.3;
const TOYOU_SECONDS = 0.9;
const POP_SECONDS = 0.55;
/** Spend: Button pours over this long. */
const POUR_SECONDS = 1;
/** Pool: Orbit shows at most this many. */
const ORBIT_MOTES = 24;
/** The staged hit: share of the flock hurt, and how much each loses. Never below `HURT_FLOOR`. */
const HURT_SHARE = 0.35;
const HURT_MIN = 25;
const HURT_MORE = 55;
const HURT_FLOOR = 6;
/** Spark lookup for gathering: cell size, px, and table size (a power of two). */
const CELL = 64;
const TABLE = 4096;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
function mix(a: readonly number[], b: readonly number[], t: number): number {
  const r = (a[0] ?? 0) + ((b[0] ?? 0) - (a[0] ?? 0)) * t;
  const g = (a[1] ?? 0) + ((b[1] ?? 0) - (a[1] ?? 0)) * t;
  const bl = (a[2] ?? 0) + ((b[2] ?? 0) - (a[2] ?? 0)) * t;
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(bl);
}
const rgbOf = (hex: number) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
const hex = (rgb: readonly number[]) => mix(rgb, rgb, 0);
const moteRgb = (): number[] =>
  P.warm < 0.5 ? rgbOf(mix(MOTE_COOL, MOTE_CREAM, P.warm * 2)) : rgbOf(mix(MOTE_CREAM, MOTE_GOLD, (P.warm - 0.5) * 2));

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
/** How much each spark glimmers, eased; its twinkle phase; its gather flash (Absorb). */
let glim = new Float32Array(0);
let phase = new Float32Array(0);
let flash = new Float32Array(0);
/** Spend: Button, light a second still pouring into each spark. */
let pourRate = new Float32Array(0);
let pourT = 0;
let rnd = () => 0;
let pool = 0;
/** The pool as drawn, eased, so Halo, Orbit and Corner grow and shrink smoothly. */
let poolShown = 0;
let youFlash = 0;
let meanLight = 100;
let missing = 0;
let simClock = 0;
const zone = { x: 0, y: 0, r: 700 };

interface Mote {
  /** Where it drifts round, the circle's radius and pace, and its twinkle phase. */
  ax: number;
  ay: number;
  r: number;
  pace: number;
  ph: number;
  /** Where it is now (world). */
  x: number;
  y: number;
  /** 0 drifting, 1 being gathered, 2 gone (waiting to come back). */
  state: number;
  /** Gathering: how far through, 0 to 1; where it set off; the spark it goes to. */
  t: number;
  sx: number;
  sy: number;
  to: number;
  bend: number;
  /** Seconds until it comes back (gone), and how far it has faded in (0 to 1). */
  back: number;
  fade: number;
  /** Its drift, or -1 alone. */
  drift: number;
}
let motes: Mote[] = [];
interface Drift {
  x: number;
  y: number;
  r: number;
  left: number;
  back: number;
}
let drifts: Drift[] = [];
interface Ring {
  x: number;
  y: number;
  t: number;
}
const rings: Ring[] = [];

function build(): void {
  tuning = createTuning();
  sim = createSim({ tuning, sparks: P.sparks, seed: SEED });
  const n = sim.queries.getSparkCount();
  prevX = new Float32Array(n);
  prevY = new Float32Array(n);
  crowd = new Float32Array(n);
  shown = new Float32Array(n).fill(1);
  glim = new Float32Array(n);
  phase = new Float32Array(n);
  flash = new Float32Array(n);
  pourRate = new Float32Array(n);
  next = new Int32Array(n);
  pourT = 0;
  pool = poolShown = 0;
  simClock = 0;
  let s = 4242;
  rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) phase[i] = (i * 0.618034) % 1;
  zone.x = tuning.field.startPlanetX;
  zone.y = tuning.field.startPlanetY;
  zone.r = tuning.heal.zoneRadius;
  rings.length = 0;
  placeMotes();
  capture();
  pilot.reset();
  makeSprites(n);
}
function capture(): void {
  const a = sim.queries.getSparkArrays();
  prevX.set(a.posX.subarray(0, prevX.length));
  prevY.set(a.posY.subarray(0, prevY.length));
}

/** Whether a point is clear of planets by `gap`, of the lit zone and of the hearth's reach. */
function clear(x: number, y: number, gap: number): boolean {
  if (Math.hypot(x - zone.x, y - zone.y) < zone.r + 150) return false;
  const hx = tuning.field.hearthX;
  const hy = tuning.field.hearthY;
  if (Math.hypot(x - hx, y - hy) < tuning.field.hearthRadius + tuning.heal.hearthReach + 120) return false;
  sim.queries.getRocks(x - 400, y - 400, x + 400, y + 400, 0, found);
  for (let k = 0; k < found.count; k++) {
    if (Math.hypot((found.x[k] ?? 0) - x, (found.y[k] ?? 0) - y) < (found.r[k] ?? 0) + gap) return false;
  }
  return true;
}

/** Seeded drifts out in the dark round the start, and lone motes between them. */
function placeMotes(): void {
  let s = 9090;
  const rd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  motes = [];
  drifts = [];
  const add = (x: number, y: number, drift: number) =>
    motes.push({
      ax: x,
      ay: y,
      r: 6 + rd() * 22,
      pace: (0.15 + rd() * 0.25) * (rd() < 0.5 ? -1 : 1),
      ph: rd() * 6.28,
      x,
      y,
      state: 0,
      t: 0,
      sx: 0,
      sy: 0,
      to: 0,
      bend: 0,
      back: 0,
      fade: 1,
      drift,
    });
  for (let d = 0; d < DRIFTS; d++) {
    for (let tries = 0; tries < 60; tries++) {
      const ang = ((d + rd() * 0.7) / DRIFTS) * Math.PI * 2;
      const dist = DRIFT_NEAR + rd() * (DRIFT_FAR - DRIFT_NEAR);
      const x = zone.x + Math.cos(ang) * dist;
      const y = zone.y + Math.sin(ang) * dist;
      const r = 60 + P.drift * 4;
      if (!clear(x, y, r + 80)) continue;
      drifts.push({ x, y, r, left: 0, back: 0 });
      const di = drifts.length - 1;
      for (let m = 0; m < P.drift; m++) {
        // Thicker in the middle, thinning out.
        const rr = r * Math.sqrt(rd()) * (0.4 + 0.6 * rd());
        const aa = rd() * Math.PI * 2;
        add(x + Math.cos(aa) * rr, y + Math.sin(aa) * rr, di);
      }
      drifts[di]!.left = P.drift;
      break;
    }
  }
  for (let m = 0; m < LONE; m++) {
    for (let tries = 0; tries < 40; tries++) {
      const ang = rd() * Math.PI * 2;
      const dist = DRIFT_NEAR * 0.8 + rd() * (DRIFT_FAR + 400 - DRIFT_NEAR * 0.8);
      const x = zone.x + Math.cos(ang) * dist;
      const y = zone.y + Math.sin(ang) * dist;
      if (!clear(x, y, 40)) continue;
      add(x, y, -1);
      break;
    }
  }
}

/* ============ gathering (a hash of the flock by place, so it never checks every pair) ============ */
const heads = new Int32Array(TABLE);
let next = new Int32Array(0);
const cellKey = (cx: number, cy: number) => (Math.imul(cx, 73856093) ^ Math.imul(cy, 19349663)) & (TABLE - 1);

function gather(dt: number): void {
  const a = sim.queries.getSparkArrays();
  const n = Math.min(sim.queries.getSparkCount(), next.length);
  heads.fill(-1);
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (let i = 0; i < n; i++) {
    if (a.group[i] === GONE) continue;
    const x = a.posX[i] ?? 0;
    const y = a.posY[i] ?? 0;
    const k = cellKey(Math.floor(x / CELL), Math.floor(y / CELL));
    next[i] = heads[k]!;
    heads[k] = i;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  const reach = P.reach;
  const reach2 = reach * reach;
  const still = reducedMotion.matches;
  for (const m of motes) {
    if (m.state === 2) {
      // Here only: a gathered drift, or a lone mote, comes back after a while.
      if (m.drift < 0) {
        m.back -= dt;
        if (m.back <= 0) {
          m.state = 0;
          m.fade = 0;
        }
      }
      continue;
    }
    m.fade = Math.min(1, m.fade + dt * 0.5);
    if (m.state === 1) continue;
    const ang = m.ph + (still ? 0 : simClock * m.pace);
    m.x = m.ax + Math.cos(ang) * m.r;
    m.y = m.ay + Math.sin(ang) * m.r;
    if (m.x < x0 - reach || m.x > x1 + reach || m.y < y0 - reach || m.y > y1 + reach) continue;
    const cx = Math.floor(m.x / CELL);
    const cy = Math.floor(m.y / CELL);
    let hit = -1;
    for (let ox = -1; ox <= 1 && hit < 0; ox++)
      for (let oy = -1; oy <= 1 && hit < 0; oy++) {
        for (let i = heads[cellKey(cx + ox, cy + oy)]!; i >= 0; i = next[i]!) {
          const dx = (a.posX[i] ?? 0) - m.x;
          const dy = (a.posY[i] ?? 0) - m.y;
          if (dx * dx + dy * dy < reach2) {
            hit = i;
            break;
          }
        }
      }
    if (hit < 0) continue;
    pool += P.worth;
    m.state = 1;
    m.t = 0;
    m.sx = m.x;
    m.sy = m.y;
    m.to = P.gather === 'toyou' ? L.index : hit;
    m.bend = (rnd() - 0.5) * 0.9;
    if (P.gather === 'pop') {
      rings.push({ x: m.x, y: m.y, t: 0 });
      done(m);
    }
  }
  // Drifts come back once all their motes are gone (here only).
  for (const d of drifts) {
    if (d.left > 0) continue;
    d.back -= dt;
    if (d.back > 0) continue;
    d.left = 0;
    for (const m of motes)
      if (m.drift === drifts.indexOf(d)) {
        m.state = 0;
        m.fade = 0;
        d.left++;
      }
  }
}
function done(m: Mote): void {
  m.state = 2;
  m.back = BACK_SECONDS;
  if (m.drift >= 0) {
    const d = drifts[m.drift]!;
    d.left--;
    if (d.left <= 0) d.back = BACK_SECONDS;
  }
}

/* ============ spending ============ */
function hurtSparks(): number[] {
  const a = sim.queries.getSparkArrays();
  const n = sim.queries.getSparkCount();
  const out: number[] = [];
  for (let i = 0; i < n; i++) if (a.group[i] !== GONE && (a.light[i] ?? 100) < 99.5) out.push(i);
  return out;
}
/** Spend: Button. Pours the pool into the dimmest sparks first, over `POUR_SECONDS`. */
function pour(): void {
  if (pool < 1 || pourT > 0) return;
  const a = sim.queries.getSparkArrays();
  const hurt = hurtSparks().sort((p, q) => (a.light[p] ?? 0) - (a.light[q] ?? 0));
  let budget = pool;
  pourRate.fill(0);
  for (const i of hurt) {
    if (budget <= 0) break;
    const give = Math.min(budget, 100 - (a.light[i] ?? 100));
    pourRate[i] = give / POUR_SECONDS;
    budget -= give;
  }
  pool = budget;
  pourT = POUR_SECONDS;
  const b = $('heal');
  b.classList.add('tap');
  setTimeout(() => b.classList.remove('tap'), 220);
}
function spend(dt: number): void {
  const a = sim.queries.getSparkArrays();
  const light = a.light as Float32Array;
  const n = Math.min(sim.queries.getSparkCount(), pourRate.length);
  if (pourT > 0) {
    const t = Math.min(dt, pourT);
    for (let i = 0; i < n; i++) if ((pourRate[i] ?? 0) > 0) light[i] = Math.min(100, (light[i] ?? 0) + (pourRate[i] ?? 0) * t);
    pourT -= dt;
    if (pourT <= 0) pourRate.fill(0);
  }
  if (P.spend === 'auto' && pool > 0) {
    for (let i = 0; i < n && pool > 0; i++) {
      if (a.group[i] === GONE) continue;
      const l = light[i] ?? 100;
      if (l >= 100) continue;
      const give = Math.min(100 - l, P.autoRate * dt, pool);
      light[i] = l + give;
      pool -= give;
    }
  }
}

/** Staged: a hard landing hurts most of the flock (in play, hits past `impact.hard`). */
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
type Leg = 'drift' | 'dark' | 'spend';
const TRAVEL = 150;
const pilot = {
  vx: 0,
  vy: 0,
  tx: 0,
  ty: 0,
  leg: 'drift' as Leg,
  /** The drift it is flying through, how many drifts since the last hit, and a wait (s). */
  target: -1,
  passed: 0,
  wait: 0,
  last: -1,
  text: '',
  reset() {
    this.vx = this.vy = 0;
    this.tx = this.ty = 0;
    this.leg = 'drift';
    this.target = -1;
    this.passed = 0;
    this.wait = 0;
    this.last = -1;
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

/** The nearest drift with most of its motes, not the one just flown through. */
function pickDrift(): number {
  let best = -1;
  let bestD = Infinity;
  for (let k = 0; k < drifts.length; k++) {
    const d = drifts[k]!;
    if (k === pilot.last || d.left < P.drift * 0.5) continue;
    const dist = Math.hypot(d.x - L.x, d.y - L.y);
    if (dist < bestD) {
      bestD = dist;
      best = k;
    }
  }
  return best;
}

/** Out in the dark: a point well away from the lit zone, the hearth and planets. */
function darkPoint(): { x: number; y: number } {
  const ang = Math.atan2(L.y - zone.y, L.x - zone.x) + 0.6;
  const dist = Math.max(zone.r + 600, Math.hypot(L.x - zone.x, L.y - zone.y));
  return { x: zone.x + Math.cos(ang) * dist, y: zone.y + Math.sin(ang) * dist };
}
let dark = { x: 0, y: 0 };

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
  if (pilot.leg === 'drift') {
    if (pilot.target < 0) pilot.target = pickDrift();
    const d = drifts[pilot.target];
    if (!d) return want;
    pilot.text = 'Flying through a drift';
    // Aim through the drift's middle and a little past it.
    const dist = toward(d.x, d.y, TRAVEL, 20, want);
    if (dist < 50 || d.left < P.drift * 0.15) {
      pilot.last = pilot.target;
      pilot.target = -1;
      pilot.passed++;
      if (pilot.passed === 2) {
        pilot.leg = 'dark';
        dark = darkPoint();
      } else if (pilot.passed >= 3) {
        pilot.leg = 'spend';
        pilot.wait = 1.6;
        pilot.passed = 0;
      }
    }
  } else if (pilot.leg === 'dark') {
    pilot.text = 'Out into the dark';
    if (toward(dark.x, dark.y, TRAVEL, 30, want) < 90) {
      if (meanLight > 85) hurt();
      pilot.leg = 'drift';
    }
  } else {
    pilot.text = P.spend === 'button' ? 'About to spend' : 'Coasting';
    pilot.wait -= dt;
    if (pilot.wait <= 0) {
      if (P.spend === 'button' && pool >= 1 && missing > 0.5) {
        pour();
        say('Autopilot taps Heal: the dimmest sparks grow back first');
      }
      pilot.leg = 'drift';
    }
  }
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
  simClock += dt;
  gather(dt);
  spend(dt);
}

/* ============ drawing ============ */
let renderer: Renderer;
const stage = new Container();
const starLayer = new Container();
const zoneLayer = new Container({ blendMode: 'add' });
const planetLayer = new Container();
const outlines = new Graphics();
const moteGlowLayer = new Container({ blendMode: 'add' });
const moteLayer = new Container({ blendMode: 'add' });
const trails = new Graphics({ blendMode: 'add' });
const sparkLayer = new Container({ blendMode: 'add' });
const poolLayer = new Container({ blendMode: 'add' });
const leaderLayer = new Container({ blendMode: 'add' });
const hud = new Graphics();
const hudGlow = new Container({ blendMode: 'add' });
stage.addChild(starLayer, zoneLayer, planetLayer, outlines, moteGlowLayer, trails, moteLayer, sparkLayer, poolLayer, leaderLayer, hud, hudGlow);

let T: Record<string, Texture>;
let glows: Sprite[] = [];
let dots: Sprite[] = [];
let leaderGlow: Sprite;
let leaderCore: Sprite;
let wash: Sprite;
let halo: Sprite;
let cornerGlow: Sprite;
const planetSprites: Sprite[] = [];
const moteDots: Sprite[] = [];
const moteGlows: Sprite[] = [];
const orbitDots: Sprite[] = [];
let W = 0;
let H = 0;

/** A tiny four-pointed star: two thin crossed flares and a bright middle. */
function starMoteTexture(): Texture {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const m = size / 2;
  const flare = (w: number, h: number) => {
    const grad = g.createRadialGradient(m, m, 0, m, m, m);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.35, 'rgba(255,255,255,0.55)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(m - w, m);
    g.quadraticCurveTo(m, m, m, m - h);
    g.quadraticCurveTo(m, m, m + w, m);
    g.quadraticCurveTo(m, m, m, m + h);
    g.quadraticCurveTo(m, m, m - w, m);
    g.fill();
  };
  flare(m, m);
  flare(m * 0.45, m * 0.45);
  const core = g.createRadialGradient(m, m, 0, m, m, m * 0.22);
  core.addColorStop(0, 'rgba(255,255,255,1)');
  core.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = core;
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

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

/** One mote as the Motes switch draws it, at screen (x, y), `k` its pool slot, `a` its opacity. */
function drawMote(k: number, x: number, y: number, half: number, a: number, ph: number, clock: number, tint: number, still: boolean): void {
  let dot = moteDots[k];
  let glow = moteGlows[k];
  if (!dot || !glow) {
    dot = new Sprite({ texture: T['moteDot']!, anchor: 0.5 });
    glow = new Sprite({ texture: T['moteGlow']!, anchor: 0.5 });
    moteDots.push(dot);
    moteGlows.push(glow);
    moteLayer.addChild(dot);
    moteGlowLayer.addChild(glow);
  }
  dot.visible = glow.visible = true;
  dot.tint = glow.tint = tint;
  dot.rotation = 0;
  if (P.mote === 'seed') {
    const tw = still ? 0.85 : 0.72 + 0.28 * Math.sin(clock * 1.7 + ph * 5);
    dot.texture = T['moteDot']!;
    dot.position.set(x, y);
    dot.width = dot.height = half * 2;
    dot.alpha = Math.min(1, a * tw);
    glow.texture = T['moteGlow']!;
    glow.position.set(x, y);
    glow.width = glow.height = half * 8;
    glow.alpha = a * 0.45 * tw;
  } else if (P.mote === 'ember') {
    const br = still ? 1 : 1 + 0.16 * Math.sin(clock * 1.1 + ph * 5);
    dot.texture = T['moteDot']!;
    dot.position.set(x, y);
    dot.width = dot.height = half * 1.3;
    dot.alpha = Math.min(1, a * 0.95);
    glow.texture = T['moteGlow']!;
    glow.tint = mix(rgbOf(tint), MOTE_GOLD, 0.45);
    glow.position.set(x, y);
    glow.width = glow.height = half * 10 * br;
    glow.alpha = Math.min(1, a * 0.55 * br);
  } else {
    // Star: turns slowly and now and then flares.
    const flare = still ? 0 : Math.max(0, Math.sin(clock * 0.7 + ph * 9)) ** 12;
    dot.texture = T['moteStar']!;
    dot.position.set(x, y);
    dot.rotation = still ? 0.3 : ph + clock * 0.25;
    dot.width = dot.height = half * (5 + 4 * flare);
    dot.alpha = Math.min(1, a * (0.8 + 0.2 * flare));
    glow.texture = T['moteGlow']!;
    glow.position.set(x, y);
    glow.width = glow.height = half * 4;
    glow.alpha = a * (0.18 + 0.3 * flare);
  }
}

function render(alpha: number, seconds: number, clock: number): void {
  const zoom = P.zoom;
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

  const ox = -((camX * STAR_PARALLAX) % STAR_TILE);
  const oy = -((camY * STAR_PARALLAX) % STAR_TILE);
  starLayer.position.set(ox > 0 ? ox - STAR_TILE : ox, oy > 0 ? oy - STAR_TILE : oy);

  // The lit zone's Wash (PH2.4).
  wash.position.set(sx(zone.x), sy(zone.y));
  wash.width = wash.height = zone.r * zoom * ZONE_WASH_ACROSS;
  wash.alpha = ZONE_WASH_ALPHA;

  // Planets, as the game draws them, the hearth's Glow included.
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
  const breathe = 1 + HEARTH_BREATHE * (still ? 0 : Math.sin(clock * HEARTH_BREATHE_PACE));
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
      aura.alpha = Math.min(1, HEARTH_AURA_ALPHA * breathe);
      const core = pooled(T['hearthCore']!);
      core.blendMode = 'add';
      core.position.set(x, y);
      core.width = core.height = r * HEARTH_CORE_ACROSS * breathe;
      core.alpha = HEARTH_CORE_ALPHA;
    }
    const isHearth = lookOf === HEARTH_LOOK;
    const c = colours[lookOf] ?? PLANET_HUES[0];
    outlines.circle(x, y, r).stroke({ width: isHearth ? 1.6 : 1.2, color: hex(c), alpha: isHearth ? 0.85 : OUTLINE_ALPHA });
  }
  for (let k = used; k < planetSprites.length; k++) planetSprites[k]!.visible = false;

  // Loose motes.
  const tint = hex(moteRgb());
  const mHalf = MOTE_HALF * Math.max(zoom, MOTE_ZOOM_FLOOR) * P.size;
  let mk = 0;
  trails.clear();
  const margin = 30;
  for (const m of motes) {
    if (m.state === 2) continue;
    let wx = m.x;
    let wy = m.y;
    let aa = P.alpha * m.fade;
    let half = mHalf;
    if (m.state === 1) {
      // Being gathered: Absorb into its spark, or To you.
      const life = P.gather === 'toyou' ? TOYOU_SECONDS : ABSORB_SECONDS;
      m.t += seconds / life;
      const tx = lerpX(m.to);
      const ty = lerpY(m.to);
      const e = m.t >= 1 ? 1 : 1 - (1 - m.t) ** 2;
      const dx = tx - m.sx;
      const dy = ty - m.sy;
      const side = P.gather === 'toyou' ? m.bend * Math.sin(Math.PI * e) : 0;
      wx = m.sx + dx * e - dy * side;
      wy = m.sy + dy * e + dx * side;
      if (P.gather === 'toyou') {
        // A short fading tail behind it.
        const e0 = Math.max(0, e - 0.18);
        const side0 = m.bend * Math.sin(Math.PI * e0);
        trails
          .moveTo(sx(m.sx + dx * e0 - dy * side0), sy(m.sy + dy * e0 + dx * side0))
          .lineTo(sx(wx), sy(wy))
          .stroke({ width: Math.max(1, mHalf * 0.7), color: tint, alpha: 0.5 * P.alpha, cap: 'round' });
      } else {
        half = mHalf * (1 - 0.5 * e);
      }
      if (m.t >= 1) {
        if (P.gather === 'toyou') youFlash = Math.min(1, youFlash + 0.35);
        else flash[m.to] = 1;
        done(m);
        continue;
      }
    }
    const x = sx(wx);
    const y = sy(wy);
    if (x < -margin || x > W + margin || y < -margin || y > H + margin) continue;
    drawMote(mk++, x, y, half, aa, m.ph, clock, tint, still);
  }

  // Pop rings.
  for (let k = rings.length - 1; k >= 0; k--) {
    const r = rings[k]!;
    r.t += seconds / POP_SECONDS;
    if (r.t >= 1) {
      rings.splice(k, 1);
      continue;
    }
    const rr = (3 + 14 * (1 - (1 - r.t) ** 2)) * Math.max(zoom, MOTE_ZOOM_FLOOR) * P.size;
    trails.circle(sx(r.x), sy(r.y), rr).stroke({ width: 1.3, color: mix(SPARK_GOLD, ORBIT_WHITE, 0.5), alpha: 0.75 * (1 - r.t) });
  }

  // The flock, as the game draws it, with Glimmer while its light rises (PH2.4).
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

  for (let i = 0; i < n; i++) {
    const target = clamp01((a.light[i] ?? 100) / 100);
    const was = shown[i] ?? 1;
    const lit = was + (target - was) * lightEase;
    shown[i] = lit;
    const rising = target - lit > GLIMMER_RISE;
    const g0 = glim[i] ?? 0;
    glim[i] = rising ? Math.min(1, g0 + seconds * GLIMMER_IN) : Math.max(0, g0 - seconds * GLIMMER_OUT);
    flash[i] = Math.max(0, (flash[i] ?? 0) - seconds * 3.5);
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
    const streak = 1 + Math.min(ORBIT_STREAK_CAP, (ORBIT_STREAK_OWN * speed + ORBIT_STREAK_AGAINST * against) / ORBIT_STREAK_PER);
    const packed = (crowd[i] ?? 0) + ((a.density[i] ?? 0) - (crowd[i] ?? 0)) * densityEase;
    crowd[i] = packed;
    const worldSize = size / Math.max(zoom, 1e-3);
    const dim = 1 / (1 + ORBIT_CROWD * packed * worldSize * worldSize);
    const ratio = meanDensity > 0 ? packed / meanDensity : 1;
    const bright = (ORBIT_FAR_LIGHT + ORBIT_NEAR_LIGHT * near) * dim * (ORBIT_DENSE_BASE + ORBIT_DENSE_PER * Math.min(ORBIT_DENSE_CAP, ratio));
    const gl = glim[i] ?? 0;
    const tw = gl > 0 ? gl * (still ? GLIMMER_STEADY : 0.5 + 0.5 * Math.sin(clock * GLIMMER_PACE * Math.PI * 2 + (phase[i] ?? 0) * 6.28)) : 0;
    const fl = flash[i] ?? 0;
    const white =
      Math.min(1, ORBIT_WHITE_NEAR * near * near + ORBIT_WHITE_DENSE * Math.min(ORBIT_WHITE_CAP, Math.max(0, ratio - 1))) * lit +
      GLIMMER_WHITE * tw +
      0.7 * fl;
    const rushing = clamp01((speed - safe) / Math.max(1, top - safe));
    let tnt = mix(SPARK_GOLD, ORBIT_WHITE, Math.min(1, white));
    if (rushing > 0) tnt = mix(rgbOf(tnt), RUSH_AMBER, rushing * SHARP_RUSH_WARM);
    const r = Math.max(SHARP_CORE_MIN, size * SHARP_CORE * (1 + SHARP_NEAR_BIG * (near - 0.5) * 2)) * sizeBy * (1 + 0.5 * fl);
    const along = 1 + (streak - 1) * SHARP_STREAK;
    const heading = a.heading[i] ?? 0;
    dot.tint = tnt;
    dot.position.set(x, y);
    dot.rotation = heading;
    dot.width = r * 2 * along;
    dot.height = r * 2;
    dot.alpha = Math.min(1, SHARP_OPACITY * dimBy * (1 + GLIMMER_DOT * tw + 0.6 * fl));
    glow.tint = tnt;
    glow.position.set(x, y);
    glow.rotation = heading;
    glow.width = size * SHARP_GLOW * 2 * Math.sqrt(along) * sizeBy * (1 + 0.6 * fl);
    glow.height = size * SHARP_GLOW * 2 * sizeBy * (1 + 0.6 * fl);
    glow.alpha = Math.min(1, bright * SHARP_GLOW_ALPHA * (lit + GLIMMER_GLOW * tw) + 0.5 * fl);
    glow.visible = glow.alpha > 0.003;
  }

  // Your spark, as the game draws it.
  const youLit = clamp01(shown[li] ?? 1);
  const lx = sx(lerpX(li));
  const ly = sy(lerpY(li));
  const scale = Math.max(zoom, LEADER_MIN_SCALE) * (shrinkTo + (1 - shrinkTo) * youLit);
  const yt = glim[li] ?? 0;
  youFlash = Math.max(0, youFlash - seconds * 1.8);
  leaderGlow.position.set(lx, ly);
  leaderGlow.width = leaderGlow.height = LEADER_HALF * 2 * scale * (1 + 0.25 * youFlash);
  leaderGlow.alpha = Math.min(1, LEADER_ALPHA * (LEADER_GLOW_FLOOR + (1 - LEADER_GLOW_FLOOR) * youLit) * (1 + LEADER_GLIMMER * yt + 0.4 * youFlash));
  leaderCore.position.set(lx, ly);
  leaderCore.width = leaderCore.height = CORE_HALF * 2 * scale;
  leaderCore.alpha = CORE_ALPHA * (dimTo + (1 - dimTo) * youLit);

  // The pool, as the Pool switch shows it.
  poolShown += (pool - poolShown) * Math.min(1, seconds * 3);
  const fill = clamp01(poolShown / P.full);
  halo.visible = P.pool === 'halo' && poolShown > 1;
  if (halo.visible) {
    const base = LEADER_HALF * Math.max(zoom, LEADER_MIN_SCALE);
    halo.position.set(lx, ly);
    halo.width = halo.height = base * 2 * (1.4 + 2.2 * Math.sqrt(fill));
    halo.alpha = Math.min(1, 0.1 + 0.35 * Math.sqrt(fill) + 0.15 * youFlash);
    halo.tint = mix(moteRgb(), LEADER_GOLD, 0.4);
  }
  const showOrbit = P.pool === 'orbit' && poolShown > 1;
  const count = showOrbit ? Math.max(1, Math.round(ORBIT_MOTES * fill)) : 0;
  const orbitR = LEADER_HALF * Math.max(zoom, LEADER_MIN_SCALE) * 0.95;
  for (let k = 0; k < ORBIT_MOTES; k++) {
    let s = orbitDots[k];
    if (!s) {
      s = new Sprite({ texture: T['moteDot']!, anchor: 0.5 });
      orbitDots.push(s);
      poolLayer.addChild(s);
    }
    s.visible = k < count;
    if (!s.visible) continue;
    const ang = (k / count) * Math.PI * 2 + (still ? 0 : clock * 0.45) + k * 0.37;
    const wob = still ? 1 : 1 + 0.12 * Math.sin(clock * 0.9 + k * 1.7);
    const rr = orbitR * (1.25 + 0.35 * ((k * 0.618) % 1)) * wob;
    s.tint = tint;
    s.position.set(lx + Math.cos(ang) * rr, ly + Math.sin(ang) * rr * 0.92);
    s.width = s.height = Math.max(3.5, mHalf * 1.7);
    s.alpha = Math.min(1, P.alpha * (0.75 + 0.25 * Math.sin(clock * 1.3 + k)));
  }
  hud.clear();
  cornerGlow.visible = P.pool === 'corner';
  if (P.pool === 'corner') {
    const cx = 34;
    const cy = 96;
    const cr = 12;
    hud.circle(cx, cy, cr).stroke({ width: 1.2, color: mix(moteRgb(), [255, 255, 255], 0.2), alpha: 0.55 });
    if (poolShown > 1) hud.circle(cx, cy, Math.max(1.5, cr * 0.8 * Math.sqrt(fill))).fill({ color: tint, alpha: 0.5 });
    cornerGlow.position.set(cx, cy);
    cornerGlow.width = cornerGlow.height = cr * 2 * (1.6 + 2 * fill);
    cornerGlow.alpha = poolShown > 1 ? 0.08 + 0.22 * fill + 0.2 * youFlash : 0;
    cornerGlow.tint = tint;
  }
  for (let k = mk; k < moteDots.length; k++) moteDots[k]!.visible = moteGlows[k]!.visible = false;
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
    const a = sim.queries.getSparkArrays();
    const cnt = sim.queries.getSparkCount();
    let sum = 0;
    let alive = 0;
    missing = 0;
    for (let i = 0; i < cnt; i++) {
      if (a.group[i] === GONE) continue;
      const l = a.light[i] ?? 100;
      sum += l;
      alive++;
      if (l < 99.5) missing += 100 - l;
    }
    meanLight = alive > 0 ? sum / alive : 100;
    $('leg').textContent = pilot.text;
    $('pool').textContent = Math.round(pool).toLocaleString('en');
    $('mean').textContent = `${Math.round(meanLight)}%`;
    $('fps').textContent = String(Math.round(frames / (0.25 - chipT)));
    $('heal').classList.toggle('on', P.spend === 'button' && pool >= 1 && missing > 0.5 && pourT <= 0);
    frames = 0;
    chipT = 0.25;
  }
  requestAnimationFrame(frame);
}

const SLIDERS = ['worth', 'drift', 'reach', 'full', 'autoRate', 'size', 'alpha', 'warm', 'zoom', 'sparks'] as const;
type SliderKey = (typeof SLIDERS)[number];
const SLIDER_ID: Record<SliderKey, string> = {
  worth: 'worth',
  drift: 'drift',
  reach: 'reach',
  full: 'full',
  autoRate: 'auto',
  size: 'size',
  alpha: 'alpha',
  warm: 'warm',
  zoom: 'zoom',
  sparks: 'sparks',
};
function fmt(k: SliderKey, v: number): string {
  if (k === 'worth' || k === 'full') return `${v.toLocaleString('en')} light`;
  if (k === 'drift') return `${v} motes`;
  if (k === 'reach') return `${v} px`;
  if (k === 'autoRate') return `${v}/s`;
  if (k === 'alpha' || k === 'warm') return `${Math.round(v * 100)}%`;
  if (k === 'sparks') return String(v);
  return `${v.toFixed(2).replace(/0$/, '')}×`;
}
function syncUI(): void {
  for (const attr of ['mote', 'gather', 'pool', 'spend'] as const)
    for (const b of document.querySelectorAll<HTMLButtonElement>(`[data-${attr}]`))
      b.setAttribute('aria-pressed', String(b.dataset[attr] === P[attr]));
  for (const k of SLIDERS) {
    ($('s-' + SLIDER_ID[k]) as HTMLInputElement).value = String(P[k]);
    $('o-' + SLIDER_ID[k]).textContent = fmt(k, P[k]);
  }
  $('autop').setAttribute('aria-pressed', String(P.auto));
  $('autop').textContent = P.auto ? 'Autopilot' : 'You steer';
  $('note-mote').textContent = MOTES[P.mote].note;
  $('note-gather').textContent = GATHERS[P.gather].note;
  $('note-pool').textContent = POOLS[P.pool].note;
  $('note-spend').textContent = SPENDS[P.spend].note;
  $('sub').textContent = `Mockup UI-014 rev 1 · ${MOTES[P.mote].name} · ${GATHERS[P.gather].name} · ${POOLS[P.pool].name} · ${SPENDS[P.spend].name}`;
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
  [...PLANET_HUES, START_PLANET_HUE, HEARTH_HUE].forEach((hue, k) => (planetTex['planet' + k] = planetTexture(hue)));
  T = {
    glow: softGlowTexture(),
    dot: sparkDotTexture(SHARP_EDGE),
    star: dotTexture(),
    halo: haloTexture(HALO_LILAC),
    startGlow: glowTexture(LEADER_GOLD),
    hearthAura: glowTexture(HEARTH_HUE),
    hearthCore: glowTexture(LEADER_GOLD),
    moteDot: sparkDotTexture(0.8),
    moteGlow: softGlowTexture(),
    moteStar: starMoteTexture(),
    ...planetTex,
  };
  wash = new Sprite({ texture: poolTexture(), anchor: 0.5, tint: hex(ZONE_WARM) });
  zoneLayer.addChild(wash);
  halo = new Sprite({ texture: glowTexture(CORE_WHITE), anchor: 0.5 });
  poolLayer.addChild(halo);
  cornerGlow = new Sprite({ texture: softGlowTexture(), anchor: 0.5 });
  hudGlow.addChild(cornerGlow);
  leaderGlow = new Sprite({ texture: glowTexture(LEADER_GOLD), anchor: 0.5, alpha: LEADER_ALPHA });
  leaderCore = new Sprite({ texture: glowTexture(CORE_WHITE), anchor: 0.5, alpha: CORE_ALPHA });
  leaderLayer.addChild(leaderGlow, leaderCore);
  layoutStars();
  const dock = $('dock');
  const fitDock = () => document.documentElement.style.setProperty('--dock', `${dock.offsetHeight}px`);
  fitDock();
  addEventListener('resize', () => {
    W = host.clientWidth;
    H = host.clientHeight;
    renderer.resize(W, H, Math.min(2, devicePixelRatio || 1));
    layoutStars();
    fitDock();
  });

  for (const attr of ['mote', 'gather', 'pool', 'spend'] as const) {
    for (const b of document.querySelectorAll<HTMLButtonElement>(`[data-${attr}]`)) {
      b.addEventListener('click', () => {
        (P as Record<string, unknown>)[attr] = b.dataset[attr];
        save();
        syncUI();
      });
    }
  }
  for (const k of SLIDERS) {
    const el = $('s-' + SLIDER_ID[k]) as HTMLInputElement;
    el.addEventListener('input', () => {
      P[k] = Number(el.value);
      $('o-' + SLIDER_ID[k]).textContent = fmt(k, P[k]);
      save();
    });
    if (k === 'sparks') el.addEventListener('change', () => build());
  }
  $('heal').addEventListener('click', () => {
    pour();
    say('The dimmest sparks grow back first');
  });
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
  $('autop').addEventListener('click', () => {
    P.auto = !P.auto;
    save();
    pilot.tx = L.x;
    pilot.ty = L.y;
    if (P.auto) pilot.reset();
    else say('Tap where your spark should go: fly through the drifts');
    syncUI();
  });
  $('slow').addEventListener('click', () => {
    slow = !slow;
    $('slow').setAttribute('aria-pressed', String(slow));
  });
  $('reset').addEventListener('click', () => {
    P = { ...DEF, mote: P.mote, gather: P.gather, pool: P.pool, spend: P.spend, auto: P.auto };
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
  say('The flock flies through drifts of loose light and gathers them');
  requestAnimationFrame((t) => {
    last = t;
    frame(t);
  });
}
void main();
