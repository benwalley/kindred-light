/**
 * Mockup UI-010: how to stop in Lead, now that each swipe is a small kick (DEC-0080). Runs the
 * game's real simulation (src/sim: kicks, planets, orbits, the Orbits flock) and draws it with
 * PixiJS much as the game does (Sharp sparks, DEC-0075). Four ways to stop, behind one switch:
 *
 * - **Button:** a floating Stop button (UI-007's style) at the bottom right while you move;
 *   tap it and you brake to a stop. Its ring drains as you slow.
 * - **Swipe back:** a swipe against your travel past a second mark (1.6 × a full swipe) brakes
 *   to a stop; shorter, it is an ordinary kick back.
 * - **Hold:** hold a finger still and you brake while it is down; lift to coast.
 * - **Tap:** a single tap brakes to a stop.
 *
 * Braking slows the leader by `Brake` px/s² (60, Send's heavy rocket, DEC-0046), written into
 * the live state between steps, as a test helper does; a swipe cancels it. Built into one page
 * by build.mjs.
 */
import { autoDetectRenderer, Container, Graphics, Sprite, Texture, type Renderer } from 'pixi.js';
import { createTuning, type Tuning } from '../../src/config/tuning';
import { setTuningValue } from '../../src/config/tuning-paths';
import {
  createHeadingPath,
  createLeaderSummary,
  createSim,
  type Command,
  type Sim,
} from '../../src/sim';
import { createRockList } from '../../src/sim/rocks';
import {
  dotTexture,
  glowTexture,
  haloTexture,
  HALO_LILAC,
  planetTexture,
  PLANET_HUES,
  softGlowTexture,
  sparkDotTexture,

  LEADER_GOLD,
  CORE_WHITE,
  START_PLANET_HUE,
  STAR_TILE,
  STAR_TINT,
  starTile,
} from '../../src/render/textures';

type Way = 'button' | 'swipe' | 'hold' | 'tap';
const WAYS: Way[] = ['button', 'swipe', 'hold', 'tap'];
const $ = (id: string) => document.getElementById(id) as HTMLElement;
const SEED = 20261215;
const HZ = 120;
const DT = 1 / HZ;

/* The game's numbers (tuning.ts, play-scene.ts). */
const DEAD = 16;
const FULL = 150;
/** Swipe back: past this length against your travel, a swipe stops you. */
const STOP_LEN = FULL * 1.6;
/** Hold: still this long, then braking starts. */
const HOLD_AFTER = 0.25;
const TOP = 420;
const SAFE = 75;
const RING_R = 24;
const COOL = 0xbfe6ff;
const GOLD = 0xffd89a;
const AMBER = 0xffb070;
const INK = 0xe9e6f5;

const DEF = { way: 'button' as Way, kick: 2.1, brake: 60, zoom: 4.4, sparks: 100 };
let P = { ...DEF };
try {
  const saved = JSON.parse(localStorage.getItem('ui010') ?? 'null') as Partial<typeof DEF> | null;
  if (saved) P = { ...DEF, ...saved };
  if (!WAYS.includes(P.way)) P.way = 'button';
} catch {
  /* no storage */
}
const save = () => {
  try {
    localStorage.setItem('ui010', JSON.stringify(P));
  } catch {
    /* no storage */
  }
};

const NOTES: Record<Way, string> = {
  button:
    '<b>Button</b> (recommended): while you move, a <b>Stop</b> button floats at the bottom right, where Split and Merge float in Send (UI-007). Tap it and you brake to a stop; its ring drains as you slow, and it fades once you have stopped. A swipe while braking cancels it. Nothing to learn, and it can never happen by accident.',
  swipe:
    '<b>Swipe back</b>: swipe against your travel. Up to a full swipe it is an ordinary kick back; carry on past the full tick to the <b>stop mark</b> (1.6 × as long) and the thread turns blue: let go there and you brake to a stop. No button, but a long swipe, and only against your travel.',
  hold: '<b>Hold</b>: hold a finger still anywhere and you brake while it is down (the toast says so); lift it to coast at what speed is left. Fine control of how much you slow, but hidden until someone tells you.',
  tap: '<b>Tap</b>: a single tap brakes to a stop. Quickest, but taps happen by accident, and the first tap of a double tap (switch to Send) would start braking too (Send stops you anyway).',
};
const HINTS: Record<Way, string> = {
  button: 'Swipe to speed up · tap Stop to stop',
  swipe: 'Swipe to speed up · a long swipe back stops you',
  hold: 'Swipe to speed up · hold a finger still to brake',
  tap: 'Swipe to speed up · tap to stop',
};

