/**
 * Mockup UI-025 rev 4: the smoke (PH5.1, VIS-06, GLM-11, DEC-0136, DEC-0137, DEC-0142, DEC-0143). The last
 * of the pieces UI-022 was split into, after the shades (approved, DEC-0138) and the fight
 * (approved, DEC-0141). The owner, of UI-024's Full smoke: "more forboding with more black and more
 * detail and interest and more scary beauty… it encircles it instead of sitting on top of it"; then
 * of rev 1's Shroud: "darker more like it's sucking in all darkness… the inside should be mostly
 * dark with some texture and the outside should have slight tendrils that are not as detailed as
 * the inside reaching out and being interesting."; then of rev 2's drawn tendrils: "I don't want
 * tendrils like that. The noise was fine. Just not ideal"; then of rev 3: "The 'before' where it
 * looks like it's smoking off the edge is the closest. I like the inside of the others. But the
 * outside of 'before'".
 *
 * Drawn with the game's own pieces: the display, the Aurora sky and stars, planet bodies, home's
 * ring of sparks as home-layer.ts draws it, the approved shades (DEC-0138) ringing the Gloom's
 * planets, and the wave of energy when a planet is freed. The smoke is shroud.frag: nearly black
 * over the planet, its texture draining inward, and past its edge UI-024's smoke streaming off it.
 * Two edges to compare (Smoking, Longer) and the smoke as it was in UI-024 (Before). Free it thins the middle planet's smoke away as its shades go out one by one, with the
 * wave; Gloom returns brings it back.
 *
 * Built by build.mjs into prototypes/smoke-mockup.html.
 */
import { Container, Graphics, RendererType, Sprite, Text, type Texture } from 'pixi.js';
import { createTuning } from '../../src/config/tuning';
import { createDisplay } from '../../src/render/display';
import { createEffects } from '../../src/render/effects/effects';
import { createSmokeWaves, spread } from '../../src/render/effects/smoke-wave';
import {
  dotTexture,
  glowTexture,
  LEADER_GOLD,
  planetTexture,
  RING_PLANET_HUES,
  RING_PLANET_LIGHT,
  softGlowTexture,
  sparkDotTexture,
  START_PLANET_HUE,
} from '../../src/render/textures';
import { createGloomSmoke } from '../gloom/look';
import { createShroud, type ShroudStyle } from './look';

const DEF = {
  style: 'smoking',
  /** How black at its thickest. */
  dark: 0.95,
  /** How far it reaches past the planet's edge, roughly in planet radii. */
  thick: 0.5,
  /** How dark the planet's face is. */
  veil: 0.95,
  /** Octaves of the inside's noise: more is finer. */
  detail: 6,
  fold: 0.6,
  /** All the light in the smoke (its tops, violet and rim light): 0 is black. */
  light: 1,
  ember: 0.8,
  rim: 0.8,
  flow: 1,
  /** How fast the inside drains inward. */
  pull: 1,
  /** How many strands round the planet, times the look's own. */
  count: 1,
};
type Opt = typeof DEF;
/** The approved shade (UI-023 rev 2, DEC-0138). */
const SHADE = { hue: 266, bright: 0.2, ringCore: 1, dark: 2.5, gap: 6, turn: 0.34, count: 30, hgap: 1, hturn: 0.05, held: 0.25 };

const $ = (id: string): HTMLElement => document.getElementById(id) as HTMLElement;
const TAU = Math.PI * 2;
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
const ease = (k: number): number => 1 - (1 - clamp(k, 0, 1)) ** 3;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Home's ring, as home-layer.ts draws it. */
const RING_GOLD = 0xffd27a;
const SPARK_CORE = 0xfff2d6;
const HELD_COL = 0xa79fc4;
function hash(a: number, b: number): number {
  const h = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return h - Math.floor(h);
}
/** HSL (h degrees, s and l 0 to 1) as a colour number. */
function hsl(h: number, s: number, l: number): number {
  const k = (n: number): number => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number): number => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return (Math.round(f(0) * 255) << 16) | (Math.round(f(8) * 255) << 8) | Math.round(f(4) * 255);
}

interface Planet {
  name: string;
  x: number;
  y: number;
  r: number;
  tex: Texture;
  kind: 'home' | 'gloom' | 'held';
  held: number;
  /** How much Gloom is left on it, and where that is heading. */
  cover: number;
  want: number;
}

