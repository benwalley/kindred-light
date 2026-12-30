/**
 * Mockup UI-018 rev 1: darkness where you haven't been (PH4.3, DEC-0114). The real game, booted
 * as src/main.ts boots it (the sim, the rings of PH4.2, the Aurora sky, the flock, Lead and Send,
 * quality tiers), with one layer added by build.mjs: darkness.ts. Space you have never been near
 * is dark however far you zoom out; where your sparks have been stays lit; round your planet and
 * a friend's it is bright. You see `sight` px round your groups, and Sight + raises it a level, as
 * an upgrade would (PRG-09). Switches:
 * - Edge: how the light meets the dark (Crisp, Soft, Cloud).
 * - Been: how a place you have been looks when you are gone (Dim, Veil, Full).
 * - Memory: Remember (everywhere you have been stays lit) or Now only (only round your groups,
 *   your planets and beacons, the owner's maybe-later idea, OQ-42).
 * More has the sliders, who sees (every group or only you), the sparks and a Tour.
 * Built by build.mjs.
 */
import { RendererType } from 'pixi.js';
import { createLoop } from '../../src/app/loop';
import { startPlay, type Play } from '../../src/app/play';
import { createQuality } from '../../src/app/quality/quality';
import { createTuning } from '../../src/config/tuning';
import { localDevicePrefs } from '../../src/platform/device-prefs';
import { createDisplay } from '../../src/render/display';
import { createGroupList, createLeaderSummary, createSim } from '../../src/sim';
import { RING_LOOK0, ROCK_LOOK, RingsField } from '../../src/sim/rings-field';
import { createState } from '../../src/sim/state';
import { CELL, DARK, OPTS, type BeenId, type EdgeId, type MemoryId } from './darkness';

const KEY = 'ui018r1';
const SEED = 20261228;
const EDGE_IDS: EdgeId[] = ['crisp', 'soft', 'cloud'];
const BEEN_IDS: BeenId[] = ['dim', 'veil', 'full'];
const MEMORY_IDS: MemoryId[] = ['remember', 'now'];
const SPARKS = ['10', '100', '1000'];
const FROM = ['all', 'you'];
/** Sight by upgrade level, px round each group (level 1 is a new game's). */
const LEVELS = [900, 1250, 1700, 2300, 3000];
/** Screen width the rings are measured in (field.screen), for the chip. */
const SCREEN = 1300;

