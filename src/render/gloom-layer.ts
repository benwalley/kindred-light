import {
  Container,
  Geometry,
  Graphics,
  Mesh,
  Shader,
  Sprite,
  UniformGroup,
  type Texture,
} from 'pixi.js';
import type { Tuning } from '../config/tuning';
import { createGloomList, type SimQueries } from '../sim';
import fullscreenVert from './shaders/fullscreen.vert?raw';
import shroudFrag from './shaders/shroud.frag?raw';

/**
 * Gloom planets (PH5.2, GLM-11, GLM-30, GLM-39, GLM-43, GLM-45) as the approved mockups draw them:
 *
 * - **The smoke** (UI-025 rev 4, DEC-0144, shroud.frag): a shell of dark smoke over the planet,
 *   nearly black over it and smoking off its edge, as thick as the shades it holds: from
 *   `gloom.fullCover` shades it covers the planet fully, and with fewer it thins (GLM-11).
 * - **The shades** (UI-023 rev 2, DEC-0138): one ring just above the surface, evenly spaced,
 *   slowly turning, each a dim violet core in a blackness 2.5 times a spark's glow (GLM-43).
 * - **The Held** (UI-026, GLM-45): dim, closer in than the shades, turning very slowly. Freed and
 *   left or given light (PH5.4, GLM-41), they brighten with their `lit`; taken, they are gone.
 * - **Given light** (PH5.4, GLM-41): each spark that gives (`HeldGiven`) sends a few warm motes
 *   down to the Held.
 *
 * Never a number (GLM-11, NO-09): how much smoke there is and how full the ring is show strength.
 *
 * Drawn under the dark, over the planets. How it scales: the Gloom planets in view, each one quad
 * and its shades and Held; at most `MAX_SMOKES` quads and `MAX_DOTS` shades and Held a frame.
 */
export interface GloomLayer {
  readonly under: Container;
  /** Draws the Gloom planets in view. `alpha` is how far between the last two steps the frame falls. */
  draw(
    sx: (x: number) => number,
    sy: (y: number) => number,
    view: { camX: number; camY: number; zoom: number; w: number; h: number },
    alpha: number,
    reduced: boolean,
  ): void;
  /**
   * Spark at world `x`, `y` just gave `amount` light to planet `planet`'s Held (a `HeldGiven`
   * event, PH5.4): motes fly down to them.
   */
  given(x: number, y: number, planet: number, amount: number): void;
  destroy(): void;
}

/** The approved smoke (UI-025 rev 4, DEC-0144): Smoking, the owner's settings. */
const SMOKE = {
  style: 0,
  dark: 1,
  thick: 0.5,
  veil: 0.95,
  detail: 6,
  fold: 1.1,
  light: 0.3,
  ember: 0,
  rim: 1,
  flow: 0.5,
  pull: 2.5,
  count: 1,
} as const;
/** The quad reaches this many planet radii from its middle: past the farthest strand (Smoking). */
const SMOKE_REACH = 1.95 + SMOKE.thick;
/** Shades (UI-023 rev 2, DEC-0138): violet hue 266, brightness 0.2, blackness 2.5 times. */
const SHADE_HUE = 266;
const SHADE_BRIGHT = 0.2;
const SHADE_DARK = 2.5;
/** The shades' ring: this far above the surface, world px, turning this fast, rad/s (GLM-43). */
const SHADE_GAP = 6;
const SHADE_TURN = 0.34;
/** The Held (UI-026, GLM-45): closer in, very slow and dim. */
const HELD_GAP = 1;
const HELD_TURN = 0.05;
const HELD_BRIGHT = 0.25;
const HELD_COL = 0xc9bde6;
/** Given light (PH5.4): warm motes, this many per this much light (at most `GIVE_MOST`), each taking `GIVE_LIFE` s. */
const GIVE_COL = 0xffe6b8;
const GIVE_PER = 8;
const GIVE_MOST = 5;
const GIVE_LIFE = 0.7;
/** The most given motes in flight at once. */
const GIVE_MAX = 96;
/** Below this many screen px of radius (the map), only the smoke is drawn. */
const RING_MIN_PX = 6;
/** Below this, nothing. */
const SMOKE_MIN_PX = 1.5;
/** The most smoke quads and ring dots a frame: the planets nearest the middle of the view first. */
const MAX_SMOKES = 24;
const MAX_DOTS = 1600;
/** World px past the view a planet's smoke can reach into it from. */
const VIEW_PAD = 600;
const TAU = Math.PI * 2;
const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

