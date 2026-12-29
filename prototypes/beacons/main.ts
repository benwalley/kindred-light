/**
 * Mockup UI-017 rev 3: beacons and the dark (PH4.3, WLD-10 to WLD-13, DEC-0114). This is the real
 * game, booted as src/main.ts boots it: the sim, the rings (UI-016 rev 2 as built), the Aurora sky,
 * the Orbits flock, Lead and Send, loose motes and the pool. Two layers are added by build.mjs:
 * darkness.ts (mockup UI-018's, as the owner chose: the Cloud edge, Dim where you have been, black
 * where you have never been, a large bright area round your groups and your planet) and
 * beacons.ts (beacons that light a round area for good, with a wave). Two switches:
 * - Beacon: how a beacon looks dead, half fed and lit (Ember, Ring, Crystal).
 * - Feed: how the pool goes in (Near: pass close; Stop: stop beside it; Card: tap it in Send).
 * More has the numbers, the zoom out when a beacon lights, and the spark count.
 * Built by build.mjs.
 */
import { RendererType } from 'pixi.js';
import { createLoop } from '../../src/app/loop';
import { startPlay, type Play } from '../../src/app/play';
import { createQuality } from '../../src/app/quality/quality';
import { createTuning } from '../../src/config/tuning';
import { localDevicePrefs } from '../../src/platform/device-prefs';
import { createDisplay } from '../../src/render/display';
import { createGroupList, createLeaderSummary, createRockList, createSim } from '../../src/sim';
import { createState } from '../../src/sim/state';
import * as B from './beacons';
import { DARK, OPTS } from './darkness';

const KEY = 'ui017r3';
const SEED = 20261228;
const LOOK_IDS: B.LookId[] = ['ember', 'ring', 'crystal'];
const FEED_IDS: B.FeedId[] = ['near', 'stop', 'card'];
const SPARKS = ['10', '100', '1000'];

const DEF = {
  look: 'ring' as B.LookId,
  feed: 'stop' as B.FeedId,
  zoomOut: true,
  size: 3,
  radius: 2600,
  cost: 3000,
  rate: 500,
  reach: 260,
  /** You see this far round each group, px (rev 3: half of rev 2's 1,250). */
  sight: 625,
  /** Where you have been: this much of the light (rev 3: as bright as where you are). */
  beenLight: 1,
  /** Round your planet, px past its surface. */
  planetLight: 1500,
  sparks: '10',
  /** Light in the pool at the start (enough to finish the first, half-full beacon). */
  pool: 2500,
  cruise: 240,
};
type Options = typeof DEF;
let P: Options = { ...DEF };
let saved: B.Saved = { fills: {}, lit: [] };
try {
  const stored = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { p?: Partial<Options>; b?: B.Saved } | null;
  if (stored?.p) P = { ...DEF, ...stored.p };
  if (stored?.b && typeof stored.b === 'object') saved = { fills: stored.b.fills ?? {}, lit: stored.b.lit ?? [] };
  if (!LOOK_IDS.includes(P.look)) P.look = DEF.look;
  if (!FEED_IDS.includes(P.feed)) P.feed = DEF.feed;
  if (!SPARKS.includes(P.sparks)) P.sparks = DEF.sparks;
} catch {
  /* no storage */
}
const save = (): void => {
  try {
    localStorage.setItem(KEY, JSON.stringify({ p: P, b: saved }));
  } catch {
    /* no storage */
  }
};
const applyConfig = (): void => {
  Object.assign(B.CONFIG, {
    look: P.look,
    feed: P.feed,
    zoomOut: P.zoomOut,
    size: P.size,
    radius: P.radius,
    cost: P.cost,
    rate: P.rate,
    reach: P.reach,
  });
  OPTS.edge = 'cloud';
  OPTS.been = 'dim';
  OPTS.memory = 'remember';
  OPTS.beenLight = P.beenLight;
  OPTS.dark = 0;
};
applyConfig();

const $ = (id: string): HTMLElement => document.getElementById(id) as HTMLElement;
const params = new URLSearchParams(location.search);
const reducedMotion = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;

