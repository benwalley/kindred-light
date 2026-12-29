import { Container, Geometry, Mesh, Shader, Sprite, UniformGroup, type Texture } from 'pixi.js';
import type { Tuning } from '../../config/tuning';
import fullscreenVert from '../shaders/fullscreen.vert?raw';
import smokeFrag from '../shaders/smoke.frag?raw';

/**
 * The wave of energy (WLD-13, DEC-0120, mockup UI-019 rev 7): when a beacon lights or home is
 * settled, its light spreads as smoke (Wisps), gold at its outer edge with a blue trail, and soft
 * motes of light drifting behind its front, gold riding it and blue falling back. One quad per
 * wave (smoke.frag) plus a few dozen motes. WebGL only: on another renderer only the motes show.
 *
 * How fast the light spreads is `spread` (`wave.burst`: fast at first, quick to finish), shared by
 * the light itself, the wave and the moment's zoom out, so all three move as one. The smoke fades
 * over the light's last `wave.fade` seconds and is gone exactly as the light reaches its edge.
 *
 * How it scales: one quad and at most `MOTES_MAX` motes per wave on screen, a wave lasting
 * `wave.time` seconds; drawn only while one is under way.
 */
export interface SmokeWaves {
  /** Additive layer: goes over the dark. */
  readonly layer: Container;
  /** Starts a frame. */
  begin(seconds: number): void;
  /**
   * One wave: its middle and front, screen px; `k` how far through its time it is, 0 to 1;
   * `zoom` for the motes' size; `seed` keeps each wave's own pattern.
   */
  draw(x: number, y: number, r: number, k: number, zoom: number, seed: number): void;
  /** Ends a frame: hides what wasn't drawn. */
  end(): void;
  destroy(): void;
}

/** The quad reaches this far past the front, in fronts: room for wisps and the soft edge. */
const REACH = 1.45;
const MOTES_MIN = 30;
const MOTES_MAX = 90;
const GOLD_MOTE = 0xffcf7a;
const BLUE_MOTE = 0x8cc4ff;
const TAU = Math.PI * 2;

/** How far the light has spread, 0 to 1, at `k` of its time: fast first, easing to a stop. */
export function spread(wave: Tuning['wave'], k: number): number {
  const u = Math.min(1, Math.max(0, k));
  return 1 - (1 - u) ** Math.max(1, wave.burst);
}

/** The part of the wave's time it starts to fade at: its last `wave.fade` s, gone at its end. */
export function fadeFrom(wave: Tuning['wave']): number {
  return Math.max(0, 1 - wave.fade / Math.max(0.01, wave.time));
}

/** How much of the wave shows at `k` of its time, 0 to 1 (the shader's own curve). */
export function waveLife(wave: Tuning['wave'], k: number): number {
  const a = fadeFrom(wave);
  const u = Math.min(1, Math.max(0, (k - a) / Math.max(1e-3, 1 - a)));
  return Math.min(1, k * 8) * (1 - u * u);
}

/** A steady random number for `a`, `b`: the same every frame. */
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

