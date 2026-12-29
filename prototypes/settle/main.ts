/**
 * Mockup UI-019 rev 1: your first planet (PH4.4, WLD-20, OUT-02, DEC-0110, DEC-0064). This is the
 * real game, booted as src/main.ts boots it, as built through PH4.3: the sim, the rings, the
 * Aurora sky, the Orbits flock, Lead and Send, loose motes and the pool, beacons and the dark.
 * A new game: you and 9 sparks near one empty planet, the only thing close by; no hearth and no
 * lit zone. settle.ts (hooked in by build.mjs) lets you settle it and makes it home. Switches:
 * - Start: how far from it you begin (Beside, Near, Far).
 * - Settle: how you make it yours (Stop beside it, Orbit it once, Land on it gently).
 * - Home: how home looks, in your gold (Glow, Rim, Lights).
 * - New: how a new spark comes out of it (Rise, Bud, Flare).
 * More has the numbers (how often, how many wait, sparks that stay, reach, home's light).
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
import { createState } from '../../src/sim/state';
import * as H from './settle';

const KEY = 'ui019r1';
const SEED = 20261228;
const START_IDS: H.StartId[] = ['beside', 'near', 'far'];
const SETTLE_IDS: H.SettleId[] = ['stop', 'orbit', 'land'];
const HOME_IDS: H.HomeId[] = ['glow', 'rim', 'lights'];
const BIRTH_IDS: H.BirthId[] = ['rise', 'bud', 'flare'];
/** You and 9 others (DEC-0110: about 10). */
const SPARKS = 10;
/** Sparks kept out of play for home to make: more than the most `holds` can be. */
const RESERVE = 60;
const GONE = 254;