const NOTES = {
  look: {
    ember: 'Beacon: Ember. A dark round body with a thin cool rim; a gold heart grows in it as you feed it; lit, it shines warm white.',
    ring: 'Beacon: Ring. A dark core in a ring of 12 segments that light gold one by one as you feed it, so a half-fed beacon reads at a glance (WLD-12); lit, the ring closes and the core shines.',
    crystal: 'Beacon: Crystal. A dark diamond that fills with gold from the bottom as you feed it; lit, it shines with four thin rays.',
  } satisfies Record<B.LookId, string>,
  feed: {
    near: 'Feed: Near. Fly close and the pool flows in on its own while you are near; fly away and it keeps what it has.',
    stop: 'Feed: Stop. Stop beside it (hold a finger still to brake, as anywhere) and the pool flows in while you stay; passing by takes nothing.',
    card: 'Feed: Card. In Send, tap the beacon: a small card shows how full it is, with Feed. Feed pours the pool while your spark is near (DEC-0067 allows small cards in Send).',
  } satisfies Record<B.FeedId, string>,
};

function mockTuning(): ReturnType<typeof createTuning> {
  const tuning = createTuning();
  // Only your empty planet near home (DEC-0110); it is bright, so the lit zone goes.
  (tuning.field as { hearthRadius: number }).hearthRadius = 0;
  (tuning.heal as { zoneRadius: number }).zoneRadius = 0;
  (tuning.flock as { count: number }).count = Number(P.sparks);
  return tuning;
}

