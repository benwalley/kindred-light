/**
 * Turned down in UI-026 rev 3 (the owner chose the Journal turning red); kept for the record, not
 * used. Mockup UI-026 rev 2's warning (GLM-37): one quad over the whole screen (warn.frag). Cheap: one
 * quad, drawn only while a warning is on.
 */
import { Geometry, Mesh, Shader, UniformGroup } from 'pixi.js';
import vert from '../../src/render/shaders/fullscreen.vert?raw';
import frag from './warn.frag?raw';

const f1 = (value: number): { value: number; type: 'f32' } => ({ value, type: 'f32' });
export type WarnStyle = 'pulse' | 'fog' | 'dark' | 'beat';
const STYLE: Record<WarnStyle, number> = { pulse: 0, fog: 1, dark: 2, beat: 3 };

export function createWarnFog(): {
  mesh: Mesh<Geometry, Shader>;
  draw(w: number, h: number, style: WarnStyle, time: number, amt: number, dx: number, dy: number): void;
} {
  const uniforms = new UniformGroup({ uStyle: f1(0), uTime: f1(0), uAmt: f1(0), uAspect: f1(1), uDirX: f1(1), uDirY: f1(0) });
  const positions = new Float32Array(8);
  const geometry = new Geometry({
    attributes: { aPosition: positions, aUV: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]) },
    indexBuffer: new Uint32Array([0, 1, 2, 0, 2, 3]),
  });
  const shader = Shader.from({ gl: { vertex: vert, fragment: frag }, resources: { warnUniforms: uniforms } });
  const mesh = new Mesh({ geometry, shader });
  mesh.visible = false;
  return {
    mesh,
    draw(w, h, style, time, amt, dx, dy) {
      mesh.visible = amt > 0.002;
      if (!mesh.visible) return;
      positions.set([0, 0, w, 0, w, h, 0, h]);
      geometry.getBuffer('aPosition').update();
      const u = uniforms.uniforms as Record<string, number>;
      u['uStyle'] = STYLE[style];
      u['uTime'] = time;
      u['uAmt'] = amt;
      u['uAspect'] = w / Math.max(1, h);
      u['uDirX'] = dx;
      u['uDirY'] = dy;
      uniforms.update();
    },
  };
}
