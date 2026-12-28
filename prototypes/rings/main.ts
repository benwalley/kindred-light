/**
 * Mockup UI-016 rev 2: the rings (PH4.2, DEC-0107), with few planets far apart (DEC-0110). This is
 * the real game, booted as src/main.ts boots it: the real sim, sky (Aurora), flock, controls and
 * quality tiers. Only the planets change: build.mjs swaps the game's planet field for
 * ring-field.ts and its planet colours for ring-look.ts. Rev 1's picks are kept: Grows (planets
 * bigger farther out), Rings (each ring its own colours) and Blend (rings mix over a band). Three
 * switches:
 * - Spread: about how far apart planets are (Apart 1.8 screens, Far 2.6, Very far 3.6).
 * - Rocks: rock fields between planets (None, Some, Many).
 * - Groups: how often a planet has one or two others close by (None, Rare, Some).
 * A new game starts with about 10 sparks near one empty planet, the only thing close by (DEC-0110);
 * More has the spark count, how big the empty space round home is, the scale and the colours, plus
 * a map and a Tour that flies out through rings 1 to 3 and back with ordinary swipes.
 * Built by build.mjs.
 */
import { RendererType } from 'pixi.js';
import { createLoop } from '../../src/app/loop';
import { startPlay, type Play } from '../../src/app/play';
import { createQuality } from '../../src/app/quality/quality';
import { createTuning } from '../../src/config/tuning';
import { localDevicePrefs } from '../../src/platform/device-prefs';
import { createDisplay } from '../../src/render/display';
import { createLeaderSummary, createRockList, createSim } from '../../src/sim';
import { createState } from '../../src/sim/state';
import {
  HUES_PER_RING,
  RING_CONFIG,
  RING_EDGES,
  RING_LOOK0,
  ROCK_LOOK,
  RingField,
  ringAt,
  ringEnd,
  type GroupsId,
  type RocksId,
  type SpreadId,
} from './ring-field';
import { LOOK, refreshLooks, ringHue } from './ring-look';

const KEY = 'ui016r2';
const SEED = 20261228;
const SPREAD_IDS: SpreadId[] = ['apart', 'far', 'veryfar'];
const ROCKS_IDS: RocksId[] = ['none', 'some', 'many'];
const GROUPS_IDS: GroupsId[] = ['none', 'rare', 'some'];
const SPARKS = ['10', '100', '1000'];

const DEF = {
  spread: 'veryfar' as SpreadId,
  rocks: 'some' as RocksId,
  groups: 'rare' as GroupsId,
  /** A new game's sparks, the leader included (DEC-0110: about 10). */
  sparks: '10',
  homeClear: 1.5,
  screen: 1300,
  band: 1.5,
  light: 1.4,
  colour: 1,
  turn: [0, 0, 0] as [number, number, number],
  cruise: 180,
  /** Where the flock starts, px from home (a reload keeps your distance). */
  startD: 0,
  tour: false,
};
let P = { ...DEF };
try {
  const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<typeof DEF> | null;
  if (saved) P = { ...DEF, ...saved };
  if (!SPREAD_IDS.includes(P.spread)) P.spread = DEF.spread;
  if (!ROCKS_IDS.includes(P.rocks)) P.rocks = DEF.rocks;
  if (!GROUPS_IDS.includes(P.groups)) P.groups = DEF.groups;
  if (!SPARKS.includes(P.sparks)) P.sparks = DEF.sparks;
  if (!Array.isArray(P.turn) || P.turn.length !== 3) P.turn = [0, 0, 0];
} catch {
  /* no storage */
}
const save = (): void => {
  try {
    localStorage.setItem(KEY, JSON.stringify(P));
  } catch {
    /* no storage */
  }
};

RING_CONFIG.spread = P.spread;
RING_CONFIG.rocks = P.rocks;
RING_CONFIG.groups = P.groups;
RING_CONFIG.homeClear = P.homeClear;
RING_CONFIG.screen = P.screen;
RING_CONFIG.band = P.band;
LOOK.palette = 'rings';
LOOK.light = P.light;
LOOK.colour = P.colour;
LOOK.turn = [...P.turn];

