/**
 * Mockup UI-008: sparks going round planets. Runs the game's real simulation (src/sim) with the
 * planet rule swapped: Now (the game today) and Flow (water round a rock, or people round a
 * pillar: how early it bends is a slider). An autopilot flies the same course for each: past a
 * planet, round one, and a Send past one, so the two can be compared. Built into one page by build.mjs.
 */
import { createTuning, type Tuning } from '../../src/config/tuning';
import { setTuningValue } from '../../src/config/tuning-paths';
import { createLeaderSummary, createSim, EventType, type Sim } from '../../src/sim';
import { gameSystems } from '../../src/sim/pipeline';
import { createAvoidance } from '../../src/sim/avoidance/system';
import { lookAheadModel } from '../../src/sim/avoidance/look-ahead';
import { createSteering } from '../../src/sim/steering/system';
import { createRockList, routeAround, type RockList } from '../../src/sim/rocks';
import { createOrbitModel } from './orbit-variant';
import { FLOW, flowAvoidance } from './flow';

type Mode = 'now' | 'flow';
const $ = (id: string) => document.getElementById(id) as HTMLElement;
const HZ = 120;
const DT = 1 / HZ;
const SEED = 20261215;

const DEF = {
  mode: 'flow' as Mode,
  speed: 250,
  gap: 16,
  sparks: 1000,
  band: 20,
  zoom: 0.55,
  auto: true,
  held: true,
  ring: true,
};
let P = { ...DEF };
try {
  const saved = JSON.parse(localStorage.getItem('ui008') ?? 'null') as Partial<typeof DEF> | null;
  if (saved) P = { ...DEF, ...saved };
  if (P.mode !== 'now' && P.mode !== 'flow') P.mode = 'flow';
} catch {
  /* no storage */
}
const save = () => {
  try {
    localStorage.setItem('ui008', JSON.stringify(P));
  } catch {
    /* no storage */
  }
};

/* ============ the sim ============ */
let tuning: Tuning;
let sim: Sim;
let contacts: ReturnType<Sim['createEventReader']>;
const L = createLeaderSummary();
const rocks: RockList = createRockList();
let simTime = 0;
const bumpLog: number[] = [];

function build(): void {
  FLOW.mode = P.mode;
  FLOW.band = P.band;
  tuning = createTuning();
  setTuningValue(tuning, 'field.startPlanetRadius', 0);
  const avoidance = createAvoidance(P.mode === 'now' ? lookAheadModel : flowAvoidance);
  const steering = createSteering(createOrbitModel());
  sim = createSim({ tuning, sparks: P.sparks, seed: SEED, systems: gameSystems({ avoidance, steering }) });
  contacts = sim.createEventReader([EventType.Contact]);
  simTime = 0;
  bumpLog.length = 0;
  pilot.reset();
  camX = 0;
  camY = 0;
}

/* ============ the autopilot ============ */
type Leg = 'pass' | 'circle' | 'send';
const LEGS: Leg[] = ['pass', 'circle', 'pass', 'send'];
const pilot = {
  leg: 'pass' as Leg | 'pick' | 'coast' | 'you',
  n: 0,
  rock: -1,
  cx: 0,
  cy: 0,
  r: 0,
  ax: 0,
  ay: 0,
  dirX: 1,
  dirY: 0,
  side: 1,
  timer: 0,
  turned: 0,
  lastAng: 0,
  orbiting: false,
  visited: new Set<number>(),
  vx: 0,
  vy: 0,
  // where you sent it (You steer)
  tx: 0,
  ty: 0,
  reset() {
    this.leg = P.auto ? 'pick' : 'you';
    this.n = 0;
    this.visited.clear();
    this.vx = 0;
    this.vy = 0;
    this.timer = 1.2;
    this.tx = 0;
    this.ty = 0;
    this.orbiting = false;
  },
};
const way = { x: 0, y: 0 };
let pending: Parameters<Sim['step']>[0] = undefined;
let legText = '';

function nearestPlanet(x: number, y: number): number {
  let best = -1;
  let bd = Infinity;
  for (let k = 0; k < rocks.count; k++) {
    const d = Math.hypot((rocks.x[k] ?? 0) - x, (rocks.y[k] ?? 0) - y) - (rocks.r[k] ?? 0);
    if (d < bd) {
      bd = d;
      best = k;
    }
  }
  return best;
}