async function boot(): Promise<void> {
  const host = $('game');
  const display = await createDisplay(host);
  const tuning = mockTuning();
  const zoom = Number(params.get('zoom'));
  if (zoom > 0) (tuning.camera as { zoomStart: number }).zoomStart = zoom;
  const state = createState({
    sparks: tuning.flock.count,
    seed: SEED,
    startRadius: tuning.flock.startRadius,
    startX: tuning.flock.startX,
  });
  state.pool = P.pool;
  // ?x=&y=: start the flock there (for checking a region's edge).
  const at = [Number(params.get('x') ?? 0), Number(params.get('y') ?? 0)];
  for (let i = 0; i < state.sparkCount; i++) {
    state.posX[i] = (state.posX[i] ?? 0) + (at[0] ?? 0);
    state.posY[i] = (state.posY[i] ?? 0) + (at[1] ?? 0);
  }
  const sim = createSim({ tuning, state });
  const rocks = createRockList(512);
  B.setWorld({
    homeX: tuning.field.startPlanetX,
    homeY: tuning.field.startPlanetY,
    saved,
    onSave: (s) => {
      saved = s;
      save();
    },
    clearOf: (x, y, r) => {
      sim.queries.getRocks(x - r - 160, y - r - 160, x + r + 160, y + r + 160, 0, rocks);
      for (let k = 0; k < rocks.count; k++) {
        const d = Math.hypot((rocks.x[k] ?? 0) - x, (rocks.y[k] ?? 0) - y);
        if (d < r + (rocks.r[k] ?? 0)) return false;
      }
      return true;
    },
  });
  const leader = createLeaderSummary();
  const pool = {
    get: () => state.pool,
    take: (n: number) => {
      state.pool = Math.max(0, state.pool - n);
    },
  };
  /* ============ the dark (UI-018's) ============ */
  const groups = createGroupList();
  const home = { x: tuning.field.startPlanetX, y: tuning.field.startPlanetY, r: tuning.field.startPlanetRadius };
  let steps = 0;
  /** Marks where every group can see, ten times a second. */
  const markSight = (): void => {
    sim.queries.getGroups(groups);
    for (let k = 0; k < groups.count; k++) {
      const spread = Math.max(groups.radius[k] ?? 0, (groups.spread[k] ?? 0) * 1.5);
      DARK.mark(groups.cx[k] ?? 0, groups.cy[k] ?? 0, P.sight + spread);
    }
  };
  /** The bright places this frame: your planet, round each group, and lit beacons. */
  const placeSources = (): void => {
    const s = DARK.sources;
    s.length = 0;
    s.push({ x: home.x, y: home.y, r: home.r + P.planetLight });
    sim.queries.getGroups(groups);
    for (let k = 0; k < groups.count; k++) {
      const spread = Math.max(groups.radius[k] ?? 0, (groups.spread[k] ?? 0) * 1.5);
      s.push({ x: groups.cx[k] ?? 0, y: groups.cy[k] ?? 0, r: P.sight + spread });
    }
    B.pushLit(s, innerWidth, innerHeight);
  };
  // Home is where you start: you have been there.
  DARK.mark(home.x, home.y, home.r + P.planetLight);

  const loop = createLoop(
    {
      step: () => {
        if (sim.halted) return;
        if (pilot.on) fly();
        play.step();
        if (steps++ % 12 === 0) markSight();
        sim.queries.getLeader(leader);
        B.setYou(leader.x, leader.y);
        B.step(1 / 120, leader, pool);
        const lit = B.takeJustLit();
        if (lit) onLit(lit);
      },
      render: (alpha) => {
        moment();
        placeSources();
        play.render(alpha);
        display.render();
      },
    },
    tuning,
  );
  const quality = createQuality({
    tuning,
    prefs: localDevicePrefs('/ui017/'),
    webgl: display.renderer.type === RendererType.WEBGL,
  });
  const play: Play = startPlay(host, display, sim, loop, tuning, () => quality.tier);
  loop.onFrame((frame) => quality.frame(frame, play.skyDraws.atOnce));
  loop.start();
  (window as unknown as { ui017: unknown }).ui017 = { B, leader, state, play, DARK };

  /* ============ the moment's zoom out ============ */
  const zoomMove = { on: false, t: 0, from: 1, to: 1, last: 0 };
  const camRange = tuning.camera as { zoomMin: number };
  const zoomMinGame = camRange.zoomMin;
  function onLit(r: B.Region): void {
    hint(r.home ? '' : 'Lit for good. The region heals your flock slowly, and the Gloom can’t grow there (PH5).');
    const camera = B.getCamera();
    if (!camera || !P.zoomOut || reducedMotion()) return;
    zoomMove.on = true;
    zoomMove.t = 0;
    zoomMove.from = camera.zoom;
    // Past the farthest a pinch goes, for this moment only, so the whole region shows.
    zoomMove.to = Math.max(0.04, Math.min(camera.zoom, B.regionZoom(innerWidth, innerHeight)));
    camRange.zoomMin = Math.min(zoomMinGame, zoomMove.to);
    zoomMove.last = performance.now();
  }
  function endZoom(): void {
    zoomMove.on = false;
    const camera = B.getCamera();
    if (camera) camera.zoom = Math.max(camera.zoom, zoomMinGame);
    camRange.zoomMin = zoomMinGame;
  }
  function moment(): void {
    if (!zoomMove.on) return;
    const camera = B.getCamera();
    if (!camera) return;
    const now = performance.now();
    zoomMove.t += Math.min(0.1, (now - zoomMove.last) / 1000);
    zoomMove.last = now;
    const { t, from, to } = zoomMove;
    const ease = (u: number): number => u * u * (3 - 2 * u);
    // Out, hold while the wave sweeps (it waits 1 s, then takes 2.8 s), back.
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
    // Eased in log space, so it moves at an even pace however far out it goes.
    camera.zoom = Math.exp(Math.log(from) + (Math.log(to) - Math.log(from)) * k);
  }
  window.addEventListener('pointerdown', () => zoomMove.on && endZoom(), { capture: true });

  /* ============ Show me ============ */
  const pilot = { on: false, step: 0, wait: 0, target: undefined as B.Region | undefined };
  /** The nearest beacon not yet lit, looking out ring by ring of cells. */
  const nextBeacon = (): B.Region | undefined => {
    const s = B.CONFIG.size * B.CONFIG.screen;
    const ccx = Math.floor(leader.x / s + 0.5);
    const ccy = Math.floor(leader.y / s + 0.5);
    let best: B.Region | undefined;
    let bestD = Infinity;
    for (let ring = 0; ring <= 3 && !best; ring++)
      for (let dy = -ring; dy <= ring; dy++)
        for (let dx = -ring; dx <= ring; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
          const r = B.regionOf(ccx + dx, ccy + dy);
          if (r.home || r.lit) continue;
          const d = Math.hypot(r.x - leader.x, r.y - leader.y);
          if (d < bestD) {
            bestD = d;
            best = r;
          }
        }
    return best;
  };
  function fly(): void {
    if (play.mode !== 'lead') {
      if (pilot.step++ % 60 === 0) play.queue({ t: 'mode', mode: 'lead' });
      return;
    }
    if (pilot.step++ % 30 !== 0) return;
    if (pilot.wait > 0) {
      pilot.wait -= 0.25;
      return;
    }
    if (!pilot.target || pilot.target.lit) {
      if (pilot.target?.lit) {
        pilot.target = undefined;
        pilot.wait = 7;
        return;
      }
      pilot.target = nextBeacon();
      if (!pilot.target) return;
    }
    const r = pilot.target;
    // Park just below it, so it shows above your spark, clear of the panel.
    const park = Math.min(B.CONFIG.reach * 0.5, 120);
    const dx = r.x - leader.x;
    const dy = r.y + park - leader.y;
    const d = Math.hypot(dx, dy) || 1;
    const close = 40;
    if (d < close) {
      // Arrived: stop beside it and feed.
      if (leader.speed > 8) play.queue({ t: 'brake', on: true });
      else {
        play.queue({ t: 'brake', on: false });
        if (state.pool < 1) {
          state.pool += B.CONFIG.cost;
          hint('Show me tops up the pool, as gathering motes would.');
        }
        if (P.feed === 'card' && !(B.card.region === r && B.card.on)) openCard(r, true);
      }
      return;
    }
    play.queue({ t: 'brake', on: false });
    const want = Math.min(P.cruise, 30 + (d - close) * 0.45);
    const ux = (dx / d) * want - leader.velX;
    const uy = (dy / d) * want - leader.velY;
    let pushes = Math.min(14, Math.hypot(ux, uy) / tuning.lead.kick);
    const angle = Math.atan2(uy, ux);
    while (pushes > 0.05) {
      play.queue({ t: 'thrust', angle, strength: Math.min(1, pushes) });
      pushes -= 1;
    }
  }
  const setPilot = (on: boolean): void => {
    pilot.on = on;
    pilot.target = undefined;
    pilot.wait = 0;
    $('pilot').setAttribute('aria-pressed', String(on));
    if (!on) play.queue({ t: 'brake', on: false });
    if (on) hint('Show me: flies to the nearest beacon, feeds it and lights it, then the next. Touch the screen to take over.');
  };
  $('pilot').addEventListener('click', () => setPilot(!pilot.on));
  host.addEventListener('pointerdown', () => {
    if (pilot.on) setPilot(false);
  });

  /* ============ Card (Feed: Card) ============ */
  const cardEl = $('card');
  const segs = $('card-segs');
  for (let i = 0; i < 12; i++) segs.appendChild(document.createElement('i'));
  function openCard(r: B.Region, feed = false): void {
    B.card.region = r;
    B.card.on = feed;
    cardEl.classList.add('on');
    paintCard();
  }
  function closeCard(): void {
    B.card.region = undefined;
    B.card.on = false;
    cardEl.classList.remove('on');
  }
  function paintCard(): void {
    const r = B.card.region;
    if (!r) return;
    if (P.feed !== 'card' || play.mode !== 'send') {
      if (!pilot.on || P.feed !== 'card') {
        closeCard();
        return;
      }
    }
    const f = Math.min(1, r.fill / B.CONFIG.cost);
    [...segs.children].forEach((el, i) => {
      (el as HTMLElement).style.setProperty('--f', String(Math.max(0, Math.min(1, f * 12 - i))));
    });
    const near = Math.hypot(r.x - leader.x, r.y - leader.y) < B.CONFIG.reach;
    const btn = $('card-feed') as HTMLButtonElement;
    btn.textContent = r.lit ? 'Lit' : B.card.on ? 'Stop' : 'Feed';
    btn.disabled = r.lit;
    $('card-note').textContent = r.lit
      ? 'Lit for good.'
      : !near
        ? 'Bring your spark close to feed it.'
        : state.pool < 1
          ? 'Your pool is empty: gather motes.'
          : B.card.on
            ? 'Feeding from your pool…'
            : 'Feed it from your pool.';
    const at = play.toScreen(r.x, r.y);
    const wCard = cardEl.offsetWidth;
    const x = Math.max(8, Math.min(innerWidth - wCard - 8, at.x - wCard / 2));
    const above = at.y - cardEl.offsetHeight - 34;
    const y = above >= 70 ? above : at.y + 40;
    cardEl.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  }
  $('card-feed').addEventListener('click', () => {
    B.card.on = !B.card.on;
    paintCard();
  });
  $('card-close').addEventListener('click', closeCard);
  /** Send, Feed: Card: a tap on a beacon opens its card, before the game sees the tap. */
  const hitBeacon = (x: number, y: number): B.Region | undefined => {
    const camera = B.getCamera();
    if (!camera) return undefined;
    const s = B.CONFIG.size * B.CONFIG.screen;
    const ccx = Math.floor(camera.x / s + 0.5);
    const ccy = Math.floor(camera.y / s + 0.5);
    const reach = Math.max(30, 18 * camera.zoom * 1.7);
    for (let dy = -2; dy <= 2; dy++)
      for (let dx = -2; dx <= 2; dx++) {
        const r = B.regionOf(ccx + dx, ccy + dy);
        if (r.home) continue;
        const at = play.toScreen(r.x, r.y);
        if (Math.hypot(at.x - x, at.y - y) < reach) return r;
      }
    return undefined;
  };
  let press: { id: number; x: number; y: number; t: number; r: B.Region } | undefined;
  window.addEventListener(
    'pointerdown',
    (e) => {
      if (P.feed !== 'card' || play.mode !== 'send' || e.target !== host.querySelector('canvas')) return;
      const r = hitBeacon(e.clientX, e.clientY);
      if (!r) return;
      press = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), r };
      e.stopPropagation();
    },
    { capture: true },
  );
  for (const type of ['pointermove', 'pointerup', 'pointercancel'] as const)
    window.addEventListener(
      type,
      (e) => {
        if (!press || e.pointerId !== press.id) return;
        e.stopPropagation();
        if (type === 'pointerup') openCard(press.r);
        if (type !== 'pointermove') press = undefined;
      },
      { capture: true },
    );

  /* ============ the panel ============ */
  const setPressed = (attr: string, value: string): void => {
    document.querySelectorAll<HTMLButtonElement>(`[data-${attr}]`).forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset[attr] === value));
    });
  };
  const showNotes = (): void => {
    $('note-look').textContent = NOTES.look[P.look];
    $('note-feed').textContent = NOTES.feed[P.feed];
  };
  let hintTimer = 0;
  function hint(text: string): void {
    if (!text) return;
    const h = $('hint');
    h.textContent = text;
    h.style.opacity = '1';
    clearTimeout(hintTimer);
    hintTimer = window.setTimeout(() => (h.style.opacity = '0'), 4600);
  }
  const bindSeg = <K extends 'look' | 'feed'>(attr: K): void => {
    setPressed(attr, P[attr]);
    document.querySelectorAll<HTMLButtonElement>(`[data-${attr}]`).forEach((b) => {
      b.addEventListener('click', () => {
        const v = b.dataset[attr] as Options[K];
        P[attr] = v;
        setPressed(attr, v);
        applyConfig();
        if (attr === 'look') hint(NOTES.look[P.look]);
        if (attr === 'feed') {
          hint(NOTES.feed[P.feed]);
          if (P.feed !== 'card') closeCard();
        }
        showNotes();
        save();
      });
    });
  };
  bindSeg('look');
  bindSeg('feed');
  showNotes();

  const zoomBtn = $('zoomout');
  zoomBtn.setAttribute('aria-pressed', String(P.zoomOut));
  zoomBtn.addEventListener('click', () => {
    P.zoomOut = !P.zoomOut;
    zoomBtn.setAttribute('aria-pressed', String(P.zoomOut));
    applyConfig();
    save();
  });
  document.querySelectorAll<HTMLButtonElement>('[data-sparks]').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset['sparks'] === P.sparks));
    b.addEventListener('click', () => {
      P.sparks = b.dataset['sparks'] ?? '10';
      save();
      location.reload();
    });
  });

  const fmt = {
    px: (v: number) => `${Math.round(v).toLocaleString('en')} px`,
    light: (v: number) => `${Math.round(v).toLocaleString('en')}`,
    rate: (v: number) => `${Math.round(v)}/s`,
    pct: (v: number) => `${Math.round(v * 100)}%`,
    screens: (v: number) => `${v.toFixed(1)} screens`,
    speed: (v: number) => `${Math.round(v)} px/s`,
  };
  type NumKey = 'size' | 'radius' | 'cost' | 'rate' | 'reach' | 'sight' | 'beenLight' | 'planetLight' | 'cruise';
  const slider = (id: string, key: NumKey, show: (v: number) => string, after?: () => void): void => {
    const input = $(`s-${id}`) as HTMLInputElement;
    const out = $(`o-${id}`);
    input.value = String(P[key]);
    out.textContent = show(P[key]);
    input.addEventListener('input', () => {
      P[key] = Number(input.value);
      out.textContent = show(P[key]);
      applyConfig();
      after?.();
    });
    input.addEventListener('change', save);
  };
  slider('size', 'size', fmt.screens, () => B.forget());
  slider('radius', 'radius', fmt.px);
  slider('cost', 'cost', fmt.light);
  slider('rate', 'rate', fmt.rate);
  slider('reach', 'reach', fmt.px);
  slider('sight', 'sight', fmt.px);
  slider('been', 'beenLight', fmt.pct);
  slider('planet', 'planetLight', fmt.px);
  slider('cruise', 'cruise', fmt.speed);
  $('forget').addEventListener('click', () => {
    DARK.forget();
    DARK.mark(home.x, home.y, home.r + P.planetLight);
    hint('Everywhere you have been is forgotten: the unknown is black again.');
  });

  $('addlight').addEventListener('click', () => {
    state.pool += 2000;
    hint('+2,000 light in your pool, as a drift of 20 motes gives.');
  });
  $('unlight').addEventListener('click', () => {
    B.unlightAll();
    closeCard();
    hint('Every beacon is dark again; the first one starts half full.');
  });
  $('reset').addEventListener('click', () => {
    P = { ...DEF };
    saved = { fills: {}, lit: [] };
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
    const s = B.CONFIG.size * B.CONFIG.screen;
    const here = B.regionOf(Math.floor(leader.x / s + 0.5), Math.floor(leader.y / s + 0.5));
    // Home's light and lit beacons' (not the light round your own groups).
    const inLit = DARK.sources.some(
      (src, i) => (i === 0 || i > groups.count) && Math.hypot(src.x - leader.x, src.y - leader.y) < src.r,
    );
    $('where').innerHTML = `<b>${inLit ? 'In the light' : 'Out exploring'}</b> · pool ${Math.round(state.pool).toLocaleString('en')}`;
    const n = B.feeding.nearest;
    $('beacon').textContent = n
      ? `beacon ${Math.round((n.fill / B.CONFIG.cost) * 100)}% · ${fmt.px(B.feeding.nearestD)}${B.feeding.region ? ' · feeding' : ''}`
      : here.home
        ? 'home region'
        : 'no dark beacon near';
    const now = performance.now();
    $('fps').textContent = String(Math.round((frames * 1000) / (now - last)));
    frames = 0;
    last = now;
  }, 400);
  setInterval(() => {
    if (B.card.region) paintCard();
  }, 100);
  const count = (): void => {
    frames++;
    requestAnimationFrame(count);
  };
  requestAnimationFrame(count);
  hint('Round you and your planet is bright, where you have been stays dim, the unknown is black. A beacon waits out there, half full: feed it from your pool, or tap Show me.');
}

boot().catch((error: unknown) => {
  console.error('UI-017 failed to start', error);
  document.body.dataset['boot'] = 'error';
});
