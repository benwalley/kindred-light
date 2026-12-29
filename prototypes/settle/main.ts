/**
 * Mockup UI-019 rev 7: your first planet (PH4.4, WLD-20, OUT-02, DEC-0110, DEC-0119, DEC-0120). This
 * is the real game, booted as src/main.ts boots it, as built through PH4.3: the sim, the rings,
 * the Aurora sky, the Orbits flock, Lead and Send, loose motes and the pool, beacons and the dark.
 * A new game: you and 9 sparks near one empty planet, the only thing close by; no hearth and no
 * lit zone. settle.ts (hooked in by build.mjs) draws the planet, its ring of sparks and the waves.
 *
 * The planet card (DEC-0119): in Lead, while you orbit the planet (CTL-20), tap it. Put sparks on
 * it (one settles it: a gold ring closes, then it glows as home and its light spreads as a wave of
 * energy), or take its sparks off into a new group or a group orbiting there. Home buds a spark
 * every 10 s while fewer than 20 are on it. The wave is smoke coloured only at its outer edge
 * (smoke.ts). Rev 4: Wisps only; it fades out before the light stops; the zoom out runs with the
 * light instead of first; and the edge is Gold, Blue or Both. Rev 5: it bursts out a little
 * more gently, fades a second sooner, the view comes back 1.5 s sooner, and the edge is gold with
 * a full blue trail. Rev 6: the smoke ends exactly as the light reaches its edge. Rev 7:
 * the owner's own numbers: Burst 1.9, Spreads in 2 s, Fades over 1.5 s, Holds out 0.5 s, Trail 100%. On home and lit beacons. Also rev 5: the card stays in one place, shows how many
 * it takes to take the planet, and opens from a tap in Send too; the planet's sparks are smaller
 * and move almost as one; no ring on its edge; a spark of light grows inside a filling beacon.
 * Built by build.mjs.
 */
import { RendererType } from 'pixi.js';
import { createLoop } from '../../src/app/loop';
import { startPlay, type Play } from '../../src/app/play';
import { createQuality } from '../../src/app/quality/quality';
import { createTuning } from '../../src/config/tuning';
import { localDevicePrefs } from '../../src/platform/device-prefs';
import { createDisplay } from '../../src/render/display';
import { createBeaconList, createGroupList, createLeaderSummary, createSim } from '../../src/sim';
import { nextGroupColour, nextGroupName } from '../../src/sim/groups/names';
import { createState, GroupKind, MAX_GROUPS } from '../../src/sim/state';
import * as H from './settle';
import * as Smoke from './smoke';

const KEY = 'ui019r7';
const SEED = 20261228;
const START_IDS: H.StartId[] = ['beside', 'near', 'far'];
/** You and 9 others (DEC-0110: about 10). */
const SPARKS = 10;
/** Sparks kept out of play for home to make: more than the most `holds` can be. */
const RESERVE = 60;
const GONE = 254;
/** Your leader orbits the planet within this of its surface, px (CTL-20 orbits 24 px up). */
const ORBIT_NEAR = 75;