async function main(): Promise<void> {
  const host = $('game');
  const display = await createDisplay(host);
  const { renderer, stage } = display;
  const tuning = createTuning();
  const opt: Opt = { ...DEF };

  const sharpDot = sparkDotTexture(0.6);
  const sharpGlow = softGlowTexture();
  const dot = dotTexture();
  const homeGlowTex = glowTexture(LEADER_GOLD);
  const sparkLayer = new Container();
  const fx = createEffects({ renderer, tuning, sparks: sparkLayer, starTexture: dot, glowTexture: sharpGlow });
  const waves = createSmokeWaves({ tuning, webgl: renderer.type === RendererType.WEBGL, glow: sharpGlow });
  const shroud = createShroud();
  const before = createGloomSmoke();
  const bodies = new Container();
  const outlines = new Graphics();
  const haloL = new Container();
  const glowL = new Container({ blendMode: 'add' });
  const coreL = new Container({ blendMode: 'add' });
  const sparkGlowL = new Container({ blendMode: 'add' });
  const dots = new Graphics();
  sparkLayer.addChild(sparkGlowL, dots);
  const labels = new Container();
  stage.addChild(fx.back, bodies, outlines, shroud.layer, before.layer, haloL, glowL, coreL, sparkLayer, waves.layer, labels, fx.glow);

  function pool(parent: Container, texture: Texture): { get(): Sprite; end(): void } {
    const list: Sprite[] = [];
    let used = 0;
    return {
      get() {
        let s = list[used];
        if (!s) {
          s = new Sprite({ texture, anchor: 0.5 });
          list.push(s);
          parent.addChild(s);
        }
        used++;
        s.visible = true;
        return s;
      },
      end() {
        for (let k = used; k < list.length; k++) {
          const s = list[k];
          if (s) s.visible = false;
        }
        used = 0;
      },
    };
  }
  const P = {
    body: pool(bodies, sharpGlow),
    homeGlow: pool(bodies, homeGlowTex),
    halo: pool(haloL, sharpGlow),
    glow: pool(glowL, sharpGlow),
    core: pool(coreL, sharpDot),
    sglow: pool(sparkGlowL, sharpGlow),
  };

  // ---------- The world ----------
  const planets: Planet[] = [
    { name: 'Home', x: -230, y: -40, r: 52, tex: planetTexture(START_PLANET_HUE), kind: 'home', held: 0, cover: 0, want: 0 },
    { name: 'Gloom planet', x: 60, y: -60, r: 56, tex: planetTexture(RING_PLANET_HUES[0] ?? [225, 160, 120], RING_PLANET_LIGHT), kind: 'gloom', held: 0, cover: 1, want: 1 },
    { name: 'The Held', x: 370, y: -10, r: 62, tex: planetTexture(RING_PLANET_HUES[6] ?? [165, 105, 215], RING_PLANET_LIGHT), kind: 'held', held: 12, cover: 1, want: 1 },
  ];
  const GLOOM = planets[1] as Planet;
  let waveT0 = -99;
  let now = 0;

  // ---------- Camera ----------
  let W = 0;
  let H = 0;
  let dockH = 170;
  let flight: { x0: number; y0: number; z0: number; x: number; y: number; z: number; t: number; dur: number } | null = null;
  const cam = { x: 0, y: 0, z: 1 };
  function resize(): void {
    W = display.size.cssWidth;
    H = display.size.cssHeight;
    dockH = $('dock').getBoundingClientRect().height + 10;
    document.documentElement.style.setProperty('--dock', dockH + 'px');
  }
  display.onResize(resize);
  const midY = (): number => (H - dockH) / 2;
  const sx = (x: number): number => W / 2 + (x - cam.x) * cam.z;
  const sy = (y: number): number => midY() + (y - cam.y) * cam.z;
  const toWorld = (px: number, py: number): { x: number; y: number } => ({ x: cam.x + (px - W / 2) / cam.z, y: cam.y + (py - midY()) / cam.z });
  function flyTo(x: number, y: number, z: number, dur = 1.2): void {
    flight = { x0: cam.x, y0: cam.y, z0: cam.z, x, y, z, t: 0, dur: reduced ? 0.01 : dur };
  }
  function zoomAt(f: number, px: number, py: number): void {
    const b = toWorld(px, py);
    cam.z = clamp(cam.z * f, 0.22, 4.4);
    const a = toWorld(px, py);
    cam.x += b.x - a.x;
    cam.y += b.y - a.y;
  }
  const fit = (span: number): number => clamp(Math.min((W - 24) / span, (H - dockH - 60) / span), 0.22, 4.4);
  /** The views: all three planets, Home beside the Gloom planet, and close on the nearest planet. */
  function view(v: string): void {
    if (v === 'map') flyTo(70, -30, fit(860));
    else if (v === 'mid') flyTo(-80, -50, fit(480));
    else {
      let best = GLOOM;
      let bd = Infinity;
      for (const p of planets) {
        const d = Math.hypot(p.x - cam.x, p.y - cam.y);
        if (d < bd) {
          bd = d;
          best = p;
        }
      }
      flyTo(best.x, best.y, fit(best.r * 3.4));
    }
  }

  // ---------- Freeing ----------
  function setFree(free: boolean): void {
    GLOOM.want = free ? 0 : 1;
    if (free) waveT0 = now;
    $('freeBtn').textContent = free ? 'Gloom returns' : 'Free it';
  }
  function update(dt: number): void {
    now += dt;
    for (const p of planets) {
      // Thins over about 4 s as its shades go; comes back a little faster.
      const rate = p.want < p.cover ? 0.25 : 0.4;
      p.cover = p.want < p.cover ? Math.max(p.want, p.cover - rate * dt) : Math.min(p.want, p.cover + rate * dt);
    }
  }

  // ---------- Drawing ----------
  const coreCol = hsl(SHADE.hue, 0.85, 0.32 + 0.38 * SHADE.bright);
  /** A shade on a planet's ring, as approved (DEC-0138): a violet core in blackness. */
  function shade(X: number, Y: number, d: number, gs: number, seed: number, alpha: number): void {
    const t = reduced ? 0 : now;
    const breathe = 1 + 0.06 * Math.sin(t * 1.3 + seed * 2.1);
    const halo = P.halo.get();
    halo.position.set(X, Y);
    halo.width = halo.height = gs * SHADE.dark * breathe;
    halo.tint = 0x000000;
    halo.alpha = alpha;
    const g = P.glow.get();
    g.position.set(X, Y);
    g.width = g.height = gs * 0.7;
    g.tint = coreCol;
    g.alpha = 0.35 * SHADE.bright * alpha;
    const c = P.core.get();
    c.position.set(X, Y);
    c.width = c.height = d * 2 * SHADE.ringCore;
    c.tint = coreCol;
    c.alpha = (0.5 + 0.5 * SHADE.bright) * alpha;
  }
  const textStyle = { fontFamily: 'Figtree, system-ui, sans-serif', fontSize: 13, fontWeight: '600' as const, fill: 0xffffff };
  const names = planets.map((p) => {
    const t = new Text({ text: p.name, style: { ...textStyle, fill: p.kind === 'home' ? RING_GOLD : p.kind === 'held' ? 0xc9bde6 : 0xa98bff }, anchor: 0.5, resolution: 2 });
    t.alpha = 0.7;
    labels.addChild(t);
    return t;
  });

  function draw(dt: number): void {
    const zoom = cam.z;
    const t = reduced ? 0 : now;
    fx.begin(cam.x, cam.y, zoom, W, H, dt);
    for (const p of Object.values(P)) p.end();
    outlines.clear();
    dots.clear();
    shroud.begin();
    before.begin();
    // home-layer.ts's sizes for a ring's sparks.
    const z = Math.min(1.6, Math.max(0.35, zoom));
    const ringDot = Math.max(0.7, 1.0 * z);
    const ringGlow = Math.max(4, 6.5 * z);
    planets.forEach((p, i) => {
      const X = sx(p.x);
      const Y = sy(p.y);
      const R = p.r * zoom;
      if (p.kind === 'home') {
        const hg = P.homeGlow.get();
        hg.position.set(X, Y);
        hg.width = hg.height = R * 2 * 1.4;
        hg.alpha = 0.3;
      }
      const b = P.body.get();
      b.texture = p.tex;
      b.position.set(X, Y);
      b.width = b.height = R * 2;
      const freed = p.kind !== 'home' && p.cover < 0.01;
      outlines.circle(X, Y, R).stroke({ width: 1.2, color: p.kind === 'home' || freed ? RING_GOLD : 0xa98bff, alpha: p.kind === 'home' ? 0.5 : freed ? 0.35 : 0.2 * p.cover });
      if (p.kind !== 'home') {
        if (opt.style === 'before') before.draw(X, Y, R, p.cover, { time: t, seed: i * 3.1 + 1, style: 'wisps', dark: 0.92, violet: 0.6 });
        else shroud.draw(X, Y, R, p.cover, t, i * 3.1 + 1, { ...opt, style: opt.style as ShroudStyle });
      }
      const nameT = names[i] as Text;
      nameT.position.set(X, Y + R * (1 + (p.kind === 'home' ? 0 : (0.2 + opt.thick) * p.cover)) + 22);
      // The Held: closer in, turning very slowly, dim.
      for (let k = 0; k < p.held; k++) {
        const a = t * SHADE.hturn + (TAU * k) / p.held + 0.03 * Math.sin(t * (0.06 + hash(k, 9) * 0.1) + hash(k, 8) * TAU);
        const rr = R + SHADE.hgap * zoom;
        const hx = X + Math.cos(a) * rr;
        const hy = Y + Math.sin(a) * rr;
        const g = P.sglow.get();
        g.position.set(hx, hy);
        g.width = g.height = ringGlow;
        g.tint = HELD_COL;
        g.alpha = 0.45 * SHADE.held;
        dots.circle(hx, hy, ringDot * 0.9).fill({ color: HELD_COL, alpha: 0.35 + 0.6 * SHADE.held });
      }
      // The ring: evenly spaced, turning, each with its own tiny drift (home-layer.ts). A Gloom
      // planet's shades go out one by one as it is freed.
      const home = p.kind === 'home';
      const n = home ? 16 : SHADE.count;
      const spacing = TAU / n;
      const wobble = Math.min(0.06, spacing * 0.07);
      const spin = t * (home ? tuning.home.ringTurn : SHADE.turn);
      const ringR = R + (home ? tuning.home.ringGap : SHADE.gap) * zoom;
      for (let k = 0; k < n; k++) {
        let alpha = 1;
        if (!home) {
          // Each shade has its own moment to go, spread across the thinning.
          const at = hash(k + i * 50, 21);
          alpha = clamp((p.cover - at * 0.95) * 12, 0, 1);
          if (alpha <= 0) continue;
        }
        const pace = 0.08 + hash(k + i * 50, 11) * 0.14;
        const a = spin + spacing * k + wobble * Math.sin(t * pace + hash(k + i * 50, 12) * TAU);
        const px = X + Math.cos(a) * ringR;
        const py = Y + Math.sin(a) * ringR;
        if (home) {
          const g = P.sglow.get();
          g.position.set(px, py);
          g.width = g.height = ringGlow;
          g.tint = RING_GOLD;
          g.alpha = 0.65;
          dots.circle(px, py, ringDot).fill({ color: SPARK_CORE, alpha: 1 });
        } else shade(px, py, ringDot, ringGlow, k + i * 50, alpha);
      }
    });
    shroud.end();
    before.end();
    waves.begin(dt);
    const wk = (now - waveT0) / tuning.wave.time;
    if (wk >= 0 && wk < 1) waves.draw(sx(GLOOM.x), sy(GLOOM.y), (GLOOM.r + spread(tuning.wave, wk) * 300) * zoom, wk, zoom, 3);
    waves.end();
    fx.end();
  }
  let lastT = performance.now();
  function loop(tm: number): void {
    const dt = Math.min(0.05, (tm - lastT) / 1000);
    lastT = tm;
    if (flight) {
      flight.t += dt / flight.dur;
      const k = ease(flight.t);
      cam.x = flight.x0 + (flight.x - flight.x0) * k;
      cam.y = flight.y0 + (flight.y - flight.y0) * k;
      cam.z = Math.exp(Math.log(flight.z0) + (Math.log(flight.z) - Math.log(flight.z0)) * k);
      if (flight.t >= 1) flight = null;
    }
    update(dt);
    draw(dt);
    display.render();
    requestAnimationFrame(loop);
  }

  // ---------- Touch: pan and pinch ----------
  const pts = new Map<number, { x: number; y: number }>();
  let drag: { x: number; y: number; cx: number; cy: number } | null = null;
  let pinch: { d: number; z: number } | null = null;
  host.addEventListener('pointerdown', (e) => {
    host.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    flight = null;
    if (pts.size === 1) drag = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y };
    else if (pts.size === 2) {
      const [a, b] = [...pts.values()] as [{ x: number; y: number }, { x: number; y: number }];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, z: cam.z };
    }
  });
  host.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && pts.size >= 2) {
      const [a, b] = [...pts.values()] as [{ x: number; y: number }, { x: number; y: number }];
      zoomAt((pinch.z * Math.hypot(a.x - b.x, a.y - b.y)) / pinch.d / cam.z, (a.x + b.x) / 2, (a.y + b.y) / 2);
    } else if (drag) {
      cam.x = drag.cx - (e.clientX - drag.x) / cam.z;
      cam.y = drag.cy - (e.clientY - drag.y) / cam.z;
    }
  });
  const up = (e: PointerEvent): void => {
    pts.delete(e.pointerId);
    if (pts.size < 2) pinch = null;
    if (pts.size === 1) {
      const [p] = [...pts.values()] as [{ x: number; y: number }];
      drag = { x: p.x, y: p.y, cx: cam.x, cy: cam.y };
    }
    if (!pts.size) drag = null;
  };
  host.addEventListener('pointerup', up);
  host.addEventListener('pointercancel', up);
  host.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      flight = null;
      zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY);
    },
    { passive: false },
  );

  // ---------- Controls ----------
  const o = opt as unknown as Record<string, string | number>;
  function syncSegs(): void {
    for (const b of document.querySelectorAll<HTMLElement>('[data-o]')) {
      const [k, v] = (b.dataset['o'] ?? '').split(':') as [string, string];
      b.setAttribute('aria-pressed', String(o[k] === v));
    }
  }
  document.querySelectorAll<HTMLElement>('[data-o]').forEach((b) =>
    b.addEventListener('click', () => {
      const [k, v] = (b.dataset['o'] ?? '').split(':') as [string, string];
      o[k] = v;
      syncSegs();
    }),
  );
  document.querySelectorAll<HTMLElement>('[data-v]').forEach((b) =>
    b.addEventListener('click', () => {
      stopPilot();
      view(b.dataset['v'] ?? 'mid');
    }),
  );
  $('freeBtn').addEventListener('click', () => {
    stopPilot();
    setFree(GLOOM.want > 0);
  });
  for (const c of [$('more'), $('dock')]) for (const t of ['pointerdown', 'wheel']) c.addEventListener(t, (e) => e.stopPropagation());
  const pct = (v: number): string => Math.round(v * 100) + '%';
  const SL: Record<string, (v: number) => string> = {
    dark: pct,
    thick: (v) => '×' + v.toFixed(2),
    veil: pct,
    detail: (v) => String(v),
    fold: pct,
    light: pct,
    ember: pct,
    rim: pct,
    flow: (v) => '×' + v.toFixed(1),
    pull: (v) => '×' + v.toFixed(1),
    count: (v) => '×' + v.toFixed(1),
  };
  for (const [k, f] of Object.entries(SL)) {
    const s = $('s-' + k) as HTMLInputElement;
    const out = $('o-' + k);
    s.value = String(o[k]);
    out.textContent = f(Number(o[k]));
    s.addEventListener('input', () => {
      o[k] = Number(s.value);
      out.textContent = f(Number(o[k]));
    });
  }
  $('moreBtn').addEventListener('click', () => {
    const on = $('more').classList.toggle('on');
    $('moreBtn').setAttribute('aria-expanded', String(on));
  });

  // ---------- Show me ----------
  let pilotOn = false;
  let run = 0;
  const sleep = (ms: number, id: number): Promise<void> =>
    new Promise((res, rej) => setTimeout(() => (id === run && pilotOn ? res() : rej(new Error('stopped'))), ms));
  function stopPilot(): void {
    pilotOn = false;
    run++;
    $('pilot').setAttribute('aria-pressed', 'false');
  }
  const setStyle = (v: string): void => {
    opt.style = v;
    syncSegs();
  };
  async function autopilot(): Promise<void> {
    const id = ++run;
    pilotOn = true;
    $('pilot').setAttribute('aria-pressed', 'true');
    $('more').classList.remove('on');
    try {
      setFree(false);
      GLOOM.cover = 1;
      view('map');
      await sleep(2500, id);
      view('mid');
      await sleep(2500, id);
      flyTo(GLOOM.x, GLOOM.y, fit(GLOOM.r * 3.4), 1.6);
      await sleep(2000, id);
      for (const s of ['smoking', 'longer', 'before']) {
        setStyle(s);
        await sleep(3500, id);
      }
      setStyle('smoking');
      await sleep(1500, id);
      setFree(true);
      await sleep(6000, id);
      setFree(false);
      await sleep(4500, id);
      const h = planets[2] as Planet;
      flyTo(h.x, h.y, fit(h.r * 3.4), 1.8);
      await sleep(4500, id);
      view('mid');
      await sleep(2000, id);
      stopPilot();
    } catch {
      /* stopped by a touch */
    }
  }
  $('pilot').addEventListener('click', () => (pilotOn ? stopPilot() : void autopilot()));
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (pilotOn && e.isTrusted && !(e.target as HTMLElement).closest('#pilot')) stopPilot();
    },
    true,
  );

  resize();
  cam.z = fit(480);
  cam.x = -80;
  cam.y = -50;
  syncSegs();
  requestAnimationFrame(loop);
  (window as unknown as { __ui025: unknown }).__ui025 = { opt, cam, view, planets, setFree, fit, flyTo, autopilot: () => void autopilot(), syncSegs };
}

void main();