const DEF = {
  start: 'near' as H.StartId,
  settle: 'stop' as H.SettleId,
  home: 'glow' as H.HomeId,
  birth: 'rise' as H.BirthId,
  zoomOut: true,
  every: 10,
  holds: 20,
  stay: 0,
  reach: 160,
  holdTime: 2,
  light: 1500,
};
type Options = typeof DEF;
let P: Options = { ...DEF };
try {
  const stored = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Options> | null;
  if (stored) P = { ...DEF, ...stored };
  if (!START_IDS.includes(P.start)) P.start = DEF.start;
  if (!SETTLE_IDS.includes(P.settle)) P.settle = DEF.settle;
  if (!HOME_IDS.includes(P.home)) P.home = DEF.home;
  if (!BIRTH_IDS.includes(P.birth)) P.birth = DEF.birth;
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
const applyConfig = (): void => {
  Object.assign(H.CONFIG, {
    settle: P.settle,
    home: P.home,
    birth: P.birth,
    every: P.every,
    holds: P.holds,
    stay: P.stay,
    reach: P.reach,
    holdTime: P.holdTime,
    light: P.light,
  });
};
applyConfig();

const $ = (id: string): HTMLElement => document.getElementById(id) as HTMLElement;
const params = new URLSearchParams(location.search);
const reducedMotion = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;

const NOTES = {
  start: {
    beside: 'Start: Beside. You begin just above it: even at the closest zoom its edge shows at the bottom of the screen.',
    near: 'Start: Near. You begin about 550 px away, inside your light but off screen: zoom out (pinch) or look round and it is there.',
    far: 'Start: Far. You begin about 1,600 px away, drifting slowly toward it; it comes out of the dark as your light reaches it.',
  } satisfies Record<H.StartId, string>,
  settle: {
    stop: 'Settle: Stop. Stop beside it (hold a finger still to brake) or send a group to wait beside it: a gold ring closes round it in 2 s, as a beacon fills when you stop by it.',
    orbit: 'Settle: Orbit. Circle it once, close in: the gold ring closes as you go round. Leave and it fades back.',
    land: 'Settle: Land. Fly into it gently, under about 90 px/s: your spark touches down and it is yours. Faster, you bounce off as from any planet.',
  } satisfies Record<H.SettleId, string>,
  home: {
    glow: 'Home: Glow. The planet turns your gold and glows warm round it, breathing slowly.',
    rim: 'Home: Rim. It keeps its colour, with a crisp gold rim and a faint second ring.',
    lights: 'Home: Lights. Small gold lights come on over its surface, two more for each spark waiting round it, so you see it fill.',
  } satisfies Record<H.HomeId, string>,
  birth: {
    rise: 'New: Rise. A new spark lifts slowly off the surface with a glint and settles into orbit to wait.',
    bud: 'New: Bud. A bead of light swells on the surface for a few seconds, then pops off and goes into orbit.',
    flare: 'New: Flare. The planet pulses and flings a spark out past its orbit; it swings back in to wait.',
  } satisfies Record<H.BirthId, string>,
};

function mockTuning(): ReturnType<typeof createTuning> {
  const tuning = createTuning();
  // A new game (DEC-0110): one empty planet near you, no hearth, no lit zone, and it lights
  // nothing until you settle it.
  (tuning.field as { hearthRadius: number }).hearthRadius = 0;
  (tuning.heal as { zoneRadius: number }).zoneRadius = 0;
  (tuning.sight as { homeLight: number }).homeLight = 0;
  (tuning.flock as { count: number }).count = SPARKS;
  return tuning;
}

async function boot(): Promise<void> {
  const host = $('game');
  const display = await createDisplay(host);
  const tuning = mockTuning();
  const zoom = Number(params.get('zoom'));
  if (zoom > 0) (tuning.camera as { zoomStart: number }).zoomStart = zoom;
  const state = createState({
    sparks: SPARKS + RESERVE,
    seed: SEED,
    startRadius: tuning.flock.startRadius,
    startX: tuning.flock.startX,
  });
  const homeW = { x: tuning.field.startPlanetX, y: tuning.field.startPlanetY, r: tuning.field.startPlanetRadius };
  // Where you start: from the planet toward the origin (up and right), this far past its surface.
  const away = { beside: 40, near: 550, far: 1600 }[P.start];
  const len = Math.hypot(homeW.x, homeW.y) || 1;
  const ux = -homeW.x / len;
  const uy = -homeW.y / len;
  const ox = homeW.x + ux * (homeW.r + away);
  const oy = homeW.y + uy * (homeW.r + away);
  const drift = P.start === 'far' ? 40 : 0;
  const kept: number[] = [];
  for (let i = 0; i < state.sparkCount; i++) {
    state.posX[i] = (state.posX[i] ?? 0) + ox;
    state.posY[i] = (state.posY[i] ?? 0) + oy;
    state.velX[i] = -ux * drift;
    state.velY[i] = -uy * drift;
    if (i >= SPARKS) {
      state.group[i] = GONE;
      kept.push(i);
    }
  }
  kept.reverse();
  H.setWorld(homeW, state, kept);
  const sim = createSim({ tuning, state });
  const leader = createLeaderSummary();
  const groups = createGroupList();
  /** Each group's middle last step, by group id, for how fast it moves. */
  const prev = new Map<number, [number, number]>();
  const followers = (): number[] => {
    const out: number[] = [];
    for (let i = 0; i < state.sparkCount; i++) if (state.group[i] === 0 && i !== state.leader) out.push(i);
    return out;
  };
  const DT = 1 / 120;

  const loop = createLoop(
    {
      step: () => {
        if (sim.halted) return;
        if (pilot.on) fly();
        (tuning.sight as { homeLight: number }).homeLight = H.lightNow();
        // Home heals in its light, as the lit zone did (WLD-11); nothing before it's settled.
        (tuning.heal as { zoneRadius: number }).zoneRadius = H.S.phase === 'home' ? homeW.r + H.lightNow() : 0;
        play.step();
        sim.queries.getLeader(leader);
        sim.queries.getGroups(groups);
        const now: H.GroupNow[] = [];
        for (let k = 0; k < groups.count; k++) {
          const id = groups.id[k] ?? k;
          const x = groups.cx[k] ?? 0;
          const y = groups.cy[k] ?? 0;
          const p = prev.get(id);
          const speed = p ? Math.hypot(x - p[0], y - p[1]) / DT : Infinity;
          prev.set(id, [x, y]);
          const g = { x, y, speed };
          if (id === 0) now.unshift(g);
          else now.push(g);
        }
        H.step(DT, leader, now, followers);
        if (H.takeJustSettled()) onSettled();
      },
      render: (alpha) => {
        moment();
        play.render(alpha);
        display.render();
      },
    },
    tuning,
  );
  const quality = createQuality({
    tuning,
    prefs: localDevicePrefs('/ui019/'),
    webgl: display.renderer.type === RendererType.WEBGL,
  });
  const play: Play = startPlay(host, display, sim, loop, tuning, () => quality.tier);
  loop.onFrame((frame) => quality.frame(frame, play.skyDraws.atOnce));
  loop.start();
  (window as unknown as { ui019: unknown }).ui019 = { H, leader, state, play, tuning };

  /* ============ the moment's zoom out ============ */
  const zoomMove = { on: false, t: 0, from: 1, to: 1, last: 0 };
  const camRange = tuning.camera as { zoomMin: number };
  const zoomMinGame = camRange.zoomMin;
  function onSettled(): void {
    hint('Home. It lights round it for good, heals your flock in its light, and makes a new spark every ' +
      `${Math.round(P.every)} s while fewer than ${P.holds} wait. Pass close to take them.`);
    const camera = H.getCamera();
    if (!camera || !P.zoomOut || reducedMotion()) return;
    zoomMove.on = true;
    zoomMove.t = 0;
    zoomMove.from = camera.zoom;
    const across = 2 * (homeW.r + P.light) * 1.15;
    zoomMove.to = Math.max(0.04, Math.min(camera.zoom, Math.min(innerWidth, innerHeight) / across));
    camRange.zoomMin = Math.min(zoomMinGame, zoomMove.to);
    zoomMove.last = performance.now();
  }
  function endZoom(): void {
    zoomMove.on = false;
    const camera = H.getCamera();
    if (camera) camera.zoom = Math.max(camera.zoom, zoomMinGame);
    camRange.zoomMin = zoomMinGame;
  }
  function moment(): void {
    if (!zoomMove.on) return;
    const camera = H.getCamera();
    if (!camera) return;
    const now = performance.now();
    zoomMove.t += Math.min(0.1, (now - zoomMove.last) / 1000);
    zoomMove.last = now;
    const { t, from, to } = zoomMove;
    const ease = (u: number): number => u * u * (3 - 2 * u);
    const out = 1.2;
    const hold = 3.4;
    const back = 1.8;
    let k: number;
    if (t < out) k = ease(t / out);
    else if (t < out + hold) k = 1;
    else if (t < out + hold + back) k = 1 - ease((t - out - hold) / back);
    else {
      camera.zoom = from;
      endZoom();
      return;
    }
    camera.zoom = Math.exp(Math.log(from) + (Math.log(to) - Math.log(from)) * k);
  }
  window.addEventListener('pointerdown', () => zoomMove.on && endZoom(), { capture: true });

  /* ============ Show me ============ */
  const pilot = { on: false, step: 0, taking: false };
  function push(dx: number, dy: number, want: number): void {
    const d = Math.hypot(dx, dy) || 1;
    const vx = (dx / d) * want - leader.velX;
    const vy = (dy / d) * want - leader.velY;
    let pushes = Math.min(14, Math.hypot(vx, vy) / tuning.lead.kick);
    const angle = Math.atan2(vy, vx);
    while (pushes > 0.05) {
      play.queue({ t: 'thrust', angle, strength: Math.min(1, pushes) });
      pushes -= 1;
    }
  }
  function fly(): void {
    if (play.mode !== 'lead') {
      if (pilot.step++ % 60 === 0) play.queue({ t: 'mode', mode: 'lead' });
      return;
    }
    if (pilot.step++ % 30 !== 0) return;
    const dx = homeW.x - leader.x;
    const dy = homeW.y - leader.y;
    const d = Math.hypot(dx, dy);
    const surface = d - homeW.r;
    const settled = H.S.phase === 'home';
    if (!settled && P.settle === 'land') {
      // Straight in, slowing to a gentle touch.
      play.queue({ t: 'brake', on: false });
      push(dx, dy, Math.min(200, 35 + surface * 0.4));
      return;
    }
    if (!settled && P.settle === 'orbit' && surface < 140) {
      // Round it, close in, a point a little ahead on the circle.
      play.queue({ t: 'brake', on: false });
      const a = Math.atan2(leader.y - homeW.y, leader.x - homeW.x) + 0.5;
      const rr = homeW.r + 85;
      push(homeW.x + Math.cos(a) * rr - leader.x, homeW.y + Math.sin(a) * rr - leader.y, 70);
      return;
    }
    // Park beside it, below, so it shows above you clear of the panel: close while settling or
    // taking sparks in, farther once home, so new sparks wait in orbit where you can see them.
    if (settled && H.waitingCount() >= 5) pilot.taking = true;
    if (H.waitingCount() === 0) pilot.taking = false;
    const gap = !settled ? 75 : pilot.taking ? 20 : 165;
    const px = homeW.x - leader.x;
    const py = homeW.y + homeW.r + gap - leader.y;
    const pd = Math.hypot(px, py);
    if (pd < 25) {
      if (leader.speed > 8) play.queue({ t: 'brake', on: true });
      else play.queue({ t: 'brake', on: false });
      return;
    }
    play.queue({ t: 'brake', on: false });
    push(px, py, Math.min(240, 30 + (pd - 25) * 0.45));
  }
  const setPilot = (on: boolean): void => {
    pilot.on = on;
    $('pilot').setAttribute('aria-pressed', String(on));
    if (!on) play.queue({ t: 'brake', on: false });
    if (on) {
      // Out far enough to see home and its orbit together.
      const camera = H.getCamera();
      if (camera && !zoomMove.on) camera.zoom = Math.min(camera.zoom, 1.1);
      hint('Show me: flies to the planet and settles it, then waits a little way off as new sparks gather round home, and goes in to take them. Touch the screen to take over.');
    }
  };
  $('pilot').addEventListener('click', () => setPilot(!pilot.on));
  host.addEventListener('pointerdown', () => {
    if (pilot.on) setPilot(false);
  });

  /* ============ the panel ============ */
  const setPressed = (attr: string, value: string): void => {
    document.querySelectorAll<HTMLButtonElement>(`[data-${attr}]`).forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset[attr] === value));
    });
  };
  const showNotes = (): void => {
    $('note-start').textContent = NOTES.start[P.start];
    $('note-settle').textContent = NOTES.settle[P.settle];
    $('note-home').textContent = NOTES.home[P.home];
    $('note-birth').textContent = NOTES.birth[P.birth];
  };
  let hintTimer = 0;
  function hint(text: string): void {
    if (!text) return;
    const h = $('hint');
    h.textContent = text;
    h.style.opacity = '1';
    clearTimeout(hintTimer);
    hintTimer = window.setTimeout(() => (h.style.opacity = '0'), 5200);
  }
  type SegKey = 'start' | 'settle' | 'home' | 'birth';
  const bindSeg = (attr: SegKey): void => {
    setPressed(attr, P[attr]);
    document.querySelectorAll<HTMLButtonElement>(`[data-${attr}]`).forEach((b) => {
      b.addEventListener('click', () => {
        (P as Record<SegKey, string>)[attr] = b.dataset[attr] ?? '';
        setPressed(attr, P[attr]);
        save();
        if (attr === 'start') {
          location.reload();
          return;
        }
        applyConfig();
        hint(NOTES[attr][P[attr] as never]);
        showNotes();
      });
    });
  };
  bindSeg('start');
  bindSeg('settle');
  bindSeg('home');
  bindSeg('birth');
  showNotes();

  const zoomBtn = $('zoomout');
  zoomBtn.setAttribute('aria-pressed', String(P.zoomOut));
  zoomBtn.addEventListener('click', () => {
    P.zoomOut = !P.zoomOut;
    zoomBtn.setAttribute('aria-pressed', String(P.zoomOut));
    save();
  });

  const fmt = {
    s: (v: number) => `every ${v < 10 ? v.toFixed(1) : Math.round(v)} s`,
    n: (v: number) => `${Math.round(v)} sparks`,
    px: (v: number) => `${Math.round(v).toLocaleString('en')} px`,
    secs: (v: number) => `${v.toFixed(1)} s`,
  };
  type NumKey = 'every' | 'holds' | 'stay' | 'reach' | 'holdTime' | 'light';
  const slider = (id: string, key: NumKey, show: (v: number) => string): void => {
    const input = $(`s-${id}`) as HTMLInputElement;
    const out = $(`o-${id}`);
    input.value = String(P[key]);
    out.textContent = show(P[key]);
    input.addEventListener('input', () => {
      P[key] = Number(input.value);
      out.textContent = show(P[key]);
      applyConfig();
    });
    input.addEventListener('change', save);
  };
  slider('every', 'every', fmt.s);
  slider('holds', 'holds', fmt.n);
  slider('stay', 'stay', (v) => (v === 0 ? 'none' : fmt.n(v)));
  slider('reach', 'reach', fmt.px);
  slider('hold', 'holdTime', fmt.secs);
  slider('light', 'light', fmt.px);

  $('settlenow').addEventListener('click', () => {
    if (H.S.phase === 'home') {
      H.unsettle();
      hint('Empty again: settle it once more to see the moment.');
    } else H.settle(followers());
  });
  $('fill').addEventListener('click', () => {
    if (H.S.phase !== 'home') H.settle(followers());
    const k = H.CONFIG.every;
    H.CONFIG.every = 0.25;
    setTimeout(() => (H.CONFIG.every = k), 250 * (P.holds + 4));
    hint(`Home makes sparks fast until ${P.holds} wait (it then makes none until some leave, OUT-15).`);
  });
  $('restart').addEventListener('click', () => location.reload());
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
  let last = performance.now();
  setInterval(() => {
    sim.queries.getLeader(leader);
    let flock = 0;
    for (let i = 0; i < state.sparkCount; i++) {
      const g = state.group[i] ?? GONE;
      if (g < 32) flock++;
    }
    const surface = Math.max(0, Math.hypot(homeW.x - leader.x, homeW.y - leader.y) - homeW.r);
    const S = H.S;
    $('where').innerHTML =
      S.phase === 'home'
        ? `<b>Home</b> · ${H.waitingCount()} of ${P.holds} waiting${H.waitingCount() >= P.holds ? ' (full)' : ` · next ${Math.max(0, Math.ceil(S.next))} s`}`
        : S.progress > 0.01
          ? `<b>Settling</b> · ${Math.round(S.progress * 100)}%`
          : `<b>An empty planet</b> · ${Math.round(surface).toLocaleString('en')} px`;
    $('flock').textContent = `${flock} sparks with you`;
    const now = performance.now();
    $('fps').textContent = String(Math.round((frames * 1000) / (now - last)));
    frames = 0;
    last = now;
  }, 300);
  const count = (): void => {
    frames++;
    requestAnimationFrame(count);
  };
  requestAnimationFrame(count);
  hint(
    P.start === 'beside'
      ? 'You and 9 sparks, beside an empty planet: the only thing near. Make it yours, or tap Show me.'
      : P.start === 'near'
        ? 'You and 9 sparks. An empty planet is near, the only thing close: pinch out to find it, or tap Show me.'
        : 'You and 9 sparks, drifting. Something is out there in the dark ahead, or tap Show me.',
  );
}

boot().catch((error: unknown) => {
  console.error('UI-019 failed to start', error);
  document.body.dataset['boot'] = 'error';
});