export function createSmokeWaves(options: {
  readonly tuning: Tuning;
  readonly webgl: boolean;
  /** A soft round glow, white, for the motes. */
  readonly glow: Texture;
}): SmokeWaves {
  const { tuning, webgl, glow } = options;
  const layer = new Container({ label: 'waves', blendMode: 'add' });
  const smoke = new Container({ label: 'wave smoke', blendMode: 'add' });
  const motes = new Container({ label: 'wave motes', blendMode: 'add' });
  layer.addChild(smoke, motes);
  const quads: Quad[] = [];
  const sprites: Sprite[] = [];
  let usedQuads = 0;
  let usedMotes = 0;
  let clock = 0;

  const makeQuad = (): Quad => {
    const positions = new Float32Array(8);
    const geometry = new Geometry({
      attributes: { aPosition: positions, aUV: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]) },
      indexBuffer: new Uint32Array([0, 1, 2, 0, 2, 3]),
    });
    const uniforms = new UniformGroup({
      uFront: f1(1),
      uTime: f1(0),
      uSeed: f1(0),
      uTrail: f1(1),
      uFadeA: f1(0.25),
      uSoft: f1(0.1),
      uReach: f1(REACH),
    });
    const shader = Shader.from({
      gl: { vertex: fullscreenVert, fragment: smokeFrag },
      resources: { smokeUniforms: uniforms },
    });
    const mesh = new Mesh({ geometry, shader, label: 'smoke wave' });
    smoke.addChild(mesh);
    return { mesh, positions, geometry, uniforms };
  };

  const mote = (): Sprite => {
    let s = sprites[usedMotes];
    if (!s) {
      s = new Sprite({ texture: glow, anchor: 0.5, blendMode: 'add' });
      sprites.push(s);
      motes.addChild(s);
    }
    usedMotes++;
    s.visible = true;
    return s;
  };

  return {
    layer,
    begin(seconds) {
      clock += seconds;
      usedQuads = 0;
      usedMotes = 0;
    },
    draw(x, y, r, k, zoom, seed) {
      if (!(k > 0 && k < 1) || r <= 1) return;
      const { wave } = tuning;
      const front = 1 - k;
      if (webgl) {
        const quad = quads[usedQuads] ?? makeQuad();
        quads[usedQuads++] = quad;
        const h = r * REACH;
        const pos = quad.positions;
        pos[0] = x - h;
        pos[1] = y - h;
        pos[2] = x + h;
        pos[3] = y - h;
        pos[4] = x + h;
        pos[5] = y + h;
        pos[6] = x - h;
        pos[7] = y + h;
        quad.geometry.getBuffer('aPosition').update();
        const u = quad.uniforms.uniforms as Record<string, number>;
        u['uFront'] = front;
        u['uTime'] = clock;
        u['uSeed'] = (seed % 97) * 0.37;
        u['uTrail'] = Math.min(1, Math.max(0, wave.trail));
        u['uFadeA'] = fadeFrom(wave);
        // At least ~18 screen px of softness, so a small wave never shows a line.
        u['uSoft'] = Math.min(0.4, Math.max(0.08, 18 / Math.max(1, r)));
        quad.uniforms.update();
        quad.mesh.visible = true;
      }
      const life = waveLife(wave, k);
      if (life <= 0) return;
      const z = Math.min(1.6, Math.max(0.5, zoom));
      const count = Math.min(MOTES_MAX, Math.max(MOTES_MIN, Math.round(r * 0.25)));
      for (let i = 0; i < count; i++) {
        const h1 = hash(seed * 977 + i, 1);
        const h2 = hash(seed * 977 + i, 2);
        const h3 = hash(seed * 977 + i, 3);
        // Each drifts on its own slow eddy, lagging behind the front, fading as it falls back.
        const lag = 0.03 + h2 * h2 * 0.3;
        const a = h1 * TAU + 0.25 * Math.sin(clock * (0.4 + h3) + i) + clock * 0.05 * (h3 - 0.5);
        const rr = r * (1 - lag) + 6 * Math.sin(clock * (0.7 + h2) + i * 2.1);
        const tw = 0.6 + 0.4 * Math.sin(clock * (2 + 3 * h3) + i * 1.7);
        const m = mote();
        m.position.set(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
        m.width = m.height = (5 + 9 * h3) * z;
        // Gold riding the front, blue falling back into the trail.
        m.tint = lag < 0.08 ? GOLD_MOTE : BLUE_MOTE;
        m.alpha = Math.max(0, life * tw * (1 - lag * 2.5) * 0.8);
      }
    },
    end() {
      for (let k = usedQuads; k < quads.length; k++) {
        const q = quads[k];
        if (q) q.mesh.visible = false;
      }
      for (let k = usedMotes; k < sprites.length; k++) {
        const s = sprites[k];
        if (s) s.visible = false;
      }
    },
    destroy() {
      layer.destroy({ children: true });
    },
  };
}