const $ = (id: string): HTMLElement => document.getElementById(id) as HTMLElement;
const params = new URLSearchParams(location.search);

const NOTES = {
  spread: {
    apart: 'Spread: Apart. Planets about 1.8 screens apart: a few seconds between them at top speed.',
    far: 'Spread: Far. Planets about 2.6 screens apart: you often see none, and zoom out to find the next.',
    veryfar: 'Spread: Very far. Planets about 3.6 screens apart: long empty stretches, each planet a find.',
  } satisfies Record<SpreadId, string>,
  rocks: {
    none: 'Rocks: None. Only planets: open space between them.',
    some: 'Rocks: Some. Now and then a rock field between planets: small rocks to thread through, which hurt when you rush (P1).',
    many: 'Rocks: Many. Rock fields on most trips between planets.',
  } satisfies Record<RocksId, string>,
  groups: {
    none: 'Groups: None. Every planet alone.',
    rare: 'Groups: Rare. About one planet in eight has one or two others close by.',
    some: 'Groups: Some. About one planet in three has one or two others close by.',
  } satisfies Record<GroupsId, string>,
};

/** Tuning as the mockup plays it: no hearth (DEC-0110 leaves only your empty planet near home). */
function mockTuning(): ReturnType<typeof createTuning> {
  const tuning = createTuning();
  (tuning.field as { hearthRadius: number }).hearthRadius = 0;
  (tuning.flock as { count: number }).count = Number(P.sparks);
  return tuning;
}