/* ============ the simulation ============ */
let tuning: Tuning;
let sim: Sim;
const L = createLeaderSummary();
const path = createHeadingPath(4, HZ);
const rocks = createRockList();
let prevX = new Float32Array(0);
let prevY = new Float32Array(0);
let queued: Command[] = [];
/** Braking: none, to a stop, or while a finger is held. */
let brake: 'none' | 'stop' | 'held' = 'none';
let brakeFrom = 0;

function build(): void {
  tuning = createTuning();
  setTuningValue(tuning, 'lead.kick', P.kick);
  sim = createSim({ tuning, sparks: P.sparks, seed: SEED });
  const n = sim.queries.getSparkCount();
  prevX = new Float32Array(n);
  prevY = new Float32Array(n);
  capture();
  brake = 'none';
  makeSprites(n);
}
function capture(): void {
  const a = sim.queries.getSparkArrays();
  prevX.set(a.posX.subarray(0, prevX.length));
  prevY.set(a.posY.subarray(0, prevY.length));
}

function push(angle: number, strength: number, times = 1): void {
  for (let k = 0; k < times; k++) queued.push({ t: 'thrust', tick: 0, angle, strength });
  if (brake !== 'none') endBrake();
}

function startBrake(kind: 'stop' | 'held'): void {
  sim.queries.getLeader(L);
  if (L.speed < 0.3 && kind === 'stop') return;
  brake = kind;
  brakeFrom = Math.max(L.speed, 0.01);
}
function endBrake(): void {
  brake = 'none';
}

function stepOnce(): void {
  sim.queries.getLeader(L);
  if (brake !== 'none' && L.index >= 0) {
    const a = sim.queries.getSparkArrays();
    const s = L.speed;
    const next = Math.max(0, s - P.brake * DT);
    const k = s > 0 ? next / s : 0;
    a.velX[L.index] = L.velX * k;
    a.velY[L.index] = L.velY * k;
    if (next === 0 && brake === 'stop') {
      endBrake();
      say('Stopped');
    }
  }
  capture();
  const tick = sim.queries.getTick();
  sim.step(queued.map((c) => ({ ...c, tick })));
  queued = [];
}

/* ============ drawing ============ */
let renderer: Renderer;
const stage = new Container();
const starLayer = new Container();
const planetLayer = new Container();
const glowLayer = new Container({ blendMode: 'add' });
const coreLayer = new Container({ blendMode: 'add' });
const leaderLayer = new Container({ blendMode: 'add' });
const ui = new Graphics();
stage.addChild(starLayer, planetLayer, glowLayer, coreLayer, leaderLayer, ui);

let T: Record<string, Texture>;
let planetTex: Texture[] = [];
let glows: Sprite[] = [];
let cores: Sprite[] = [];
const bodies: Sprite[] = [];
const halos: Sprite[] = [];
let leaderGlow: Sprite;
let leaderCore: Sprite;
let W = 0;
let H = 0;