function setPlanet(k: number): void {
  pilot.rock = rocks.id[k] ?? -1;
  pilot.cx = rocks.x[k] ?? 0;
  pilot.cy = rocks.y[k] ?? 0;
  pilot.r = rocks.r[k] ?? 0;
}

/** The leader's wanted velocity this step, or null to leave it to the game (Send). */
function drive(dt: number): { x: number; y: number } | null {
  const lx = L.x;
  const ly = L.y;
  const want = { x: 0, y: 0 };
  const toward = (tx: number, ty: number, speed: number, margin: number) => {
    routeAround(lx, ly, tx, ty, rocks, margin, way);
    const dx = way.x - lx;
    const dy = way.y - ly;
    const d = Math.hypot(dx, dy) || 1;
    const dist = Math.hypot(tx - lx, ty - ly);
    const s = Math.min(speed, Math.sqrt(2 * 160 * Math.max(0, dist - 2)));
    want.x = (dx / d) * s;
    want.y = (dy / d) * s;
  };
  const circle = (speed: number) => {
    const dx = lx - pilot.cx;
    const dy = ly - pilot.cy;
    const d = Math.hypot(dx, dy) || 1;
    const R = pilot.r + 30;
    const k = (R - d) * 2.5;
    want.x = (-dy / d) * speed * pilot.side + (dx / d) * k;
    want.y = (dx / d) * speed * pilot.side + (dy / d) * k;
    const ang = Math.atan2(dy, dx);
    let da = ang - pilot.lastAng;
    if (da > Math.PI) da -= Math.PI * 2;
    if (da < -Math.PI) da += Math.PI * 2;
    pilot.turned += Math.abs(da);
    pilot.lastAng = ang;
  };

  if (pilot.leg === 'you') {
    const near = nearestPlanet(lx, ly);
    const dist = Math.hypot(pilot.tx - lx, pilot.ty - ly);
    if (dist > 6) {
      pilot.orbiting = false;
      toward(pilot.tx, pilot.ty, P.speed, 14);
      legText = 'Going where you tapped';
    } else if (near >= 0 && !pilot.orbiting) {
      const d = Math.hypot((rocks.x[near] ?? 0) - lx, (rocks.y[near] ?? 0) - ly) - (rocks.r[near] ?? 0);
      if (d < 70) {
        setPlanet(near);
        pilot.orbiting = true;
        const dx = lx - pilot.cx;
        const dy = ly - pilot.cy;
        pilot.lastAng = Math.atan2(dy, dx);
        pilot.side = 1;
      }
    }
    if (pilot.orbiting) {
      circle(75);
      legText = 'Circling a planet';
    } else if (dist <= 6) legText = 'At rest';
    return want;
  }

  if (pilot.leg === 'pick') {
    pilot.timer -= dt;
    // Keep drifting the way it was going while it picks.
    const sp = Math.hypot(pilot.vx, pilot.vy);
    const hx = sp > 1 ? pilot.vx / sp : 1;
    const hy = sp > 1 ? pilot.vy / sp : 0;
    want.x = hx * Math.min(sp, P.speed);
    want.y = hy * Math.min(sp, P.speed);
    if (pilot.timer > 0) return want;
    let best = -1;
    let score = Infinity;
    for (let k = 0; k < rocks.count; k++) {
      if (pilot.visited.has(rocks.id[k] ?? -1)) continue;
      const dx = (rocks.x[k] ?? 0) - lx;
      const dy = (rocks.y[k] ?? 0) - ly;
      const d = Math.hypot(dx, dy);
      if (d < 380 + (rocks.r[k] ?? 0) || d > 1100) continue;
      const ahead = (dx * hx + dy * hy) / d;
      // Only planets well ahead, so the turns stay gentle and the plume stays formed.
      if (ahead < 0.75) continue;
      const s = d * (2.2 - ahead);
      if (s < score) {
        score = s;
        best = k;
      }
    }
    if (best < 0) return want;
    setPlanet(best);
    pilot.visited.add(pilot.rock);
    const leg = LEGS[pilot.n++ % LEGS.length] ?? 'pass';
    const dx = pilot.cx - lx;
    const dy = pilot.cy - ly;
    const d = Math.hypot(dx, dy);
    pilot.dirX = dx / d;
    pilot.dirY = dy / d;
    pilot.side = pilot.n % 3 === 0 ? -1 : 1;
    pilot.leg = leg;
    pilot.turned = 0;
    pilot.orbiting = false;
    if (leg === 'pass') {
      // Just beside it: half the flock has to go round.
      const off = pilot.r + P.gap;
      pilot.ax = pilot.cx - pilot.dirY * off * pilot.side;
      pilot.ay = pilot.cy + pilot.dirX * off * pilot.side;
    } else if (leg === 'send') {
      const far = pilot.r + 170;
      pilot.ax = pilot.cx + pilot.dirX * far;
      pilot.ay = pilot.cy + pilot.dirY * far;
      const tick = sim.queries.getTick();
      pending = [
        { t: 'mode', tick, mode: 'send' },
        { t: 'send', tick, x: pilot.ax, y: pilot.ay },
      ];
      pilot.timer = 0;
    }
    return want;
  }

  if (pilot.leg === 'pass') {
    legText = 'Flying just past a planet';
    const ex = pilot.ax - lx;
    const ey = pilot.ay - ly;
    if (ex * pilot.dirX + ey * pilot.dirY < 0) {
      pilot.leg = 'coast';
      pilot.timer = 1.6;
    } else {
      // Aim a little beyond the point, along the way in, so it flies straight past.
      toward(pilot.ax + pilot.dirX * 400, pilot.ay + pilot.dirY * 400, P.speed, P.gap - 4);
      // Within reach, head for the point itself.
      if (Math.hypot(ex, ey) < 300) {
        const d = Math.hypot(ex, ey) || 1;
        want.x = (ex / d) * P.speed * 0.7 + pilot.dirX * P.speed * 0.3;
        want.y = (ey / d) * P.speed * 0.7 + pilot.dirY * P.speed * 0.3;
        const m = Math.hypot(want.x, want.y);
        want.x *= P.speed / m;
        want.y *= P.speed / m;
      }
    }
    return want;
  }

  if (pilot.leg === 'coast') {
    legText = 'Flying on';
    const sp = Math.hypot(pilot.vx, pilot.vy) || 1;
    want.x = (pilot.vx / sp) * P.speed;
    want.y = (pilot.vy / sp) * P.speed;
    pilot.timer -= dt;
    if (pilot.timer <= 0) {
      pilot.leg = 'pick';
      pilot.timer = 0;
    }
    return want;
  }

  if (pilot.leg === 'circle') {
    const dx = lx - pilot.cx;
    const dy = ly - pilot.cy;
    const d = Math.hypot(dx, dy);
    if (!pilot.orbiting) {
      legText = 'Slowing to circle a planet';
      // Head for the near side of the orbit, slowing as it comes.
      const R = pilot.r + 30;
      const tx = pilot.cx - (pilot.dirY * pilot.side) * R;
      const ty = pilot.cy + (pilot.dirX * pilot.side) * R;
      toward(tx, ty, Math.max(80, Math.min(P.speed, (d - R) * 0.9)), 24);
      if (d < pilot.r + 60) {
        pilot.orbiting = true;
        pilot.lastAng = Math.atan2(dy, dx);
        pilot.turned = 0;
      }
      return want;
    }
    legText = 'Circling a planet';
    circle(75);
    if (pilot.turned > Math.PI * 2.6) {
      pilot.leg = 'coast';
      pilot.timer = 1.4;
    }
    return want;
  }

  // send: the game flies it
  legText = 'Sent past a planet (Send)';
  if (Math.hypot(pilot.ax - lx, pilot.ay - ly) < 40 && L.speed < 12) {
    pilot.timer += dt;
    if (pilot.timer > 2.5) {
      pending = [{ t: 'mode', tick: sim.queries.getTick(), mode: 'lead' }];
      pilot.leg = 'pick';
      pilot.timer = 0.6;
      pilot.vx = pilot.dirX * 40;
      pilot.vy = pilot.dirY * 40;
    }
  }
  return null;
}