async function boot(): Promise<void> {
  const host = $('game');
  refreshLooks();
  const display = await createDisplay(host);
  const tuning = mockTuning();
  const zoom = Number(params.get('zoom'));
  if (zoom > 0) {
    const camera = tuning.camera as { zoomStart: number; zoomMin: number };
    camera.zoomStart = zoom;
    camera.zoomMin = Math.min(camera.zoomMin, zoom);
  }
  // The whole flock starts P.startD out from home along x (a reload keeps your distance).
  const state = createState({
    sparks: tuning.flock.count,
    seed: SEED,
    startRadius: tuning.flock.startRadius,
    startX: tuning.flock.startX,
  });
  for (let i = 0; i < state.sparkCount; i++) state.posX[i] = (state.posX[i] ?? 0) + P.startD;
  const sim = createSim({ tuning, state });
  const leader = createLeaderSummary();
  let tourAt = 0;
  const loop = createLoop(
    {
      step: () => {
        if (sim.halted) return;
        if (P.tour) fly();
        play.step();
      },
      render: (alpha) => {
        play.render(alpha);
        display.render();
      },
    },
    tuning,
  );
  const quality = createQuality({
    tuning,
    prefs: localDevicePrefs('/ui016/'),
    webgl: display.renderer.type === RendererType.WEBGL,
  });
  const play: Play = startPlay(host, display, sim, loop, tuning, () => quality.tier);
  loop.onFrame((frame) => quality.frame(frame, play.skyDraws.atOnce));
  loop.start();

  /** The Tour: out through rings 1 to 3 along one line, across ring 3, back along another, home. */
  const route = (): [number, number][] => {
    const s = RING_CONFIG.screen;
    const a = -0.65;
    const b = a + 0.45;
    const mids = [1.6, 5.5, 11.5];
    const at = (angle: number, d: number): [number, number] => [Math.cos(angle) * d * s, Math.sin(angle) * d * s];
    return [...mids.map((d) => at(a, d)), ...mids.reverse().map((d) => at(b, d)), [60, 260]];
  };
  let waypoints = route();
  let tourStep = 0;
  function fly(): void {
    if (play.mode !== 'lead') return;
    // Swipes in bursts, four times a second, as a player swipes; not a push every step.
    if (tourStep++ % 30 !== 0) return;
    sim.queries.getLeader(leader);
    let target = waypoints[tourAt % waypoints.length] ?? [0, 0];
    if (Math.hypot(target[0] - leader.x, target[1] - leader.y) < 420) {
      tourAt = (tourAt + 1) % waypoints.length;
      target = waypoints[tourAt] ?? [0, 0];
    }
    const dx = target[0] - leader.x;
    const dy = target[1] - leader.y;
    const d = Math.hypot(dx, dy) || 1;
    const want = Math.min(P.cruise, 40 + d * 0.5);
    const ux = (dx / d) * want - leader.velX;
    const uy = (dy / d) * want - leader.velY;
    let pushes = Math.min(14, Math.hypot(ux, uy) / tuning.lead.kick);
    const angle = Math.atan2(uy, ux);
    while (pushes > 0.05) {
      play.queue({ t: 'thrust', angle, strength: Math.min(1, pushes) });
      pushes -= 1;
    }
  }
  host.addEventListener('pointerdown', () => {
    if (P.tour) setTour(false);
  });

  /* ============ the panel ============ */
  const setPressed = (attr: string, value: string): void => {
    document.querySelectorAll<HTMLButtonElement>(`[data-${attr}]`).forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset[attr] === value));
    });
  };
  const showNotes = (): void => {
    $('note-spread').textContent = NOTES.spread[P.spread];
    $('note-rocks').textContent = NOTES.rocks[P.rocks];
    $('note-groups').textContent = NOTES.groups[P.groups];
  };
  let hintTimer = 0;
  const hint = (text: string): void => {
    const h = $('hint');
    h.textContent = text;
    h.style.opacity = '1';
    clearTimeout(hintTimer);
    hintTimer = window.setTimeout(() => (h.style.opacity = '0'), 4200);
  };
  /** Planets change: keep your distance from home, then start again with the new field. */
  const restart = (): void => {
    sim.queries.getLeader(leader);
    P.startD = Math.round(Math.hypot(leader.x, leader.y));
    save();
    location.reload();
  };
  const bindSeg = <T extends string>(attr: string, get: () => T, set: (v: T) => void): void => {
    setPressed(attr, get());
    document.querySelectorAll<HTMLButtonElement>(`[data-${attr}]`).forEach((b) => {
      b.addEventListener('click', () => {
        const v = b.dataset[attr] as T;
        if (v === get()) return;
        set(v);
        setPressed(attr, v);
        showNotes();
        save();
        restart();
      });
    });
  };
  bindSeg('spread', () => P.spread, (v) => (P.spread = v));
  bindSeg('rocks', () => P.rocks, (v) => (P.rocks = v));
  bindSeg('groups', () => P.groups, (v) => (P.groups = v));
  bindSeg('sparks', () => P.sparks, (v) => (P.sparks = v));
  showNotes();

  const fmt = {
    px: (v: number) => `${Math.round(v).toLocaleString('en')} px`,
    x: (v: number) => `${v.toFixed(2)}×`,
    deg: (v: number) => `${v > 0 ? '+' : ''}${Math.round(v)}°`,
    speed: (v: number) => `${Math.round(v)} px/s`,
    screens: (v: number) => `${v.toFixed(1)} screens`,
  };
  const slider = (id: string, get: () => number, set: (v: number) => void, show: (v: number) => string, apply: 'live' | 'restart' | 'none'): void => {
    const input = $(`s-${id}`) as HTMLInputElement;
    const out = $(`o-${id}`);
    input.value = String(get());
    out.textContent = show(get());
    input.addEventListener('input', () => {
      set(Number(input.value));
      out.textContent = show(Number(input.value));
      if (apply === 'live') {
        refreshLooks();
        map.draw();
      }
      if (id === 'screen') showTimes();
    });
    input.addEventListener('change', () => {
      save();
      if (apply === 'restart') restart();
    });
  };
  slider('screen', () => P.screen, (v) => (P.screen = v), fmt.px, 'restart');
  slider('band', () => P.band, (v) => (P.band = v), fmt.screens, 'restart');
  slider('clear', () => P.homeClear, (v) => (P.homeClear = v), fmt.screens, 'restart');
  slider('light', () => P.light, (v) => (P.light = LOOK.light = v), fmt.x, 'live');
  slider('colour', () => P.colour, (v) => (P.colour = LOOK.colour = v), fmt.x, 'live');
  for (let i = 0; i < 3; i++) {
    slider(`turn${i}`, () => P.turn[i] ?? 0, (v) => {
      P.turn[i] = v;
      LOOK.turn[i] = v;
    }, fmt.deg, 'live');
  }
  slider('cruise', () => P.cruise, (v) => (P.cruise = v), fmt.speed, 'none');

  /** How long the trip out takes, at cruising and at top speed. */
  const showTimes = (): void => {
    const s = P.screen;
    const mins = (px: number, v: number) => {
      const t = px / v;
      return t < 90 ? `${Math.round(t)} s` : `${(t / 60).toFixed(1)} min`;
    };
    const edges = RING_EDGES.map((e) => e * s);
    $('times').textContent =
      `At this scale ring 1 ends ${fmt.px(edges[0] ?? 0)} from home, ring 2 ${fmt.px(edges[1] ?? 0)}, ring 3 ${fmt.px(edges[2] ?? 0)}. ` +
      `Home to ring 3’s far edge: ${mins(edges[2] ?? 0, 150)} at a cruising 150 px/s, ${mins(edges[2] ?? 0, 420)} at top speed (420 px/s), ${mins(edges[2] ?? 0, 75)} when sent (75 px/s).`;
  };
  showTimes();

  const setTour = (on: boolean): void => {
    P.tour = on;
    save();
    $('tour').setAttribute('aria-pressed', String(on));
    if (on) {
      waypoints = route();
      sim.queries.getLeader(leader);
      // Start from the nearest waypoint ahead.
      let best = 0;
      let bestD = Infinity;
      waypoints.forEach(([x, y], i) => {
        const d = Math.hypot(x - leader.x, y - leader.y);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      });
      tourAt = best;
      hint('Tour: out through rings 1 to 3 and home again, in Lead. Touch the screen to take over.');
    }
  };
  $('tour').addEventListener('click', () => setTour(!P.tour));
  $('tour').setAttribute('aria-pressed', String(P.tour));
  if (P.tour) setTour(true);

  document.querySelectorAll<HTMLButtonElement>('[data-start]').forEach((b) => {
    b.addEventListener('click', () => {
      const ring = Number(b.dataset['start']);
      const mids = [0, 5.5, 11.5];
      P.startD = Math.round((mids[ring] ?? 0) * P.screen);
      save();
      location.reload();
    });
  });
  $('reset').addEventListener('click', () => {
    P = { ...DEF, turn: [0, 0, 0] };
    save();
    location.reload();
  });

  const sheet = $('sheet');
  $('opts').addEventListener('click', () => {
    const on = !sheet.classList.contains('on');
    sheet.classList.toggle('on', on);
    $('opts').setAttribute('aria-expanded', String(on));
  });

  /* ============ the map ============ */
  const map = createMap(leader, sim);
  $('mapbtn').addEventListener('click', () => map.toggle());
  $('mapclose').addEventListener('click', () => map.toggle());

  /* ============ the chip ============ */
  let frames = 0;
  let last = performance.now();
  const names = ['Ring 1 · Hearthfield', 'Ring 2', 'Ring 3'];
  const meets = ['a species (PH6)', 'a monster (later)', 'a species (PH6)'];
  setInterval(() => {
    sim.queries.getLeader(leader);
    const d = Math.hypot(leader.x, leader.y);
    const r = ringAt(d);
    const beyond = d > ringEnd(1) && d > RING_EDGES[2] * RING_CONFIG.screen;
    $('where').innerHTML = `<b>${beyond ? 'Past ring 3' : names[r]}</b> · ${fmt.px(d)} from home`;
    $('meet').textContent = beyond ? 'ring 4 on: like ring 3 here' : `meets ${meets[r]}`;
    const now = performance.now();
    $('fps').textContent = String(Math.round((frames * 1000) / (now - last)));
    frames = 0;
    last = now;
    map.tick();
  }, 500);
  const count = (): void => {
    frames++;
    requestAnimationFrame(count);
  };
  requestAnimationFrame(count);
  if (params.has('map')) map.toggle();
  hint('You start with 10 sparks by your empty planet, the only thing close. Swipe to fly; pinch out to look for the next planet; Map shows them all.');
}

