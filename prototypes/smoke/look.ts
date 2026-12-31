/**
 * Mockup UI-025's smoke (GLM-11, DEC-0136): the Gloom's shell of smoke round a planet it holds
 * (shroud.frag). One quad per planet, drawn with normal blend over the planet and under its shades.
 *
 * How it scales: one quad per Gloom planet on screen; its cost is its size on screen.
 */
import { Container, Geometry, Mesh, Shader, UniformGroup } from 'pixi.js';
import vert from '../../src/render/shaders/fullscreen.vert?raw';
import frag from './shroud.frag?raw';

const f1 = (value: number): { value: number; type: 'f32' } => ({ value, type: 'f32' });

interface Quad {
  mesh: Mesh<Geometry, Shader>;
  positions: Float32Array;
  geometry: Geometry;
  uniforms: UniformGroup;
}

export type ShroudStyle = 'smoking' | 'longer';
const STYLE: Record<ShroudStyle, number> = { smoking: 0, longer: 1 };
export interface ShroudLook {
  style: ShroudStyle;
  dark: number;
  thick: number;
  veil: number;
  detail: number;
  fold: number;
  light: number;
  ember: number;
  rim: number;
  flow: number;
  pull: number;
  count: number;
}

export function createShroud(): {
  layer: Container;
  begin(): void;
  draw(x: number, y: number, r: number, cover: number, time: number, seed: number, o: ShroudLook): void;
  end(): void;
} {
  const layer = new Container({ label: 'gloom shroud' });
  const quads: Quad[] = [];
  let used = 0;
  return {
    layer,
    begin() {
      used = 0;
    },
    draw(x, y, r, cover, time, seed, o) {
      if (cover <= 0.001) return;
      let q = quads[used];
      if (!q) {
        const uniforms = new UniformGroup({
          uCover: f1(1),
          uTime: f1(0),
          uSeed: f1(0),
          uStyle: f1(0),
          uDark: f1(1),
          uReach: f1(1),
          uThick: f1(0.7),
          uVeil: f1(0.5),
          uDetail: f1(6),
          uFold: f1(1),
          uEmber: f1(1),
          uRim: f1(1),
          uFlow: f1(1),
          uPull: f1(1),
          uCount: f1(1),
          uLight: f1(1),
        });
        const positions = new Float32Array(8);
        const geometry = new Geometry({
          attributes: { aPosition: positions, aUV: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]) },
          indexBuffer: new Uint32Array([0, 1, 2, 0, 2, 3]),
        });
        const shader = Shader.from({ gl: { vertex: vert, fragment: frag }, resources: { shroudUniforms: uniforms } });
        const mesh = new Mesh({ geometry, shader });
        layer.addChild(mesh);
        q = { mesh, positions, geometry, uniforms };
        quads.push(q);
      }
      used++;
      // Reach past the farthest a wisp can go.
      const reach = (o.style === 'longer' ? 2.3 : 1.95) + o.thick;
      const h = r * reach;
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
      const u = q.uniforms.uniforms as Record<string, number>;
      u['uCover'] = cover;
      u['uTime'] = time;
      u['uSeed'] = seed;
      u['uStyle'] = STYLE[o.style];
      u['uDark'] = o.dark;
      u['uReach'] = reach;
      u['uThick'] = o.thick;
      u['uVeil'] = o.veil;
      u['uDetail'] = o.detail;
      u['uFold'] = o.fold;
      u['uLight'] = o.light;
      u['uEmber'] = o.ember;
      u['uRim'] = o.rim;
      u['uFlow'] = o.flow;
      u['uPull'] = o.pull;
      u['uCount'] = o.count;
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