function makeSprites(n: number): void {
  for (const layer of [glowLayer, coreLayer]) for (const c of layer.removeChildren()) c.destroy();
  glows = [];
  cores = [];
  for (let i = 0; i < n; i++) {
    const g = new Sprite({ texture: T['glow']!, anchor: 0.5, tint: GOLD });
    const c = new Sprite({ texture: T['dot']!, anchor: 0.5, tint: GOLD });
    glowLayer.addChild(g);
    coreLayer.addChild(c);
    glows.push(g);
    cores.push(c);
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

const pooled = (list: Sprite[], layer: Container, k: number, tex: Texture): Sprite => {
  let s = list[k];
  if (!s) {
    s = new Sprite({ texture: tex, anchor: 0.5 });
    list[k] = s;
    layer.addChild(s);
  }
  s.texture = tex;
  s.visible = true;
  return s;
};

function draw(alpha: number, clock: number): void {
  const zoom = P.zoom;
  const a = sim.queries.getSparkArrays();
  const n = Math.min(sim.queries.getSparkCount(), cores.length);
  sim.queries.getLeader(L);
  const li = L.index;
  const lerpX = (i: number) => (prevX[i] ?? 0) + ((a.posX[i] ?? 0) - (prevX[i] ?? 0)) * alpha;
  const lerpY = (i: number) => (prevY[i] ?? 0) + ((a.posY[i] ?? 0) - (prevY[i] ?? 0)) * alpha;
  const camX = lerpX(li);
  const camY = lerpY(li);
  const sx = (x: number) => (x - camX) * zoom + W / 2;
  const sy = (y: number) => (y - camY) * zoom + H / 2;

  // Stars at half the camera's speed.
  const wrap = (v: number) => {
    const r = v % STAR_TILE;
    return r > 0 ? r - STAR_TILE : r;
  };
  starLayer.position.set(wrap(-camX * 0.5 * zoom), wrap(-camY * 0.5 * zoom));

  // Planets with their faint pull halo.
  const halfW = W / 2 / zoom;
  const halfH = H / 2 / zoom;
  sim.queries.getRocks(camX - halfW, camY - halfH, camX + halfW, camY + halfH, 1.6, rocks);
  for (const s of bodies) s.visible = false;
  for (const s of halos) s.visible = false;
  for (let k = 0; k < rocks.count; k++) {
    const x = sx(rocks.x[k] ?? 0);
    const y = sy(rocks.y[k] ?? 0);
    const r = (rocks.r[k] ?? 0) * zoom;
    const h = pooled(halos, planetLayer, k, T['halo']!);
    h.position.set(x, y);
    h.width = h.height = r * 2 * 2.6;
    h.alpha = 0.08 * Math.min(1, tuning.rock.pull);
    const b = pooled(bodies, planetLayer, k, planetTex[rocks.look[k] ?? 0] ?? T['halo']!);
    b.position.set(x, y);
    b.width = b.height = r * 2;
  }

  // Followers: Sharp (DEC-0075): a small dot with a short glow, nearer ones a little bigger.
  const half = 4.4 * 1.25 * Math.max(zoom, 0.59);
  for (let i = 0; i < n; i++) {
    const g = glows[i]!;
    const c = cores[i]!;
    if (i === li) {
      g.visible = c.visible = false;
      continue;
    }
    g.visible = c.visible = true;
    const near = 1 + 0.3 * (a.depth[i] ?? 0);
    const x = sx(lerpX(i));
    const y = sy(lerpY(i));
    c.position.set(x, y);
    c.width = c.height = Math.max(half * 0.3 * near, 0.9) * 2;
    c.alpha = 0.6 * (0.8 + 0.2 * near);
    g.position.set(x, y);
    g.width = g.height = half * 0.9 * near * 2;
    g.alpha = 0.32;
  }

  // Your leader.
  const lx = sx(camX);
  const ly = sy(camY);
  const scale = Math.max(zoom, 0.8);
  leaderGlow.position.set(lx, ly);
  leaderGlow.width = leaderGlow.height = 22 * 2 * scale;
  leaderGlow.alpha = 0.55;
  leaderCore.position.set(lx, ly);
  leaderCore.width = leaderCore.height = 8 * 2 * scale;
  leaderCore.alpha = 0.95;

  ui.clear();
  // The heading line: where you coast (the sim's own prediction).
  if (L.speed > 8) {
    sim.queries.headingPath(path);
    let last = -1e9;
    let run = 0;
    let px = camX;
    let py = camY;
    for (let k = 0; k < path.count; k++) {
      const x = path.x[k] ?? 0;
      const y = path.y[k] ?? 0;
      run += Math.hypot(x - px, y - py) * zoom;
      px = x;
      py = y;
      if (run - last >= 12) {
        last = run;
        ui.circle(sx(x), sy(y), 1.8).fill({ color: GOLD, alpha: 0.28 });
      }
    }
  }

  // The speed ring: cool to the safe speed, amber past it, a tick at the safe speed.
  const ringR = RING_R;
  const f = Math.min(1, L.speed / TOP);
  const fs = SAFE / TOP;
  const a0 = -Math.PI / 2;
  const at = (s: number) => a0 + Math.PI * 2 * s;
  ui.circle(lx, ly, ringR).stroke({ width: 7, color: 0x05060f, alpha: 0.55 });
  ui.circle(lx, ly, ringR).stroke({ width: 3, color: 0xffffff, alpha: 0.1 });
  if (f > 0.004) {
    ui.moveTo(lx + Math.cos(a0) * ringR, ly + Math.sin(a0) * ringR)
      .arc(lx, ly, ringR, a0, at(Math.min(f, fs)))
      .stroke({ width: 3, color: COOL, alpha: 0.7, cap: 'round' });
    if (f > fs) {
      ui.moveTo(lx + Math.cos(at(fs)) * ringR, ly + Math.sin(at(fs)) * ringR)
        .arc(lx, ly, ringR, at(fs), at(f))
        .stroke({ width: 3, color: AMBER, alpha: 0.95, cap: 'round' });
    }
  }
  const ta = at(fs);
  ui.moveTo(lx + Math.cos(ta) * (ringR - 6), ly + Math.sin(ta) * (ringR - 6))
    .lineTo(lx + Math.cos(ta) * (ringR + 6), ly + Math.sin(ta) * (ringR + 6))
    .stroke({ width: 1.5, color: INK, alpha: 0.8, cap: 'round' });

  // Braking: cool chevrons ahead of you, pushing against your travel.
  if (brake !== 'none' && L.speed > 0.2) {
    const h = Math.atan2(L.velY, L.velX);
    const ux = Math.cos(h);
    const uy = Math.sin(h);
    const nx = -uy;
    const ny = ux;
    const pulse = 0.55 + 0.45 * Math.sin(clock * 14);
    for (let k = 0; k < 2; k++) {
      const d = ringR + 9 + k * 7;
      const cx = lx + ux * d;
      const cy = ly + uy * d;
      ui.moveTo(cx + nx * 7 + ux * 4, cy + ny * 7 + uy * 4)
        .lineTo(cx, cy)
        .lineTo(cx - nx * 7 + ux * 4, cy - ny * 7 + uy * 4)
        .stroke({ width: 2, color: COOL, alpha: pulse * (k === 0 ? 0.9 : 0.5), cap: 'round', join: 'round' });
    }
  }

  // The swipe's gold thread with the full-length tick; Swipe back adds the stop mark.
  if (swipe && !pinch) {
    const dx = swipe.x - swipe.x0;
    const dy = swipe.y - swipe.y0;
    const l = Math.hypot(dx, dy);
    if (l >= DEAD) {
      const ux = dx / l;
      const uy = dy / l;
      const nx = -uy;
      const ny = ux;
      const back = P.way === 'swipe' && against(ux, uy);
      const stopping = back && l >= STOP_LEN;
      const col = stopping ? COOL : GOLD;
      ui.moveTo(swipe.x0, swipe.y0).lineTo(swipe.x, swipe.y).stroke({ width: 2.5, color: col, alpha: 0.85, cap: 'round' });
      const tick = (d: number, c: number, w: number) =>
        ui
          .moveTo(swipe!.x0 + ux * d + nx * w, swipe!.y0 + uy * d + ny * w)
          .lineTo(swipe!.x0 + ux * d - nx * w, swipe!.y0 + uy * d - ny * w)
          .stroke({ width: 2, color: c, alpha: 0.9, cap: 'round' });
      tick(FULL, col, 7);
      if (back) {
        if (!stopping) {
          for (let d = l + 6; d < STOP_LEN - 4; d += 11) {
            ui.moveTo(swipe.x0 + ux * d, swipe.y0 + uy * d)
              .lineTo(swipe.x0 + ux * Math.min(d + 5, STOP_LEN - 4), swipe.y0 + uy * Math.min(d + 5, STOP_LEN - 4))
              .stroke({ width: 2, color: COOL, alpha: 0.45, cap: 'round' });
          }
        }
        const mx = swipe.x0 + ux * STOP_LEN;
        const my = swipe.y0 + uy * STOP_LEN;
        ui.roundRect(mx - 7, my - 7, 14, 14, 3).fill({ color: COOL, alpha: stopping ? 0.95 : 0.5 });
      }
    }
  }
}

/* ============ input ============ */
interface Swipe {
  id: number;
  x0: number;
  y0: number;
  x: number;
  y: number;
  t0: number;
  moved: boolean;
}
let swipe: Swipe | undefined;
let pinch: { d0: number; z0: number } | undefined;
const ptrs = new Map<number, { x: number; y: number }>();

/** True if direction (ux, uy) points against the leader's travel (within about 45°). */
function against(ux: number, uy: number): boolean {
  sim.queries.getLeader(L);
  if (L.speed < 0.5) return false;
  return (ux * L.velX + uy * L.velY) / L.speed < -0.7;
}

function strengthOf(l: number): number {
  let s = Math.min(1, (l - DEAD) / (FULL - DEAD));
  s = s > 0.9 ? 1 : Math.max(s, 0.08);
  return s;
}

function down(e: PointerEvent): void {
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  closeSheet();
  if (ptrs.size === 2) {
    const [p, q] = [...ptrs.values()];
    pinch = { d0: Math.hypot(p!.x - q!.x, p!.y - q!.y), z0: P.zoom };
    swipe = undefined;
    if (brake === 'held') endBrake();
    return;
  }
  if (ptrs.size > 2 || pinch) return;
  swipe = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t0: performance.now(), moved: false };
}
function move(e: PointerEvent): void {
  const p = ptrs.get(e.pointerId);
  if (!p) return;
  p.x = e.clientX;
  p.y = e.clientY;
  if (pinch && ptrs.size >= 2) {
    const [a, b] = [...ptrs.values()];
    const d = Math.hypot(a!.x - b!.x, a!.y - b!.y);
    setZoom(pinch.z0 * (d / Math.max(1, pinch.d0)));
    return;
  }
  if (swipe && swipe.id === e.pointerId) {
    swipe.x = e.clientX;
    swipe.y = e.clientY;
    if (Math.hypot(swipe.x - swipe.x0, swipe.y - swipe.y0) >= DEAD) {
      swipe.moved = true;
      if (brake === 'held') {
        endBrake();
        toast('');
      }
    }
  }
}
function up(e: PointerEvent): void {
  if (!ptrs.has(e.pointerId)) return;
  ptrs.delete(e.pointerId);
  if (pinch) {
    if (ptrs.size === 0) pinch = undefined;
    return;
  }
  const s = swipe;
  if (!s || s.id !== e.pointerId) return;
  swipe = undefined;
  if (brake === 'held') {
    endBrake();
    toast('');
    return;
  }
  const dx = s.x - s.x0;
  const dy = s.y - s.y0;
  const l = Math.hypot(dx, dy);
  if (l < DEAD) {
    if (P.way === 'tap') startBrake('stop');
    return;
  }
  const ux = dx / l;
  const uy = dy / l;
  if (P.way === 'swipe' && l >= STOP_LEN && against(ux, uy)) {
    startBrake('stop');
    return;
  }
  push(Math.atan2(dy, dx), strengthOf(l));
  if (swipes++ === 2) say(HINTS[P.way]);
}
let swipes = 0;

/** Hold: a finger still for HOLD_AFTER starts braking while it stays down. */
function checkHold(now: number): void {
  if (P.way !== 'hold' || !swipe || swipe.moved || pinch || brake === 'held') return;
  if (now - swipe.t0 >= HOLD_AFTER * 1000) {
    sim.queries.getLeader(L);
    if (L.speed > 0.3) startBrake('held');
  }
}

/* ============ the page ============ */
const stopBtn = $('stop');
const ringEl = $('ring');
const RING_LEN = 81.7;
let toastText = '';
function toast(text: string): void {
  if (text === toastText) return;
  toastText = text;
  const el = $('toast');
  if (text) el.textContent = text;
  el.classList.toggle('on', text !== '');
}
let hintT = 0;
function say(s: string): void {
  const h = $('hint');
  h.textContent = s;
  h.style.opacity = '1';
  clearTimeout(hintT);
  hintT = window.setTimeout(() => (h.style.opacity = '0'), 3500);
}

function syncHud(): void {
  sim.queries.getLeader(L);
  $('speed').textContent = L.speed < 0.05 ? '0' : L.speed < 10 ? L.speed.toFixed(1) : String(Math.round(L.speed));
  const worth = L.speed / Math.max(0.01, P.kick);
  $('worth').textContent = L.speed < 0.05 ? 'at rest' : `${Math.round(worth)} swipe${Math.round(worth) === 1 ? '' : 's'}' worth`;
  // The Stop button: only in Button, only while you move.
  const showBtn = P.way === 'button' && (L.speed > 0.5 || brake !== 'none');
  stopBtn.classList.toggle('on', showBtn);
  stopBtn.classList.toggle('braking', brake !== 'none');
  $('stopLabel').textContent = brake !== 'none' ? 'Stopping' : 'Stop';
  const left = brake !== 'none' ? Math.min(1, L.speed / brakeFrom) : 1;
  ringEl.setAttribute('stroke-dashoffset', String(RING_LEN * (1 - left)));
  // The toast says what a gesture is doing (UI-007's toast); the button speaks for itself.
  if (brake === 'held') toast('Braking · lift to coast');
  else if (brake === 'stop' && P.way !== 'button') toast('Stopping');
  else if (swipe && P.way === 'swipe' && !pinch) {
    const dx = swipe.x - swipe.x0;
    const dy = swipe.y - swipe.y0;
    const l = Math.hypot(dx, dy);
    toast(l >= STOP_LEN && l > 0 && against(dx / l, dy / l) ? 'Let go to stop' : '');
  } else toast('');
}

function setZoom(z: number): void {
  P.zoom = Math.max(0.22, Math.min(4.4, z));
  ($('s-zoom') as HTMLInputElement).value = String(P.zoom);
  $('o-zoom').textContent = `${P.zoom.toFixed(2)}×`;
  save();
}

const SLIDERS = ['kick', 'brake', 'zoom'] as const;
function fmt(k: (typeof SLIDERS)[number], v: number): string {
  if (k === 'kick') return `${v.toFixed(1)} px/s`;
  if (k === 'brake') return `${Math.round(v)} px/s²`;
  return `${v.toFixed(2)}×`;
}
function syncUI(): void {
  for (const k of SLIDERS) {
    ($(`s-${k}`) as HTMLInputElement).value = String(P[k]);
    $(`o-${k}`).textContent = fmt(k, P[k]);
  }
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-way]'))
    b.setAttribute('aria-pressed', String(b.dataset['way'] === P.way));
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-n]'))
    b.setAttribute('aria-pressed', String(Number(b.dataset['n']) === P.sparks));
  $('note').innerHTML = NOTES[P.way];
}
const sheet = $('sheet');
const optB = $('opts');
function closeSheet(): void {
  sheet.classList.remove('on');
  optB.setAttribute('aria-expanded', 'false');
}