const DEF = {
  start: 'near' as H.StartId,
  trail: 1,
  /** How the light bursts out: 3 was rev 4's (fast first, slow to finish), 1 is even. */
  burst: 1.9,
  /** Seconds the light takes to spread (rev 4's 2.8). */
  spread: 2,
  /** Sparks it takes to settle the planet (the first needs 1). */
  need: 1,
  /** The wave fades over its last this many seconds, gone exactly as the light reaches its edge. */
  fadeLen: 1.5,
  /** After the light has spread and the zoom with it, the view holds this long, s, then eases back. */
  hold: 0.5,
  zoomOut: true,
  every: 10,
  holds: 20,
  settleTime: 2.5,
  light: 1500,
};
type Options = typeof DEF;
let P: Options = { ...DEF };
try {
  const stored = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Options> | null;
  if (stored) P = { ...DEF, ...stored };
  if (!START_IDS.includes(P.start)) P.start = DEF.start;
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
/** The game's beacon numbers, once booted, so the sliders reach them too. */
let beaconTuning: { holdTime: number; waveTime: number; outTime: number } | null = null;
const applyConfig = (): void => {
  Object.assign(Smoke.SMOKE, { style: 'wisps', blue: 0, trail: P.trail, fadeLen: P.fadeLen });
  Smoke.SMOKE.waveTime = P.spread;
  if (beaconTuning) Object.assign(beaconTuning, { holdTime: P.hold, waveTime: P.spread, outTime: P.spread });
  Object.assign(H.CONFIG, {
    burst: P.burst,
    waveTime: P.spread,
    need: P.need,
    every: P.every,
    holds: P.holds,
    settleTime: P.settleTime,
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
    near: 'Start: Near. You begin about 550 px away, inside your light but off screen: pinch out to find it.',
    far: 'Start: Far. You begin about 1,600 px away, drifting slowly toward it; it comes out of the dark as your light reaches it.',
  } satisfies Record<H.StartId, string>,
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
  // The beacons' wave takes as long as home's, and the zoom out runs with it (rev 4), not before it.
  const bt = tuning.beacons as { waveTime: number; waveDelay: number; outTime: number; holdTime: number };
  bt.waveDelay = 0;
  beaconTuning = bt;
  applyConfig();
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
  const beaconList = createBeaconList(64);
  const DT = 1 / 120;
  const surfaceOf = (x: number, y: number): number => Math.hypot(x - homeW.x, y - homeW.y) - homeW.r;
  const orbitingNow = (): boolean => play.mode === 'lead' && surfaceOf(leader.x, leader.y) < ORBIT_NEAR;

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
        H.step(DT, orbitingNow());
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

  /* ============ the moment's zoom out (home; beacons have the game's own) ============ */
  const zoomMove = { on: false, t: 0, from: 1, to: 1, last: 0 };
  const camRange = tuning.camera as { zoomMin: number };
  const zoomMinGame = camRange.zoomMin;
  function onSettled(): void {
    hint(`Home. It lights round it for good and heals your flock in its light, and buds a new spark every ${Math.round(P.every)} s while fewer than ${P.holds} are on it. Tap it while you orbit to take them off.`);
    closeCard();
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
    // Rev 4: out with the light, keeping its edge just inside the screen as it spreads.
    const out = H.CONFIG.waveTime;
    const hold = P.hold;
    const back = 1.8;
    let k: number;
    if (H.lightNow() < H.CONFIG.light && t < out + 1) {
      camera.zoom = Math.min(from, (to * (homeW.r + H.CONFIG.light)) / (homeW.r + H.lightNow()));
      zoomMove.t = Math.min(zoomMove.t, out);
      return;
    } else if (t < out) k = 1;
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

  /* ============ the planet card (DEC-0119) ============ */
  const card = {
    open: false,
    dir: 'on' as 'on' | 'off',
    n: 1,
    dest: 0,
    lastN: { on: 1, off: 1 },
    /** Where it was opened: in Lead while orbiting, or in Send from anywhere (rev 5). */
    mode: 'lead' as 'lead' | 'send',
    /** In Send, the group whose sparks go on. */
    from: 0,
  };
  const sparksOf = (g: number): number[] => {
    const out: number[] = [];
    for (let i = 0; i < state.sparkCount; i++) if (state.group[i] === g && i !== state.leader) out.push(i);
    return out;
  };
  /** In Send, your groups with sparks that can go on (your own spark stays with you). */
  const sources = (): { id: number; name: string; n: number }[] => {
    sim.queries.getGroups(groups);
    const out: { id: number; name: string; n: number }[] = [];
    for (let k = 0; k < groups.count; k++) {
      const id = groups.id[k] ?? 0;
      const n = sparksOf(id).length;
      if (n > 0) out.push({ id, name: state.groups.name[id] || (id === 0 ? 'Your flock' : 'Group'), n });
    }
    out.sort((a, b) => a.id - b.id);
    return out;
  };
  const cardEl = $('card');
  const nInput = $('card-n') as HTMLInputElement;
  /** Your sparks that can go onto it: your flock's, not you (DEC-0084: your spark stays). */
  const yourFollowers = (): number[] => {
    const out = sparksOf(card.mode === 'send' ? card.from : 0);
    out.sort((a, b) => surfaceOf(state.posX[a] ?? 0, state.posY[a] ?? 0) - surfaceOf(state.posX[b] ?? 0, state.posY[b] ?? 0));
    return out;
  };
  /** Your groups orbiting there (their middle near it): where sparks taken off can go. */
  const groupsHere = (): { id: number; name: string }[] => {
    sim.queries.getGroups(groups);
    const out: { id: number; name: string }[] = [];
    for (let k = 0; k < groups.count; k++) {
      const id = groups.id[k] ?? 0;
      if (surfaceOf(groups.cx[k] ?? 0, groups.cy[k] ?? 0) > 260) continue;
      out.push({ id, name: state.groups.name[id] || (id === 0 ? 'Your flock' : 'Group') });
    }
    out.sort((a, b) => a.id - b.id);
    return out;
  };
  const most = (): number => (card.dir === 'on' ? Math.min(yourFollowers().length, H.room()) : H.onPlanet());
  function openCard(dir?: 'on' | 'off', selectedNow?: ReadonlySet<number>): void {
    card.open = true;
    card.mode = play.mode === 'send' ? 'send' : 'lead';
    if (card.mode === 'send') {
      const have = sources();
      const pick = have.find((g) => selectedNow?.has(g.id)) ?? have[0];
      card.from = pick?.id ?? 0;
    }
    card.dir = dir ?? (H.onPlanet() > 0 && H.S.phase === 'home' ? 'off' : 'on');
    card.n = card.lastN[card.dir];
    card.dest = 0;
    cardEl.classList.add('on');
    paintCard();
  }
  function closeCard(): void {
    card.open = false;
    cardEl.classList.remove('on');
  }
  function paintCard(): void {
    if (!card.open) return;
    const S = H.S;
    $('card-title').textContent = S.phase === 'empty' ? 'An empty planet' : S.phase === 'settling' ? 'Settling…' : 'Home';
    const need = P.need;
    const coming = H.onPlanet() + H.S.landers.length;
    $('card-sub').textContent =
      S.phase === 'empty'
        ? coming > 0
          ? `${coming} of ${need} on their way or on it`
          : 'Put sparks on it to make it yours.'
        : `${H.onPlanet()} on it · holds ${P.holds}${S.phase === 'home' ? ` · buds one every ${Math.round(P.every)} s` : ''}`;
    // How many it takes to take it (rev 5).
    const needEl = $('card-need');
    needEl.style.display = S.phase === 'empty' ? '' : 'none';
    needEl.innerHTML = `<span>To take it</span><b>${need} ${need === 1 ? 'spark' : 'sparks'}</b>`;
    // In Send, which group's sparks go on.
    const fromEl = $('card-from');
    if (card.mode === 'send' && card.dir === 'on') {
      const have = sources();
      if (!have.some((g) => g.id === card.from)) card.from = have[0]?.id ?? 0;
      fromEl.innerHTML = '';
      for (const g of have) {
        const b = document.createElement('button');
        b.textContent = `${g.name} · ${g.n}`;
        b.setAttribute('aria-pressed', String(card.from === g.id));
        b.addEventListener('click', () => {
          card.from = g.id;
          paintCard();
        });
        fromEl.appendChild(b);
      }
      fromEl.style.display = have.length > 0 ? '' : 'none';
    } else fromEl.style.display = 'none';
    document.querySelectorAll<HTMLButtonElement>('[data-dir]').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset['dir'] === card.dir));
      b.disabled = b.dataset['dir'] === 'off' && H.onPlanet() === 0;
    });
    const max = most();
    nInput.max = String(Math.max(1, max));
    card.n = Math.max(max > 0 ? 1 : 0, Math.min(card.n, max));
    nInput.value = String(card.n);
    nInput.disabled = max <= 1;
    $('card-out').textContent = `${card.n} ${card.n === 1 ? 'spark' : 'sparks'}`;
    const dest = $('card-dest');
    if (card.dir === 'off') {
      const here = groupsHere();
      if (card.dest !== -1 && !here.some((g) => g.id === card.dest)) card.dest = here[0]?.id ?? -1;
      dest.innerHTML = '';
      for (const g of [...here, { id: -1, name: 'New group' }]) {
        const b = document.createElement('button');
        b.textContent = g.id === -1 ? 'New group' : `Join ${g.name}`;
        b.setAttribute('aria-pressed', String(card.dest === g.id));
        b.addEventListener('click', () => {
          card.dest = g.id;
          paintCard();
        });
        dest.appendChild(b);
      }
      dest.style.display = '';
    } else dest.style.display = 'none';
    const go = $('card-go') as HTMLButtonElement;
    go.disabled = card.n < 1;
    go.textContent =
      card.dir === 'on'
        ? S.phase === 'empty'
          ? coming + card.n >= need
            ? card.n === 1
              ? 'Settle it with 1 spark'
              : `Settle it with ${card.n}`
            : `Put ${card.n} on · ${need - coming - card.n} more needed`
          : `Put ${card.n} on`
        : `Take ${card.n} off`;
    $('card-note').textContent =
      card.dir === 'on' && max === 0
        ? H.room() === 0
          ? 'It’s full.'
          : card.mode === 'send'
            ? 'None of your groups has sparks to put on (your own spark stays with you).'
            : 'No sparks with you to put on (your own spark stays with you).'
        : card.mode === 'send' && card.dir === 'on'
          ? 'They fly there at a safe speed and settle into its ring.'
          : '';
    placeCard();
  }
  /** Rev 5: always in one place, just above the dock, whatever the planet does (it may cover it). */
  function placeCard(): void {
    const wCard = cardEl.offsetWidth;
    const hCard = cardEl.offsetHeight;
    const x = (innerWidth - wCard) / 2;
    const y = Math.max(70, innerHeight - $('dock').offsetHeight - hCard - 26);
    cardEl.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  }
  document.querySelectorAll<HTMLButtonElement>('[data-dir]').forEach((b) =>
    b.addEventListener('click', () => {
      card.dir = b.dataset['dir'] === 'off' ? 'off' : 'on';
      card.n = card.lastN[card.dir];
      paintCard();
    }),
  );
  nInput.addEventListener('input', () => {
    card.n = Number(nInput.value);
    card.lastN[card.dir] = card.n;
    paintCard();
  });
  document.querySelectorAll<HTMLButtonElement>('[data-q]').forEach((b) =>
    b.addEventListener('click', () => {
      card.n = Math.max(1, Math.round(most() * Number(b.dataset['q'])));
      card.lastN[card.dir] = card.n;
      paintCard();
    }),
  );
  $('card-close').addEventListener('click', closeCard);
  $('card-go').addEventListener('click', () => go());
  function go(): void {
    if (card.dir === 'on') {
      H.putOn(yourFollowers().slice(0, card.n));
      if (H.S.phase === 'empty') hint('Your spark flies down to it…');
    } else {
      const ids = H.takeOff(card.n);
      if (ids.length === 0) return;
      if (card.dest >= 0) {
        for (const i of ids) state.group[i] = card.dest;
      } else newGroup(ids);
    }
    paintCard();
  }
  /** A new group of `ids`, going to a clear place beside the planet (as Split does, UI-007). */
  function newGroup(ids: number[]): void {
    const gs = state.groups;
    let slot = -1;
    for (let g = 1; g < MAX_GROUPS && slot < 0; g++) if (gs.kind[g] === GroupKind.free) slot = g;
    if (slot < 0) {
      for (const i of ids) state.group[i] = 0;
      return;
    }
    // Beside it, a quarter turn round from you, well clear of its surface.
    const a = Math.atan2(leader.y - homeW.y, leader.x - homeW.x) + Math.PI / 2;
    const d = homeW.r + 170;
    gs.name[slot] = nextGroupName(gs);
    gs.colour[slot] = nextGroupColour(gs, slot);
    gs.kind[slot] = GroupKind.goto;
    gs.x[slot] = homeW.x + Math.cos(a) * d;
    gs.y[slot] = homeW.y + Math.sin(a) * d;
    gs.arrived[slot] = 0;
    gs.into[slot] = -1;
    gs.leader[slot] = ids[0] ?? -1;
    gs.size[slot] = ids.length;
    for (const i of ids) state.group[i] = slot;
    hint(`${gs.name[slot]}: a new group of ${ids.length} beside home. Double tap for Send to move it.`);
  }
  // A tap on the planet you orbit, in Lead, opens its card. The game sees the tap too: in Lead a
  // single tap does nothing (a hold still brakes, a double tap still switches).
  let press: { id: number; x: number; y: number; t: number } | undefined;
  let lastTap = 0;
  window.addEventListener(
    'pointerdown',
    (e) => {
      lastTap = 0;
      if (e.target !== host.querySelector('canvas')) return;
      press = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() };
    },
    { capture: true },
  );
  window.addEventListener(
    'pointerup',
    (e) => {
      if (!press || e.pointerId !== press.id) return;
      const p = press;
      press = undefined;
      if (performance.now() - p.t > 300 || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 12) return;
      // In Lead while you orbit it; in Send from anywhere (rev 5).
      const mode = play.mode;
      if (mode === 'lead' && !orbitingNow()) return;
      const at = play.toScreen(homeW.x, homeW.y);
      const r = homeW.r * (H.getCamera()?.zoom ?? 1);
      if (Math.hypot(e.clientX - at.x, e.clientY - at.y) > r + 26) return;
      // The selection as it was before the game sees this tap.
      const selectedNow = new Set(H.selected);
      // Wait out a double tap, so switching mode never opens the card.
      const t = performance.now();
      lastTap = t;
      setTimeout(() => {
        if (lastTap === t && play.mode === mode) openCard(undefined, selectedNow);
      }, 300);
    },
    { capture: true },
  );
  let notOrbiting = 0;
  setInterval(() => {
    if (!card.open) return;
    // Switching mode closes it; in Lead, so does leaving orbit.
    if (play.mode !== card.mode && !pilot.on) {
      closeCard();
      return;
    }
    if (card.mode === 'lead' && !orbitingNow() && !pilot.on) {
      notOrbiting += 0.1;
      if (notOrbiting > 1.2) closeCard();
    } else notOrbiting = 0;
    paintCard();
  }, 100);

  /* ============ Show me ============ */
  const pilot = { on: false, step: 0, stage: 'approach', wait: 0 };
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
    pilot.wait += 0.25;
    const surface = surfaceOf(leader.x, leader.y);
    switch (pilot.stage) {
      case 'approach': {
        // In slowly toward it, from below; let go close in, so its orbit takes you (CTL-20).
        if (surface < 70) {
          pilot.stage = 'orbit';
          pilot.wait = 0;
          return;
        }
        const tx = homeW.x - leader.x;
        const ty = homeW.y + homeW.r + 40 - leader.y;
        push(tx, ty, Math.min(200, 15 + surface * 0.35));
        return;
      }
      case 'orbit':
        if ((H.S.orbiting && pilot.wait > 2) || pilot.wait > 7) {
          openCard('on');
          card.n = 1;
          paintCard();
          hint('Orbiting it: tap it and the planet card opens. One spark settles it.');
          pilot.stage = 'put';
          pilot.wait = 0;
        }
        return;
      case 'put':
        if (pilot.wait > 1.5) {
          go();
          pilot.stage = 'home';
          pilot.wait = 0;
        }
        return;
      case 'home':
        if (H.S.phase === 'home' && H.onPlanet() >= 4 && pilot.wait > 10) {
          openCard('off');
          card.n = 3;
          card.dest = -1;
          paintCard();
          pilot.stage = 'take';
          pilot.wait = 0;
        }
        return;
      case 'take':
        if (pilot.wait > 1.5) {
          go();
          closeCard();
          setPilot(false);
        }
        return;
    }
  }
  const setPilot = (on: boolean): void => {
    pilot.on = on;
    pilot.stage = 'approach';
    pilot.wait = 0;
    $('pilot').setAttribute('aria-pressed', String(on));
    if (on) {
      const camera = H.getCamera();
      if (camera && !zoomMove.on) camera.zoom = Math.min(camera.zoom, 1.5);
      hint('Show me: flies in until the planet’s orbit takes you, opens its card, settles it with one spark, waits while home buds a few, and takes 3 off as a new group. Touch to take over.');
    }
  };
  $('pilot').addEventListener('click', () => setPilot(!pilot.on));
  host.addEventListener('pointerdown', () => {
    if (pilot.on) setPilot(false);
  });

  /* ============ Light a beacon (to see its wave) ============ */
  $('beacon').addEventListener('click', () => {
    sim.queries.getLeader(leader);
    const reach = 9000;
    sim.queries.getBeacons(leader.x - reach, leader.y - reach, leader.x + reach, leader.y + reach, beaconList);
    let best = -1;
    let bestD = Infinity;
    for (let k = 0; k < beaconList.count; k++) {
      if (beaconList.lit[k] === 1) continue;
      const d = Math.hypot((beaconList.x[k] ?? 0) - leader.x, (beaconList.y[k] ?? 0) - leader.y);
      if (d < bestD) {
        bestD = d;
        best = k;
      }
    }
    if (best < 0) {
      hint('No dark beacon near.');
      return;
    }
    const bx = beaconList.x[best] ?? 0;
    const by = beaconList.y[best] ?? 0;
    if (play.mode !== 'lead') play.queue({ t: 'mode', mode: 'lead' });
    play.queue({ t: 'debugPool', amount: tuning.beacons.cost } as never);
    play.queue({ t: 'debugJump', x: bx, y: by + 150 } as never);
    play.queue({ t: 'brake', on: true });
    setTimeout(() => play.queue({ t: 'brake', on: false }), 2500);
    closeCard();
    hint('Jumped beside the nearest beacon with a full pool: stopped beside it, it fills and lights with the wave.');
  });

  /* ============ the panel ============ */
  const setPressed = (attr: string, value: string): void => {
    document.querySelectorAll<HTMLButtonElement>(`[data-${attr}]`).forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset[attr] === value));
    });
  };
  const showNotes = (): void => {
    $('note-start').textContent = NOTES.start[P.start];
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
  type SegKey = 'start';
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
        showNotes();
      });
    });
  };
  bindSeg('start');
  showNotes();
  $('replay').addEventListener('click', () => {
    if (H.S.phase !== 'home') {
      hint('Settle it first: orbit it and tap it.');
      return;
    }
    H.S.since = 0;
    onSettled();
  });

  const zoomBtn = $('zoomout');
  zoomBtn.setAttribute('aria-pressed', String(P.zoomOut));
  zoomBtn.addEventListener('click', () => {
    P.zoomOut = !P.zoomOut;
    zoomBtn.setAttribute('aria-pressed', String(P.zoomOut));
    (tuning.beacons as { zoomOut: number }).zoomOut = P.zoomOut ? 1 : 0;
    save();
  });
  (tuning.beacons as { zoomOut: number }).zoomOut = P.zoomOut ? 1 : 0;

  const fmt = {
    s: (v: number) => `every ${Math.round(v)} s`,
    n: (v: number) => `${Math.round(v)} sparks`,
    px: (v: number) => `${Math.round(v).toLocaleString('en')} px`,
    secs: (v: number) => `${v.toFixed(1)} s`,
  };
  type NumKey = 'every' | 'holds' | 'settleTime' | 'light' | 'trail' | 'burst' | 'fadeLen' | 'hold' | 'spread' | 'need';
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
  slider('settle', 'settleTime', fmt.secs);
  slider('light', 'light', fmt.px);
  slider('trail', 'trail', (v) => `${Math.round(v * 100)}%`);
  slider('burst', 'burst', (v) => (v >= 2.95 ? 'fast (rev 4)' : v <= 1.15 ? 'even' : v <= 1.75 ? 'gentle' : 'quick'));
  slider('spread', 'spread', fmt.secs);
  slider('need', 'need', (v) => `${Math.round(v)} ${Math.round(v) === 1 ? 'spark' : 'sparks'}`);
  slider('fadelen', 'fadeLen', fmt.secs);
  slider('hold', 'hold', fmt.secs);

  $('fill').addEventListener('click', () => {
    H.fill();
    hint(`Home holds ${P.holds}: it buds none until some come off (OUT-15).`);
  });
  $('empty').addEventListener('click', () => {
    H.unsettle();
    closeCard();
    hint('Empty again: orbit it, tap it and settle it once more.');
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
    for (let i = 0; i < state.sparkCount; i++) if ((state.group[i] ?? GONE) < 32) flock++;
    const surface = Math.max(0, surfaceOf(leader.x, leader.y));
    const S = H.S;
    $('where').innerHTML =
      S.phase === 'home'
        ? `<b>Home</b> · ${H.onPlanet()} of ${P.holds} on it${H.room() === 0 ? ' (full)' : ''}`
        : S.phase === 'settling'
          ? `<b>Settling</b> · ${Math.round(S.progress * 100)}%`
          : S.orbiting
            ? '<b>Orbiting</b> · tap the planet'
            : `<b>An empty planet</b> · ${Math.round(surface).toLocaleString('en')} px`;
    $('flock').textContent = `${flock} sparks in play`;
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
      ? 'You and 9 sparks, beside an empty planet. Drift in slowly until its orbit takes you, then tap it. Or tap Show me.'
      : P.start === 'near'
        ? 'You and 9 sparks. An empty planet is near: pinch out to find it, drift in until its orbit takes you, then tap it. Or tap Show me.'
        : 'You and 9 sparks, drifting. Something is out there in the dark ahead. Or tap Show me.',
  );
}

boot().catch((error: unknown) => {
  console.error('UI-019 failed to start', error);
  document.body.dataset['boot'] = 'error';
});
