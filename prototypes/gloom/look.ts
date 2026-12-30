/**
 * Mockup UI-022 rev 2's shader pieces: the Gloom's smoke over its planets (gloom.frag) and the
 * puff of light as a spark or shade goes out (DEC-0136). The puff is the game's own wave of energy
 * (src/render/shaders/smoke.frag), small and quick, its colours swapped in: gold with a blue trail
 * for a spark, as the wave; pale violet with a deep violet trail for a shade. A few soft motes fly
 * out with it.
 *
 * How it scales: one quad per Gloom planet on screen, one quad and a few motes per puff for under
 * a second.
 */
import { Container, Geometry, Mesh, Shader, Sprite, UniformGroup, type Texture } from 'pixi.js';
import vert from '../../src/render/shaders/fullscreen.vert?raw';
import waveFrag from '../../src/render/shaders/smoke.frag?raw';
import gloomFrag from './gloom.frag?raw';

const f1 = (value: number): { value: number; type: 'f32' } => ({ value, type: 'f32' });
const v3 = (r: number, g: number, b: number): { value: Float32Array; type: 'vec3<f32>' } => ({
  value: new Float32Array([r, g, b]),
  type: 'vec3<f32>',
});

interface Quad {
  mesh: Mesh<Geometry, Shader>;
  positions: Float32Array;
  geometry: Geometry;
  uniforms: UniformGroup;
}

function makeQuad(parent: Container, fragment: string, name: string, uniforms: UniformGroup): Quad {
  const positions = new Float32Array(8);
  const geometry = new Geometry({
    attributes: { aPosition: positions, aUV: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]) },
    indexBuffer: new Uint32Array([0, 1, 2, 0, 2, 3]),
  });
  const shader = Shader.from({ gl: { vertex: vert, fragment }, resources: { [name]: uniforms } });
  const mesh = new Mesh({ geometry, shader });
  parent.addChild(mesh);
  return { mesh, positions, geometry, uniforms };
}

function place(q: Quad, x: number, y: number, h: number): void {
  const p = q.positions;
  p[0] = x - h;
  p[1] = y - h;
  p[2] = x + h;
  p[3] = y - h;
  p[4] = x + h;
  p[5] = y + h;
  p[6] = x - h;
  p[7] = y + h;
  q.geometry.getBuffer('aPosition').update();
}

export type SmokeStyle = 'billow' | 'wisps' | 'veil';
const STYLE: Record<SmokeStyle, number> = { billow: 0, wisps: 1, veil: 2 };
/** The smoke's quad reaches this many planet radii from the middle. */
const SMOKE_REACH = 2;

/** Dark smoke over the planets the Gloom holds: one quad each, drawn with normal blend. */
export function createGloomSmoke(): {
  layer: Container;
  begin(): void;
  draw(x: number, y: number, r: number, cover: number, o: { time: number; seed: number; style: SmokeStyle; dark: number; violet: number }): void;
  end(): void;
} {
  const layer = new Container({ label: 'gloom smoke' });
  const quads: Quad[] = [];
  let used = 0;
  return {
    layer,
    begin() {
      used = 0;
    },
    draw(x, y, r, cover, o) {
      if (cover <= 0.001) return;
      let q = quads[used];
      if (!q) {
        const u = new UniformGroup({
          uCover: f1(1),
          uTime: f1(0),
          uSeed: f1(0),
          uStyle: f1(1),
          uDark: f1(0.9),
          uViolet: f1(1),
          uReach: f1(SMOKE_REACH),
        });
        q = makeQuad(layer, gloomFrag, 'gloomUniforms', u);
        quads.push(q);
      }
      used++;
      place(q, x, y, r * SMOKE_REACH);
      const u = q.uniforms.uniforms as Record<string, number>;
      u['uCover'] = cover;
      u['uTime'] = o.time;
      u['uSeed'] = o.seed;
      u['uStyle'] = STYLE[o.style];
      u['uDark'] = o.dark;
      u['uViolet'] = o.violet;
      q.uniforms.update();
      q.mesh.visible = true;
    },
    end() {
      for (let k = used; k < quads.length; k++) {
        const q = quads[k];
        if (q) q.mesh.visible = false;
      }
    },
  };
}

// The wave of energy's shader with its two colours as uniforms.
const GOLD_LINE = 'vec3 gold = vec3(1.0, 0.74, 0.32);';
const BLUE_LINE = 'vec3 blue = vec3(0.32, 0.66, 1.0);';
if (!waveFrag.includes(GOLD_LINE) || !waveFrag.includes(BLUE_LINE)) throw new Error('UI-022: smoke.frag changed');
const puffFrag = waveFrag
  .replace('uniform float uFront;', 'uniform vec3 uEdgeCol;\nuniform vec3 uTrailCol;\nuniform float uFront;')
  .replace(GOLD_LINE, 'vec3 gold = uEdgeCol;')
  .replace(BLUE_LINE, 'vec3 blue = uTrailCol;');