function stepOnce(): void {
  sim.queries.getLeader(L);
  sim.queries.getRocks(L.x - 1400, L.y - 1400, L.x + 1400, L.y + 1400, 1, rocks);
  const want = drive(DT);
  if (want) {
    // Turn the leader towards what the pilot wants like a craft, not a cursor: at most 260 px/s²
    // sideways (so about 1 rad/s at 250 px/s), and speed changes at 180 px/s².
    const s0 = Math.hypot(pilot.vx, pilot.vy);
    const s1 = Math.hypot(want.x, want.y);
    if (s0 < 5) {
      const k = Math.min(1, 180 * DT / Math.max(1, s1));
      pilot.vx += (want.x - pilot.vx) * Math.max(k, 0.02);
      pilot.vy += (want.y - pilot.vy) * Math.max(k, 0.02);
    } else {
      let h = Math.atan2(pilot.vy, pilot.vx);
      const hw = s1 > 0.5 ? Math.atan2(want.y, want.x) : h;
      let dh = hw - h;
      if (dh > Math.PI) dh -= Math.PI * 2;
      if (dh < -Math.PI) dh += Math.PI * 2;
      const most = Math.min(2.5, 260 / s0) * DT;
      h += Math.max(-most, Math.min(most, dh));
      const sp = s0 + Math.max(-180 * DT, Math.min(180 * DT, s1 - s0));
      pilot.vx = Math.cos(h) * sp;
      pilot.vy = Math.sin(h) * sp;
    }
    const s = sim.queries.getSparkArrays();
    s.velX[L.index] = pilot.vx;
    s.velY[L.index] = pilot.vy;
  }
  const cmds = pending;
  pending = undefined;
  sim.step(cmds);
  if (!want) {
    sim.queries.getLeader(L);
    pilot.vx = L.velX;
    pilot.vy = L.velY;
  }
  simTime += DT;
  contacts.open();
  while (contacts.next()) bumpLog.push(simTime);
}