let last = 0;
let acc = 0;
let clock = 0;
function frame(now: number): void {
  const rdt = Math.min(0.1, (now - last) / 1000);
  last = now;
  acc += rdt;
  clock += rdt;
  checkHold(now);
  let steps = 0;
  while (acc >= DT && steps < 6) {
    stepOnce();
    acc -= DT;
    steps++;
  }
  if (steps === 6) acc = 0;
  draw(acc / DT, clock);
  renderer.render(stage);
  syncHud();
  requestAnimationFrame(frame);
}

async function main(): Promise<void> {
  const host = $('host');
  renderer = await autoDetectRenderer({
    width: innerWidth,
    height: innerHeight,
    resolution: Math.min(2, devicePixelRatio || 1),
    autoDensity: true,
    antialias: true,
    background: 0x05060f,
  });
  host.appendChild(renderer.canvas);
  T = {
    glow: softGlowTexture(),
    dot: sparkDotTexture(0.6),
    star: dotTexture(),
    halo: haloTexture(HALO_LILAC),
  };
  planetTex = [...PLANET_HUES, START_PLANET_HUE].map((h) => planetTexture(h));
  leaderGlow = new Sprite({ texture: glowTexture(LEADER_GOLD), anchor: 0.5 });
  leaderCore = new Sprite({ texture: glowTexture(CORE_WHITE), anchor: 0.5 });
  leaderLayer.addChild(leaderGlow, leaderCore);
  const resize = () => {
    W = innerWidth;
    H = innerHeight;
    renderer.resize(W, H);
    layoutStars();
  };
  resize();
  addEventListener('resize', resize);
  build();
  syncUI();
  setZoom(P.zoom);

  const c = renderer.canvas;
  c.addEventListener('pointerdown', down);
  c.addEventListener('pointermove', move);
  c.addEventListener('pointerup', up);
  c.addEventListener('pointercancel', (e) => {
    ptrs.delete(e.pointerId);
    swipe = undefined;
    pinch = undefined;
    if (brake === 'held') endBrake();
  });
  c.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      setZoom(P.zoom * Math.exp(-e.deltaY * 0.0015));
    },
    { passive: false },
  );
  c.addEventListener('contextmenu', (e) => e.preventDefault());

  stopBtn.addEventListener('click', () => {
    if (brake === 'none') startBrake('stop');
    else endBrake();
  });
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-way]'))
    b.addEventListener('click', () => {
      P.way = b.dataset['way'] as Way;
      endBrake();
      save();
      syncUI();
      say(HINTS[P.way]);
    });
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-n]'))
    b.addEventListener('click', () => {
      P.sparks = Number(b.dataset['n']);
      save();
      build();
      syncUI();
    });
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-boost]'))
    b.addEventListener('click', () => {
      sim.queries.getLeader(L);
      const angle = L.speed > 0.5 ? Math.atan2(L.velY, L.velX) : -Math.PI / 2;
      push(angle, 1, Number(b.dataset['boost']));
      closeSheet();
    });
  for (const k of SLIDERS) {
    const el = $(`s-${k}`) as HTMLInputElement;
    el.addEventListener('input', () => {
      P[k] = Number(el.value);
      $(`o-${k}`).textContent = fmt(k, P[k]);
      if (k === 'kick') setTuningValue(tuning, 'lead.kick', P.kick);
      save();
    });
  }
  $('restart').addEventListener('click', () => {
    build();
    setZoom(4.4);
    closeSheet();
  });
  $('reset').addEventListener('click', () => {
    P = { ...DEF, way: P.way, sparks: P.sparks };
    setTuningValue(tuning, 'lead.kick', P.kick);
    save();
    syncUI();
    setZoom(P.zoom);
  });
  optB.addEventListener('click', () => {
    const on = !sheet.classList.contains('on');
    sheet.classList.toggle('on', on);
    optB.setAttribute('aria-expanded', String(on));
  });
  say(HINTS[P.way]);
  requestAnimationFrame((t) => {
    last = t;
    frame(t);
  });
}

void main();