/** A plain map of rings 1 to 3 (the real map screen is PH4.6, with its own mockup). */
function createMap(leader: ReturnType<typeof createLeaderSummary>, sim: ReturnType<typeof createSim>) {
  const wrap = $('map');
  const canvas = $('mapc') as HTMLCanvasElement;
  const ctx = canvas.getContext('2d');
  const field = new RingField();
  const rocks = createRockList(256);
  const tuning = mockTuning();
  let open = false;
  let base: HTMLCanvasElement | undefined;
  let scale = 1;
  const draw = (): void => {
    if (!open || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = wrap.clientWidth;
    const h = wrap.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const s = RING_CONFIG.screen;
    const R = 16.5 * s;
    scale = (Math.min(w, h * 0.78) / 2 / R) * dpr;
    const off = document.createElement('canvas');
    off.width = canvas.width;
    off.height = canvas.height;
    const g = off.getContext('2d');
    if (!g) return;
    const cx = off.width / 2;
    const cy = off.height * 0.46;
    g.fillStyle = '#05060f';
    g.fillRect(0, 0, off.width, off.height);
    // Bands: Blend's mixing band, shaded.
    const half = (RING_CONFIG.band * s) / 2;
    for (const e of RING_EDGES.slice(0, 2)) {
      if (half > 0) {
        g.beginPath();
        g.arc(cx, cy, (e * s + half) * scale, 0, Math.PI * 2);
        g.arc(cx, cy, Math.max(0, e * s - half) * scale, 0, Math.PI * 2, true);
        g.fillStyle = 'rgba(255,255,255,0.035)';
        g.fill('evenodd');
      }
    }
    g.setLineDash([4 * dpr, 6 * dpr]);
    g.lineWidth = dpr;
    for (const e of RING_EDGES) {
      g.beginPath();
      g.arc(cx, cy, e * s * scale, 0, Math.PI * 2);
      g.strokeStyle = 'rgba(233,230,245,0.28)';
      g.stroke();
    }
    g.setLineDash([]);
    // Everything on the canvas, not only the rings' square.
    field.gather(SEED, tuning.field, -cx / scale, -cy / scale, (off.width - cx) / scale, (off.height - cy) / scale, 0, 0, rocks);
    for (let k = 0; k < rocks.count; k++) {
      const look = rocks.look[k] ?? 0;
      let rgb: readonly number[] = [255, 196, 120];
      if (look === ROCK_LOOK) rgb = LOOK.rock;
      else if (look >= RING_LOOK0) {
        const i = look - RING_LOOK0;
        rgb = ringHue(Math.floor(i / HUES_PER_RING), i % HUES_PER_RING);
      }
      const x = cx + (rocks.x[k] ?? 0) * scale;
      const y = cy + (rocks.y[k] ?? 0) * scale;
      const r = Math.max((look === ROCK_LOOK ? 0.6 : 1.8) * dpr, (rocks.r[k] ?? 0) * scale);
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fillStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${look === ROCK_LOOK ? 0.35 : 1})`;
      g.fill();
    }
    g.font = `${12 * dpr}px Figtree, system-ui, sans-serif`;
    g.fillStyle = 'rgba(233,230,245,0.75)';
    g.textAlign = 'center';
    const labels = ['1 · Hearthfield · species', '2 · monster', '3 · species'];
    const at = [1.5, 5.5, 11.5];
    labels.forEach((t, i) => g.fillText(t, cx, cy - (at[i] ?? 0) * s * scale - 2 * dpr));
    base = off;
    paint();
  };
  const paint = (): void => {
    if (!open || !ctx || !base) return;
    ctx.drawImage(base, 0, 0);
    sim.queries.getLeader(leader);
    const dpr = canvas.width / Math.max(1, wrap.clientWidth);
    const x = canvas.width / 2 + leader.x * scale;
    const y = canvas.height * 0.46 + leader.y * scale;
    ctx.beginPath();
    ctx.arc(x, y, 5 * dpr, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd89a';
    ctx.shadowColor = '#ffd89a';
    ctx.shadowBlur = 12 * dpr;
    ctx.fill();
    ctx.shadowBlur = 0;
  };
  return {
    draw,
    tick: paint,
    toggle(): void {
      open = !open;
      wrap.classList.toggle('on', open);
      $('mapbtn').setAttribute('aria-pressed', String(open));
      if (open) draw();
    },
  };
}

boot().catch((error: unknown) => {
  console.error('UI-016 failed to start', error);
  document.body.dataset['boot'] = 'error';
});