/* ============ drawing ============ */
const cv = $('cv') as HTMLCanvasElement;
const g = cv.getContext('2d') as CanvasRenderingContext2D;
let W = 0;
let H = 0;
let DPR = 1;
let camX = 0;
let camY = 0;
function resize(): void {
  DPR = Math.min(2, devicePixelRatio || 1);
  W = innerWidth;
  H = innerHeight;
  cv.width = Math.round(W * DPR);
  cv.height = Math.round(H * DPR);
}
function sprite(rgb: string, core: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const x = c.getContext('2d') as CanvasRenderingContext2D;
  const gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, core);
  gr.addColorStop(0.18, `rgba(${rgb},0.9)`);
  gr.addColorStop(0.45, `rgba(${rgb},0.22)`);
  gr.addColorStop(1, `rgba(${rgb},0)`);
  x.fillStyle = gr;
  x.fillRect(0, 0, 32, 32);
  return c;
}
const SPARK = sprite('255,236,200', '#fffaf0');
const HELD = sprite('255,120,70', '#ffd0b0');
const GOLD = sprite('255,206,120', '#fff3d6');
const HUES = ['120,110,200', '90,140,190', '170,110,170'];
const heldFlag = new Uint8Array(4001);
let heldCount = 0;

function measure(): void {
  const a = sim.queries.getSparkArrays();
  const n = sim.queries.getSparkCount();
  const ls = Math.max(40, L.speed);
  heldCount = 0;
  for (let i = 0; i < n; i++) {
    heldFlag[i] = 0;
    if (i === L.index) continue;
    const x = a.posX[i] ?? 0;
    const y = a.posY[i] ?? 0;
    for (let k = 0; k < rocks.count; k++) {
      const dx = x - (rocks.x[k] ?? 0);
      const dy = y - (rocks.y[k] ?? 0);
      const r = (rocks.r[k] ?? 0) + tuning.avoid.clearance + 4;
      if (dx > r || dx < -r || dy > r || dy < -r) continue;
      if (dx * dx + dy * dy > r * r) continue;
      const sp = Math.hypot(a.velX[i] ?? 0, a.velY[i] ?? 0);
      if (sp < 0.4 * ls) {
        heldFlag[i] = 1;
        heldCount++;
      }
      break;
    }
  }
}