const DEF = {
  edge: 'crisp' as EdgeId,
  been: 'dim' as BeenId,
  memory: 'remember' as MemoryId,
  beenLight: 0.55,
  dark: 0,
  edgeWidth: 1,
  level: 0,
  /** Sight, px: set by the level, or by the slider. */
  sight: LEVELS[0] as number,
  /** How far past its surface a planet of yours or a friend's lights, px. */
  planetLight: 1500,
  from: 'all',
  sparks: '10',
  zoomMin: 0.08,
  cruise: 200,
  tour: false,
};
let P = { ...DEF };
try {
  const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<typeof DEF> | null;
  if (saved) P = { ...DEF, ...saved };
  if (!EDGE_IDS.includes(P.edge)) P.edge = DEF.edge;
  if (!BEEN_IDS.includes(P.been)) P.been = DEF.been;
  if (!MEMORY_IDS.includes(P.memory)) P.memory = DEF.memory;
  if (!SPARKS.includes(P.sparks)) P.sparks = DEF.sparks;
  if (!FROM.includes(P.from)) P.from = DEF.from;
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
const syncOpts = (): void => {
  OPTS.edge = P.edge;
  OPTS.been = P.been;
  OPTS.memory = P.memory;
  OPTS.beenLight = P.beenLight;
  OPTS.dark = P.dark;
  OPTS.edgeWidth = P.edgeWidth;
};
syncOpts();

const $ = (id: string): HTMLElement => document.getElementById(id) as HTMLElement;
const params = new URLSearchParams(location.search);

const NOTES = {
  edge: {
    crisp: 'Edge: Crisp. A clean, sharp line where your light ends.',
    soft: 'Edge: Soft. The light fades out over a few hundred px.',
    cloud: 'Edge: Cloud. A ragged edge that drifts slowly, like light pushing into fog.',
  } satisfies Record<EdgeId, string>,
  been: {
    dim: 'Been: Dim. Where you have been is lit but dimmer; round you and your planets it is bright.',
    veil: 'Been: Veil. Where you have been is lit, under a deep blue veil, like moonlight.',
    full: 'Been: Full. Where you have been is as bright as where you are; only the unknown is dark.',
  } satisfies Record<BeenId, string>,
  memory: {
    remember: 'Memory: Remember. Everywhere you have been stays lit.',
    now: 'Memory: Now only. You see only round your groups and your planets (and beacons, later); places you have left go dark again.',
  } satisfies Record<MemoryId, string>,
};

function mockTuning(): ReturnType<typeof createTuning> {
  const tuning = createTuning();
  // As UI-016: no hearth, only your planet near home (DEC-0110).
  (tuning.field as { hearthRadius: number }).hearthRadius = 0;
  (tuning.flock as { count: number }).count = Number(P.sparks);
  return tuning;
}

/** The ring planet nearest home: it stands in for a friend's planet (PH6). */
function friendPlanet(tuning: ReturnType<typeof createTuning>): { x: number; y: number; r: number } {
  const field = new RingsField();
  let best = { x: 4000, y: -2000, r: 40 };
  let bestD = Infinity;
  const reach = 5 * SCREEN;
  field.gather(SEED, tuning.field, -reach, -reach, reach, reach, 0, 0, (x, y, r, _id, look) => {
    if (look < RING_LOOK0 || look >= ROCK_LOOK) return;
    const d = Math.hypot(x, y);
    if (d < bestD && d > 1200) {
      bestD = d;
      best = { x, y, r };
    }
  });
  return best;
}

async function boot(): Promise<void> {
  const host = $('game');
  const display = await createDisplay(host);
  const tuning = mockTuning();
  const camera = tuning.camera as { zoomStart: number; zoomMin: number };
  camera.zoomMin = P.zoomMin;
  const zoom = Number(params.get('zoom'));
  if (zoom > 0) camera.zoomStart = Math.max(zoom, camera.zoomMin);
  const state = createState({
    sparks: tuning.flock.count,
    seed: SEED,
    startRadius: tuning.flock.startRadius,
    startX: tuning.flock.startX,
  });
  const sim = createSim({ tuning, state });
  const leader = createLeaderSummary();
  const groups = createGroupList();
  const home = {
    x: tuning.field.startPlanetX,
    y: tuning.field.startPlanetY,
    r: tuning.field.startPlanetRadius,
  };
  const friend = friendPlanet(tuning);
  /** Sight as drawn: eases to P.sight, so an upgrade spreads out. */
  let sight = P.sight;
  let steps = 0;

  /** Marks where every group (or only you) can see, ten times a second. */
  const markSight = (): void => {
    sim.queries.getGroups(groups);
    if (P.from === 'you') {
      sim.queries.getLeader(leader);
      if (leader.index >= 0) DARK.mark(leader.x, leader.y, sight);
      return;
    }
    for (let k = 0; k < groups.count; k++) {
      const spread = Math.max(groups.radius[k] ?? 0, (groups.spread[k] ?? 0) * 1.5);
      DARK.mark(groups.cx[k] ?? 0, groups.cy[k] ?? 0, sight + spread);
    }
  };
  /** The bright places this frame: round each group (or you) and your planets. */
  const placeSources = (): void => {
    const s = DARK.sources;
    s.length = 0;
    s.push({ x: home.x, y: home.y, r: home.r + P.planetLight });
    s.push({ x: friend.x, y: friend.y, r: friend.r + P.planetLight });
    if (P.from === 'you') {
      sim.queries.getLeader(leader);
      if (leader.index >= 0) s.push({ x: leader.x, y: leader.y, r: sight });
      return;
    }
    sim.queries.getGroups(groups);
    for (let k = 0; k < groups.count; k++) {
      const spread = Math.max(groups.radius[k] ?? 0, (groups.spread[k] ?? 0) * 1.5);
      s.push({ x: groups.cx[k] ?? 0, y: groups.cy[k] ?? 0, r: sight + spread });
    }
  };
  // Home is where you start: you have been there.
  DARK.mark(home.x, home.y, home.r + P.planetLight);

  let tourAt = 0;
  let last = performance.now();
  const loop = createLoop(
    {
      step: () => {
        if (sim.halted) return;
        if (P.tour) fly();
        play.step();
        if (steps++ % 12 === 0) markSight();
      },
      render: (alpha) => {
        const now = performance.now();
        const dt = Math.min(0.1, (now - last) / 1000);
        last = now;
        sight += (P.sight - sight) * Math.min(1, dt * 2.2);
        if (Math.abs(P.sight - sight) < 1) sight = P.sight;
        placeSources();
        play.render(alpha);
        display.render();
      },
    },
    tuning,
  );
  const quality = createQuality({
    tuning,
    prefs: localDevicePrefs('/ui018/'),
    webgl: display.renderer.type === RendererType.WEBGL,
  });
  const play: Play = startPlay(host, display, sim, loop, tuning, () => quality.tier);
  loop.onFrame((frame) => quality.frame(frame, play.skyDraws.atOnce));
  loop.start();

  /** The Tour: past the friend's planet, out into the dark along a bend, and home. */
  const route = (): [number, number][] => {
    const a = Math.atan2(friend.y, friend.x);
    const at = (angle: number, d: number): [number, number] => [Math.cos(angle) * d, Math.sin(angle) * d];
    const df = Math.hypot(friend.x, friend.y);
    const past = at(a + 0.35, df);
    return [past, at(a + 0.2, df + 3 * SCREEN), at(a - 0.5, df + 4 * SCREEN), at(a - 0.9, df + SCREEN), [home.x + 200, home.y - 250]];
  };
  let waypoints = route();
  let tourStep = 0;
  function fly(): void {
    if (play.mode !== 'lead') return;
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
    $('note-edge').textContent = NOTES.edge[P.edge];
    $('note-been').textContent = NOTES.been[P.been];
    $('note-memory').textContent = NOTES.memory[P.memory];
  };
  let hintTimer = 0;
  const hint = (text: string): void => {
    const h = $('hint');
    h.textContent = text;
    h.style.opacity = '1';
    clearTimeout(hintTimer);
    hintTimer = window.setTimeout(() => (h.style.opacity = '0'), 4200);
  };
  const bindSeg = <T extends string>(attr: string, get: () => T, set: (v: T) => void, reload = false): void => {
    setPressed(attr, get());
    document.querySelectorAll<HTMLButtonElement>(`[data-${attr}]`).forEach((b) => {
      b.addEventListener('click', () => {
        const v = b.dataset[attr] as T;
        if (v === get()) return;
        set(v);
        setPressed(attr, v);
        syncOpts();
        showNotes();
        save();
        if (reload) location.reload();
        else if (attr !== 'from') hint(($(`note-${attr}`).textContent ?? '').split('. ').slice(1).join('. '));
      });
    });
  };
  bindSeg('edge', () => P.edge, (v) => (P.edge = v));
  bindSeg('been', () => P.been, (v) => (P.been = v));
  bindSeg('memory', () => P.memory, (v) => (P.memory = v));
  bindSeg('from', () => P.from, (v) => (P.from = v));
  bindSeg('sparks', () => P.sparks, (v) => (P.sparks = v), true);
  showNotes();

  const fmt = {
    px: (v: number) => `${Math.round(v).toLocaleString('en')} px`,
    pc: (v: number) => `${Math.round(v * 100)}%`,
    x: (v: number) => `${v.toFixed(2)}×`,
    speed: (v: number) => `${Math.round(v)} px/s`,
    zoom: (v: number) => `${v.toFixed(2)}×`,
  };
  const sliders: Record<string, () => void> = {};
  const slider = (id: string, get: () => number, set: (v: number) => void, show: (v: number) => string, reload = false): void => {
    const input = $(`s-${id}`) as HTMLInputElement;
    const out = $(`o-${id}`);
    const refresh = (): void => {
      input.value = String(get());
      out.textContent = show(get());
    };
    sliders[id] = refresh;
    refresh();
    input.addEventListener('input', () => {
      set(Number(input.value));
      out.textContent = show(Number(input.value));
      syncOpts();
    });
    input.addEventListener('change', () => {
      save();
      if (reload) location.reload();
    });
  };
  slider('sight', () => P.sight, (v) => (P.sight = v), fmt.px);
  slider('planet', () => P.planetLight, (v) => (P.planetLight = v), fmt.px);
  slider('beenlight', () => P.beenLight, (v) => (P.beenLight = v), fmt.pc);
  slider('dark', () => P.dark, (v) => (P.dark = v), fmt.pc);
  slider('edgew', () => P.edgeWidth, (v) => (P.edgeWidth = v), fmt.x);
  slider('zoommin', () => P.zoomMin, (v) => (P.zoomMin = v), fmt.zoom, true);
  slider('cruise', () => P.cruise, (v) => (P.cruise = v), fmt.speed);

  $('upgrade').addEventListener('click', () => {
    const next = LEVELS.findIndex((l) => l > P.sight + 1);
    if (next < 0) {
      P.level = 0;
      P.sight = LEVELS[0] as number;
      hint(`Sight back to level 1 (${fmt.px(P.sight)}), to try the upgrades again.`);
    } else {
      P.level = next;
      P.sight = LEVELS[next] as number;
      hint(`Sight upgraded to level ${next + 1}: you see ${fmt.px(P.sight)} round your sparks. In the game an upgrade comes from mining a glowing rock (PRG-09).`);
    }
    sliders['sight']?.();
    save();
  });

  const setTour = (on: boolean): void => {
    P.tour = on;
    save();
    $('tour').setAttribute('aria-pressed', String(on));
    if (on) {
      waypoints = route();
      tourAt = 0;
      hint('Tour: past a friend’s planet, out into the dark and home again, in Lead. Pinch out to see what you know. Touch the screen to take over.');
    }
  };
  $('tour').addEventListener('click', () => setTour(!P.tour));
  $('tour').setAttribute('aria-pressed', String(P.tour));
  if (P.tour) setTour(true);

  $('forget').addEventListener('click', () => {
    DARK.forget();
    DARK.mark(home.x, home.y, home.r + P.planetLight);
    hint('Forgot everywhere you have been, except home.');
  });
  $('reset').addEventListener('click', () => {
    P = { ...DEF };
    save();
    location.reload();
  });

  const sheet = $('sheet');
  $('opts').addEventListener('click', () => {
    const on = !sheet.classList.contains('on');
    sheet.classList.toggle('on', on);
    $('opts').setAttribute('aria-expanded', String(on));
  });

  /* ============ the chip ============ */
  let frames = 0;
  let lastChip = performance.now();
  setInterval(() => {
    const level = LEVELS.indexOf(P.sight);
    $('sight').innerHTML = `<b>Sight ${fmt.px(P.sight)}</b>${level >= 0 ? ` · level ${level + 1} of ${LEVELS.length}` : ''}`;
    const screens = (DARK.cellsSeen * CELL * CELL) / (SCREEN * SCREEN);
    $('seen').textContent = `Explored ${screens < 10 ? screens.toFixed(1) : Math.round(screens)} screens²`;
    const now = performance.now();
    $('fps').textContent = String(Math.round((frames * 1000) / (now - lastChip)));
    frames = 0;
    lastChip = now;
  }, 500);
  const count = (): void => {
    frames++;
    requestAnimationFrame(count);
  };
  requestAnimationFrame(count);
  hint('Space you have never been near is dark. Swipe to fly and light it; pinch out to see how little you know.');
}

boot().catch((error: unknown) => {
  console.error('UI-018 failed to start', error);
  document.body.dataset['boot'] = 'error';
});