const PUFF_REACH = 1.45;
const TAU = Math.PI * 2;

export interface Puff {
  x: number;
  y: number;
  t0: number;
  /** World radius it spreads to. */
  r: number;
  /** 'spark' gold and blue; 'shade' pale and deep violet; 'held' lilac. */
  kind: 'spark' | 'shade' | 'held';
  seed: number;
}

const PUFF_COLS = {
  spark: { edge: [1, 0.74, 0.32], trail: [0.32, 0.66, 1], mote: 0xffcf7a, flash: 0xfff1c8 },
  shade: { edge: [0.82, 0.72, 1], trail: [0.42, 0.26, 0.95], mote: 0xc9b2ff, flash: 0xe6dcff },
  held: { edge: [0.9, 0.82, 0.95], trail: [0.6, 0.5, 0.8], mote: 0xd8c6ee, flash: 0xf2eaff },
} as const;

/** Puffs of light as a spark or shade goes out: the wave of energy, small and quick. */
export function createPuffs(glow: Texture, dot: Texture): {
  layer: Container;
  draw(puffs: readonly Puff[], now: number, life: number, toScreen: (x: number, y: number) => [number, number], zoom: number): void;
} {
  const layer = new Container({ label: 'puffs', blendMode: 'add' });
  const smoke = new Container({ blendMode: 'add' });
  const motes = new Container({ blendMode: 'add' });
  layer.addChild(smoke, motes);
  const quads: Quad[] = [];
  const sprites: Sprite[] = [];
  return {
    layer,
    draw(puffs, now, life, toScreen, zoom) {
      let usedQ = 0;
      let usedM = 0;
      const mote = (tex: Texture): Sprite => {
        let s = sprites[usedM];
        if (!s) {
          s = new Sprite({ texture: tex, anchor: 0.5, blendMode: 'add' });
          sprites.push(s);
          motes.addChild(s);
        }
        s.texture = tex;
        usedM++;
        s.visible = true;
        return s;
      };
      for (const p of puffs) {
        const k = (now - p.t0) / life;
        if (k <= 0 || k >= 1) continue;
        const [x, y] = toScreen(p.x, p.y);
        const spreadK = 1 - (1 - k) ** 2.2;
        const r = Math.min(22, Math.max(7, p.r * zoom)) * (0.25 + 0.75 * spreadK);
        const cols = PUFF_COLS[p.kind];
        let q = quads[usedQ];
        if (!q) {
          const u = new UniformGroup({
            uEdgeCol: v3(1, 0.74, 0.32),
            uTrailCol: v3(0.32, 0.66, 1),
            uFront: f1(1),
            uTime: f1(0),
            uSeed: f1(0),
            uTrail: f1(0.45),
            uFadeA: f1(0.3),
            uSoft: f1(0.3),
            uReach: f1(PUFF_REACH),
          });
          q = makeQuad(smoke, puffFrag, 'smokeUniforms', u);
          quads.push(q);
        }
        usedQ++;
        place(q, x, y, r * PUFF_REACH);
        const u = q.uniforms.uniforms as Record<string, number | Float32Array>;
        (u['uEdgeCol'] as Float32Array).set(cols.edge);
        (u['uTrailCol'] as Float32Array).set(cols.trail);
        u['uFront'] = 1 - k;
        u['uTime'] = now;
        u['uSeed'] = (p.seed % 97) * 0.37;
        u['uSoft'] = Math.min(0.45, Math.max(0.12, 14 / r));
        q.uniforms.update();
        q.mesh.visible = true;
        // A flash where it went out, then a few motes flying out.
        if (k < 0.3) {
          const f = mote(glow);
          f.position.set(x, y);
          f.width = f.height = Math.max(6, 9 * zoom) * (1 + k * 1.5);
          f.tint = cols.flash;
          f.alpha = 0.9 * (1 - k / 0.3);
        }
        const z = Math.min(1.6, Math.max(0.6, zoom));
        for (let i = 0; i < 9; i++) {
          const h = Math.sin(p.seed * 91.7 + i * 12.9898) * 43758.5453;
          const h1 = h - Math.floor(h);
          const a = (i / 9) * TAU + h1 * 0.6;
          const rr = r * (0.5 + 0.6 * h1) * spreadK;
          const m = mote(dot);
          m.position.set(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
          m.width = m.height = (1.2 + 1.2 * h1) * z;
          m.tint = cols.mote;
          m.alpha = (1 - k) * 0.9;
        }
      }
      for (let k = usedQ; k < quads.length; k++) {
        const q = quads[k];
        if (q) q.mesh.visible = false;
      }
      for (let k = usedM; k < sprites.length; k++) {
        const s = sprites[k];
        if (s) s.visible = false;
      }
    },
  };
}