function draw(): void {
  const s = P.zoom * Math.min(1.25, Math.max(0.75, Math.min(W, H) / 420));
  camX += (L.x - camX) * 0.12;
  camY += (L.y - camY) * 0.12;
  g.setTransform(DPR, 0, 0, DPR, 0, 0);
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = '#05060f';
  g.fillRect(0, 0, W, H);
  const ox = W / 2 - camX * s;
  const oy = H / 2 - camY * s;
  const clear = tuning.avoid.clearance;
  for (let k = 0; k < rocks.count; k++) {
    const x = (rocks.x[k] ?? 0) * s + ox;
    const y = (rocks.y[k] ?? 0) * s + oy;
    const r = (rocks.r[k] ?? 0) * s;
    if (x + r * 3 < 0 || x - r * 3 > W || y + r * 3 < 0 || y - r * 3 > H) continue;
    const hue = HUES[(rocks.look[k] ?? 0) % 3] ?? HUES[0];
    const halo = g.createRadialGradient(x, y, r, x, y, r * 2.6);
    halo.addColorStop(0, 'rgba(150,140,220,0.10)');
    halo.addColorStop(1, 'rgba(150,140,220,0)');
    g.fillStyle = halo;
    g.beginPath();
    g.arc(x, y, r * 2.6, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#05060f';
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
    const lit = g.createRadialGradient(x - r * 0.4, y - r * 0.45, r * 0.1, x, y, r);
    lit.addColorStop(0, `rgba(${hue},0.30)`);
    lit.addColorStop(0.55, `rgba(${hue},0.10)`);
    lit.addColorStop(1, 'rgba(4,5,12,1)');
    g.fillStyle = lit;
    g.fill();
    g.strokeStyle = `rgba(${hue},0.55)`;
    g.lineWidth = 1.2;
    g.stroke();
    if (P.ring) {
      g.setLineDash([3, 5]);
      g.strokeStyle = 'rgba(191,230,255,0.18)';
      g.beginPath();
      g.arc(x, y, r + clear * s, 0, Math.PI * 2);
      g.stroke();
      g.setLineDash([]);
    }
  }
  const a = sim.queries.getSparkArrays();
  const n = sim.queries.getSparkCount();
  g.globalCompositeOperation = 'lighter';
  const base = 9 * Math.max(0.7, s);
  for (let i = 0; i < n; i++) {
    if (i === L.index) continue;
    const x = (a.posX[i] ?? 0) * s + ox;
    const y = (a.posY[i] ?? 0) * s + oy;
    if (x < -20 || x > W + 20 || y < -20 || y > H + 20) continue;
    const z = a.depth[i] ?? 0;
    const sz = base * (0.8 + 0.3 * z);
    g.globalAlpha = 0.55 + 0.3 * z;
    g.drawImage(P.held && heldFlag[i] ? HELD : SPARK, x - sz / 2, y - sz / 2, sz, sz);
  }
  g.globalAlpha = 1;
  const lx = L.x * s + ox;
  const ly = L.y * s + oy;
  g.drawImage(GOLD, lx - base * 1.4, ly - base * 1.4, base * 2.8, base * 2.8);
  if (pilot.leg === 'send' || (pilot.leg === 'you' && Math.hypot(pilot.tx - L.x, pilot.ty - L.y) > 6)) {
    const tx = (pilot.leg === 'send' ? pilot.ax : pilot.tx) * s + ox;
    const ty = (pilot.leg === 'send' ? pilot.ay : pilot.ty) * s + oy;
    g.globalCompositeOperation = 'source-over';
    g.strokeStyle = 'rgba(255,216,154,0.55)';
    g.setLineDash([4, 6]);
    g.beginPath();
    g.moveTo(lx, ly);
    g.lineTo(tx, ty);
    g.stroke();
    g.setLineDash([]);
    g.beginPath();
    g.arc(tx, ty, 9, 0, Math.PI * 2);
    g.stroke();
  }
}

/* ============ loop and UI ============ */
let last = 0;
let acc = 0;
let chipT = 0;
let reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
function frame(now: number): void {
  const rdt = Math.min(0.1, (now - last) / 1000);
  last = now;
  acc += reduce ? rdt * 0.5 : rdt;
  let steps = 0;
  while (acc >= DT && steps < 5) {
    stepOnce();
    acc -= DT;
    steps++;
  }
  if (steps === 5) acc = 0;
  measure();
  draw();
  chipT -= rdt;
  if (chipT <= 0) {
    chipT = 0.25;
    while (bumpLog.length && (bumpLog[0] ?? 0) < simTime - 3) bumpLog.shift();
    $('bumps').textContent = String(Math.round(bumpLog.length / 3));
    $('held').textContent = String(heldCount);
    $('leg').textContent = legText;
  }
  requestAnimationFrame(frame);
}

const NOTES: Record<Mode, string> = {
  now: 'The game today: a spark turns away from the planet ahead and brakes a little, and its place in the flock is moved to the rim of any planet it falls inside, so sparks bunch against the rim.',
  flow: 'Water round a rock: near a planet, the part of a spark’s heading that goes into the planet bends along it instead, more the closer it is. Speed is kept. Places in the flock that fall inside a planet are spread out round it, not stacked on the rim.',
};
function syncUI(): void {
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-mode]'))
    b.setAttribute('aria-pressed', String(b.dataset['mode'] === P.mode));
  for (const k of ['speed', 'gap', 'sparks', 'band', 'zoom'] as const) {
    ($('s-' + k) as HTMLInputElement).value = String(P[k]);
    $('o-' + k).textContent = fmt(k, P[k]);
  }
  $('auto').setAttribute('aria-pressed', String(P.auto));
  $('auto').textContent = P.auto ? 'Autopilot' : 'You steer';
  $('heldT').setAttribute('aria-pressed', String(P.held));
  $('ringT').setAttribute('aria-pressed', String(P.ring));
  $('note').textContent = NOTES[P.mode];
  $('sub').textContent = `Mockup UI-008 · ${P.mode === 'now' ? 'Now' : 'Flow'}`;
}
function fmt(k: string, v: number): string {
  if (k === 'speed') return `${v} px/s`;
  if (k === 'gap') return `${v} px`;
  if (k === 'band') return v <= 10 ? `${v} px, hug` : v >= 80 ? `${v} px, wide` : `${v} px`;
  if (k === 'zoom') return `${v.toFixed(2)}×`;
  return String(v);
}
let hintT = 0;
function say(s: string): void {
  const h = $('hint');
  h.textContent = s;
  h.style.opacity = '1';
  clearTimeout(hintT);
  hintT = window.setTimeout(() => (h.style.opacity = '0'), 4500);
}
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-mode]')) {
  b.addEventListener('click', () => {
    P.mode = b.dataset['mode'] as Mode;
    save();
    build();
    syncUI();
    say('Same course again from the start');
  });
}
for (const k of ['speed', 'gap', 'sparks', 'band', 'zoom'] as const) {
  const el = $('s-' + k) as HTMLInputElement;
  el.addEventListener('input', () => {
    P[k] = Number(el.value);
    $('o-' + k).textContent = fmt(k, P[k]);
    FLOW.band = P.band;
      save();
  });
  if (k === 'sparks') el.addEventListener('change', () => build());
}
$('auto').addEventListener('click', () => {
  P.auto = !P.auto;
  save();
  pilot.reset();
  if (!P.auto) {
    pilot.tx = L.x;
    pilot.ty = L.y;
    pilot.vx = L.velX;
    pilot.vy = L.velY;
    pending = [{ t: 'mode', tick: sim.queries.getTick(), mode: 'lead' }];
    say('Tap where the flock should go; stop next to a planet to circle it');
  }
  syncUI();
});
$('heldT').addEventListener('click', () => {
  P.held = !P.held;
  save();
  syncUI();
});
$('ringT').addEventListener('click', () => {
  P.ring = !P.ring;
  save();
  syncUI();
});
$('reduce').addEventListener('click', () => {
  reduce = !reduce;
  $('reduce').setAttribute('aria-pressed', String(reduce));
});
$('reset').addEventListener('click', () => {
  P = { ...DEF, mode: P.mode };
  save();
  build();
  syncUI();
});
$('restart').addEventListener('click', () => {
  build();
  say('Same course again from the start');
});
const sheet = $('sheet');
const optB = $('opts');
optB.addEventListener('click', () => {
  const on = !sheet.classList.contains('on');
  sheet.classList.toggle('on', on);
  optB.setAttribute('aria-expanded', String(on));
});
cv.addEventListener('pointerdown', (e) => {
  if (sheet.classList.contains('on')) {
    sheet.classList.remove('on');
    optB.setAttribute('aria-expanded', 'false');
    return;
  }
  if (P.auto) {
    say('Switch Autopilot to You steer in More to tap where to go');
    return;
  }
  const s = P.zoom * Math.min(1.25, Math.max(0.75, Math.min(W, H) / 420));
  pilot.tx = camX + (e.clientX - W / 2) / s;
  pilot.ty = camY + (e.clientY - H / 2) / s;
  pilot.orbiting = false;
});
addEventListener('resize', resize);

resize();
build();
syncUI();
say('Orange sparks are held up by a planet. Switch Now and Flow to compare');
requestAnimationFrame((t) => {
  last = t;
  frame(t);
});