function hsl(h: number, s: number, l: number): number {
  const k = (n: number): number => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number): number => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return (Math.round(f(0) * 255) << 16) | (Math.round(f(8) * 255) << 8) | Math.round(f(4) * 255);
}
const SHADE_COL = hsl(SHADE_HUE, 0.85, 0.32 + 0.38 * SHADE_BRIGHT);

/** A steady random number for `a`, `b` (the same every frame). */
function hash(a: number, b: number): number {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

interface Quad {
  mesh: Mesh<Geometry, Shader>;
  positions: Float32Array;
  geometry: Geometry;
  uniforms: UniformGroup;
}

const f1 = (value: number): { value: number; type: 'f32' } => ({ value, type: 'f32' });

/**
 * How much smoke a planet holding `shades` has, 0 to 1 (GLM-11): `gloom.thinnest` with one left,
 * full from `gloom.fullCover`. Much below 0.6 the smoke barely shows (checked in the game), and a
 * Gloom planet must read at a glance (GLM-22).
 */
export function gloomCover(shades: number, gloom: Tuning['gloom']): number {
  if (shades <= 0) return 0;
  const least = Math.min(1, Math.max(0, gloom.thinnest));
  return least + (1 - least) * Math.min(1, shades / Math.max(1, gloom.fullCover));
}

export function createGloomLayer(options: {
  readonly queries: SimQueries;
  readonly tuning: Tuning;
  readonly webgl: boolean;
  /** A soft round glow, white, tinted per use. */
  readonly glow: Texture;
  /** A small crisp dot, white: a shade's core on its ring. */
  readonly dot: Texture;
}): GloomLayer {
  const { queries, tuning, webgl, glow, dot } = options;
  const under = new Container({ label: 'gloom' });
  const smoke = new Container({ label: 'gloom smoke' });
  const heldGlows = new Container({ label: 'held glows', blendMode: 'add' });
  const heldDots = new Graphics({ label: 'held' });
  const shadeHalos = new Container({ label: 'shade blackness' });
  const shadeGlows = new Container({ label: 'shade glows', blendMode: 'add' });
  const shadeCores = new Container({ label: 'shade cores', blendMode: 'add' });
  under.addChild(smoke, heldGlows, heldDots, shadeHalos, shadeGlows, shadeCores);
  const list = createGloomList(32);
  const quads: Quad[] = [];
  const pools = new Map<Container, Sprite[]>();
  const used = new Map<Container, number>();
  let order = new Int32Array(32);
  let dist = new Float64Array(32);
  /** Given motes in flight: from a world point to a planet, setting off at tick `at`. */
  const motes: { x: number; y: number; planet: number; at: number; bow: number }[] = [];

  const sprite = (parent: Container, texture: Texture): Sprite => {
    let pool = pools.get(parent);
    if (!pool) {
      pool = [];
      pools.set(parent, pool);
    }
    const k = used.get(parent) ?? 0;
    used.set(parent, k + 1);
    let s = pool[k];
    if (!s) {
      s = new Sprite({ texture, anchor: 0.5 });
      pool.push(s);
      parent.addChild(s);
    }
    s.visible = true;
    return s;
  };

  const makeQuad = (): Quad => {
    const positions = new Float32Array(8);
    const geometry = new Geometry({
      attributes: { aPosition: positions, aUV: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]) },
      indexBuffer: new Uint32Array([0, 1, 2, 0, 2, 3]),
    });
    const uniforms = new UniformGroup({
      uCover: f1(1),
      uTime: f1(0),
      uSeed: f1(0),
      uStyle: f1(SMOKE.style),
      uDark: f1(SMOKE.dark),
      uReach: f1(SMOKE_REACH),
      uThick: f1(SMOKE.thick),
      uVeil: f1(SMOKE.veil),
      uDetail: f1(SMOKE.detail),
      uFold: f1(SMOKE.fold),
      uEmber: f1(SMOKE.ember),
      uRim: f1(SMOKE.rim),
      uFlow: f1(SMOKE.flow),
      uPull: f1(SMOKE.pull),
      uCount: f1(SMOKE.count),
      uLight: f1(SMOKE.light),
    });
    const shader = Shader.from({
      gl: { vertex: fullscreenVert, fragment: shroudFrag },
      resources: { shroudUniforms: uniforms },
    });
    const mesh = new Mesh({ geometry, shader, label: 'gloom smoke' });
    smoke.addChild(mesh);
    const quad = { mesh, positions, geometry, uniforms };
    quads.push(quad);
    return quad;
  };

  const drawSmoke = (
    q: number,
    x: number,
    y: number,
    r: number,
    cover: number,
    t: number,
    seed: number,
  ): void => {
    if (!webgl) {
      // Without WebGL: a dark disc where the smoke would be.
      const s = sprite(smoke, glow);
      s.tint = 0x000000;
      s.position.set(x, y);
      s.width = s.height = r * 2 * (1.4 + cover);
      s.alpha = 0.9 * cover;
      return;
    }
    const quad = quads[q] ?? makeQuad();
    const h = r * SMOKE_REACH;
    const p = quad.positions;
    p[0] = x - h;
    p[1] = y - h;
    p[2] = x + h;
    p[3] = y - h;
    p[4] = x + h;
    p[5] = y + h;
    p[6] = x - h;
    p[7] = y + h;
    quad.geometry.getBuffer('aPosition').update();
    const u = quad.uniforms.uniforms as Record<string, number>;
    u['uCover'] = cover;
    u['uTime'] = t;
    u['uSeed'] = seed;
    quad.uniforms.update();
    quad.mesh.visible = true;
  };

  return {
    under,
    draw(sx, sy, view, alpha, reduced) {
      for (const parent of pools.keys()) used.set(parent, 0);
      heldDots.clear();
      const { camX, camY, zoom, w, h } = view;
      const halfW = w / 2 / zoom + VIEW_PAD;
      const halfH = h / 2 / zoom + VIEW_PAD;
      queries.getGloomPlanets(camX - halfW, camY - halfH, camX + halfW, camY + halfH, 0, list);
      const t = (queries.getTick() + alpha) / tuning.sim.hz;
      // Nearest the middle of the view first, so a crowded map keeps the ones you look at.
      if (order.length < list.count) {
        order = new Int32Array(list.count * 2);
        dist = new Float64Array(list.count * 2);
      }
      for (let k = 0; k < list.count; k++) {
        order[k] = k;
        dist[k] = Math.hypot((list.x[k] ?? 0) - camX, (list.y[k] ?? 0) - camY);
      }
      const shown = order.subarray(0, list.count).sort((a, b) => (dist[a] ?? 0) - (dist[b] ?? 0));
      const z = Math.min(1.6, Math.max(0.35, zoom));
      let smokes = 0;
      let dots = 0;
      for (const k of shown) {
        const R = (list.r[k] ?? 0) * zoom;
        if (R < SMOKE_MIN_PX) continue;
        const x = sx(list.x[k] ?? 0);
        const y = sy(list.y[k] ?? 0);
        const id = list.id[k] ?? 0;
        const shades = list.shades[k] ?? 0;
        const cover = gloomCover(shades, tuning.gloom);
        if (cover > 0 && smokes < MAX_SMOKES) {
          drawSmoke(smokes++, x, y, R, cover, t, (id % 97) * 0.37 + 1);
        }
        if (R < RING_MIN_PX) continue;
        // The Held (GLM-45): closest in, very slow, dim; brightening once freed (GLM-41).
        const held = list.held[k] ?? 0;
        const heldR = R + HELD_GAP * zoom;
        const dim = tuning.gloom.heldDim;
        const lit = list.lit[k] ?? dim;
        const bright =
          HELD_BRIGHT + (1 - HELD_BRIGHT) * clamp01((lit - dim) / Math.max(0.01, 1 - dim));
        const grow = 0.85 + 0.6 * bright;
        const heldGlow = Math.max(4, 6.5 * z) * grow * 1.3;
        for (let j = 0; j < held && dots < MAX_DOTS; j++, dots++) {
          const wob = reduced
            ? 0
            : 0.03 * Math.sin(t * (0.06 + hash(j, 9) * 0.1) + hash(j, 8) * TAU);
          const a = t * HELD_TURN + (TAU * j) / Math.max(1, held) + wob;
          const px = x + Math.cos(a) * heldR;
          const py = y + Math.sin(a) * heldR;
          const g = sprite(heldGlows, glow);
          g.position.set(px, py);
          g.width = g.height = heldGlow;
          g.tint = HELD_COL;
          g.alpha = 0.2 + 0.7 * bright;
          heldDots
            .circle(px, py, Math.max(0.7, z) * 0.9 * grow)
            .fill({ color: HELD_COL, alpha: 0.35 + 0.65 * bright });
        }
        // The shades (GLM-43): one ring just above the surface, evenly spaced, slowly turning.
        const spacing = TAU / Math.max(1, shades);
        const wobble = Math.min(0.06, spacing * 0.07);
        const ringR = R + SHADE_GAP * zoom;
        const core = Math.max(0.7, z);
        const gs = Math.max(4, 6.5 * z);
        for (let j = 0; j < shades && dots < MAX_DOTS; j++, dots++) {
          const seed = id * 131 + j;
          const wob = reduced
            ? 0
            : wobble * Math.sin(t * (0.08 + hash(seed, 11) * 0.14) + hash(seed, 12) * TAU);
          const a = t * SHADE_TURN + spacing * j + wob;
          const px = x + Math.cos(a) * ringR;
          const py = y + Math.sin(a) * ringR;
          const breathe = reduced ? 1 : 1 + 0.06 * Math.sin(t * 1.3 + j * 2.1);
          const halo = sprite(shadeHalos, glow);
          halo.position.set(px, py);
          halo.width = halo.height = gs * SHADE_DARK * breathe;
          halo.tint = 0x000000;
          halo.alpha = 1;
          const g = sprite(shadeGlows, glow);
          g.position.set(px, py);
          g.width = g.height = gs * 0.7;
          g.tint = SHADE_COL;
          g.alpha = 0.35 * SHADE_BRIGHT;
          const c = sprite(shadeCores, dot);
          c.position.set(px, py);
          c.width = c.height = core * 2;
          c.tint = SHADE_COL;
          c.alpha = 0.5 + 0.5 * SHADE_BRIGHT;
        }
      }
      // Given light (PH5.4): each mote bows down to its planet's Held; one whose planet left the
      // view just goes.
      const now = queries.getTick() + alpha;
      for (let m = motes.length - 1; m >= 0; m--) {
        const mote = motes[m];
        if (!mote) continue;
        const age = (now - mote.at) / tuning.sim.hz;
        let k = -1;
        for (let j = 0; j < list.count; j++) if (list.id[j] === mote.planet) k = j;
        if (age > GIVE_LIFE || k < 0) {
          motes.splice(m, 1);
          continue;
        }
        if (age < 0) continue;
        const u = age / GIVE_LIFE;
        const e = u * u * (3 - 2 * u);
        const tx = list.x[k] ?? 0;
        const ty = list.y[k] ?? 0;
        const dx = tx - mote.x;
        const dy = ty - mote.y;
        const d = Math.hypot(dx, dy) || 1;
        const stop = Math.max(0, 1 - ((list.r[k] ?? 0) + HELD_GAP) / d);
        const bow = Math.sin(Math.PI * e) * mote.bow * d;
        const wx = mote.x + dx * e * stop - (dy / d) * bow;
        const wy = mote.y + dy * e * stop + (dx / d) * bow;
        const g = sprite(heldGlows, glow);
        g.position.set(sx(wx), sy(wy));
        g.width = g.height = Math.max(4, 7 * z) * (1 - 0.4 * u);
        g.tint = GIVE_COL;
        g.alpha = 0.85 * (1 - u * u);
      }
      for (let q = smokes; q < quads.length; q++) {
        const quad = quads[q];
        if (quad) quad.mesh.visible = false;
      }
      for (const [parent, pool] of pools) {
        for (let k = used.get(parent) ?? 0; k < pool.length; k++) {
          const s = pool[k];
          if (s) s.visible = false;
        }
      }
    },
    given(x, y, planet, amount) {
      const n = Math.min(GIVE_MOST, 1 + Math.floor(Math.max(0, amount) / GIVE_PER));
      const at = queries.getTick();
      for (let j = 0; j < n; j++) {
        if (motes.length >= GIVE_MAX) motes.shift();
        motes.push({ x, y, planet, at: at + j * 6, bow: (hash(at + j, planet % 997) - 0.5) * 0.5 });
      }
    },
    destroy() {
      under.destroy({ children: true });
    },
  };
}
