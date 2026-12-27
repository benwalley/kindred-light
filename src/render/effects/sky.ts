import { Geometry, Mesh, Shader, Texture, UniformGroup, type Renderer } from 'pixi.js';
import fullscreenVert from '../shaders/fullscreen.vert?raw';
import skyFrag from '../shaders/sky.frag?raw';
import { unitOf, type Style } from '../styles';
import { NebulaCache, type NebulaTuning } from './nebula';
import { SKY_SAMPLES, skySampleStarts, type SkyView } from './sky-place';
import { skyNoiseTile, skyStarTile } from './sky-textures';

export interface SkyTuning extends NebulaTuning {
  readonly skyBright: number;
  readonly skyTexture: number;
  readonly skyTint: number;
  readonly fineStars: number;
  readonly fineStarCount: number;
  readonly fineStarSize: number;
  readonly starClouds: number;
}

const v3 = (): { value: Float32Array; type: 'vec3<f32>' } => ({
  value: new Float32Array(3),
  type: 'vec3<f32>',
});
const v4 = (): { value: Float32Array; type: 'vec4<f32>' } => ({
  value: new Float32Array(4),
  type: 'vec4<f32>',
});
const f1 = (value: number): { value: number; type: 'f32' } => ({ value, type: 'f32' });

/**
 * The space behind the flock (VIS-04, PH3.2, mockup UI-015 rev 7, DEC-0102): one mesh over the
 * whole screen, behind everything, drawn by sky.frag at full resolution from the nebula cache
 * (nebula.ts), a tile of noise and a tile of stars. Its textures are made the first time it shows.
 *
 * How it scales (DEC-0079): one full-screen pass a frame and a few strips of the cache; every
 * texture sample starts at a point worked out in doubles here, so the cost and the precision are
 * the same anywhere in the world.
 */
export class Sky {
  readonly mesh: Mesh<Geometry, Shader>;
  readonly nebula = new NebulaCache();
  private readonly shader: Shader;
  private readonly geometry: Geometry;
  private readonly positions = new Float32Array(8);
  private readonly uniforms = new UniformGroup({
    uSize: { value: new Float32Array(2), type: 'vec2<f32>' },
    uPpu: f1(200),
    uMapA: v4(),
    uMapB: v4(),
    uFade: f1(0),
    uSmp: {
      value: new Float32Array(4 * SKY_SAMPLES.length),
      type: 'vec4<f32>',
      size: SKY_SAMPLES.length,
    },
    uDust: f1(1),
    uDustBright: f1(1),
    uClouds: f1(1),
    uWarm: v3(),
    uCool: v3(),
    uSkyBright: f1(1),
    uTint: f1(1),
    uTexAmt: f1(1),
  });
  private tiles: { noise: Texture; stars: Texture } | undefined;

  constructor() {
    this.geometry = new Geometry({
      attributes: {
        aPosition: this.positions,
        aUV: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
      },
      indexBuffer: new Uint32Array([0, 1, 2, 0, 2, 3]),
    });
    this.shader = Shader.from({
      gl: { vertex: fullscreenVert, fragment: skyFrag },
      resources: {
        skyUniforms: this.uniforms,
        uTexA: Texture.WHITE.source,
        uTexB: Texture.WHITE.source,
        uStars: Texture.WHITE.source,
        uNoise: Texture.WHITE.source,
      },
    });
    this.mesh = new Mesh({ geometry: this.geometry, shader: this.shader, label: 'sky' });
    this.mesh.visible = false;
  }

  /**
   * Shows the sky (or hides it and frees its caches, `on` false) for a `width` × `height`
   * screen, the camera's sky place at `view`.
   */
  update(
    renderer: Renderer,
    on: boolean,
    view: SkyView,
    width: number,
    height: number,
    seconds: number,
    fx: SkyTuning,
    style: Style,
  ): void {
    if (!on) {
      if (this.mesh.visible) this.nebula.release();
      this.mesh.visible = false;
      return;
    }
    this.mesh.visible = true;
    const res = this.shader.resources as Record<string, unknown>;
    if (!this.tiles) {
      this.tiles = { noise: skyNoiseTile(), stars: skyStarTile() };
      res.uNoise = this.tiles.noise.source;
      res.uStars = this.tiles.stars.source;
    }
    this.nebula.update(renderer, view, width, height, seconds, fx, style);
    const a = this.nebula.shown;
    if (!a) return;
    const b = this.nebula.incoming ?? a;
    res.uTexA = a.tex.source;
    res.uTexB = b.tex.source;

    const u = this.uniforms.uniforms as Record<string, unknown>;
    (u.uSize as Float32Array).set([width, height]);
    u.uPpu = view.ppu;
    (u.uMapA as Float32Array).set([view.x - a.cx, view.y - a.cy, a.uw, a.uh]);
    (u.uMapB as Float32Array).set([view.x - b.cx, view.y - b.cy, b.uw, b.uh]);
    u.uFade = this.nebula.incoming ? this.nebula.fade : 0;
    skySampleStarts(view.x, view.y, fx.fineStarSize, u.uSmp as Float32Array);
    u.uDust = fx.fineStarCount;
    u.uDustBright = fx.fineStars;
    u.uClouds = fx.starClouds;
    u.uSkyBright = fx.skyBright;
    u.uTint = fx.skyTint;
    u.uTexAmt = fx.skyTexture;
    unitOf(style.warm, u.uWarm as Float32Array);
    unitOf(style.cool, u.uCool as Float32Array);

    const p = this.positions;
    if (p[2] !== width || p[5] !== height) {
      p.set([0, 0, width, 0, width, height, 0, height]);
      this.geometry.getBuffer('aPosition').update();
    }
  }

  destroy(): void {
    this.nebula.destroy();
    this.mesh.destroy();
    this.geometry.destroy();
    this.shader.destroy();
    this.tiles?.noise.destroy(true);
    this.tiles?.stars.destroy(true);
  }
}
