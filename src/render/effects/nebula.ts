import {
  Container,
  Geometry,
  Mesh,
  RenderTexture,
  Shader,
  UniformGroup,
  type Renderer,
} from 'pixi.js';
import fullscreenVert from '../shaders/fullscreen.vert?raw';
import nebulaFrag from '../shaders/nebula.frag?raw';
import { unitOf, type Style } from '../styles';
import {
  NebulaPlan,
  SparePool,
  type CachePainter,
  type PlannedCache,
  type PlanSettings,
} from './nebula-plan';
import {
  areaTurnAround,
  gasStarts,
  GAS_OCTAVES,
  layerStart,
  MAX_NEBULAE,
  nebulaeIn,
  SKY_LAYERS,
  type Nebula,
  type SkyView,
} from './sky-place';

export interface NebulaTuning {
  readonly skyNebulae: number;
  readonly skyCrisp: number;
  readonly skyDust: number;
  readonly skyRims: number;
  readonly skyGas: number;
  readonly skyGlow: number;
  readonly skyHaze: number;
  readonly skyArea: number;
  readonly skyHue: number;
  readonly skyColour: number;
  readonly skyCover: number;
  readonly skyRes: number;
  readonly skySteps: number;
  readonly skyStrips: number;
}

/** A cache as drawn: its texture and where it is. */
export type DrawnCache = PlannedCache<RenderTexture>;

/** Spare cache textures kept for reuse. */
const SPARE = 2;

/** The look settings: any change draws the cache again at once (a tuning panel edit). */
const LOOK_KEYS = [
  'skyNebulae',
  'skyCrisp',
  'skyDust',
  'skyRims',
  'skyGas',
  'skyGlow',
  'skyHaze',
  'skyArea',
  'skyHue',
  'skyColour',
  'skyCover',
] as const satisfies readonly (keyof NebulaTuning)[];

const v3 = (): { value: Float32Array; type: 'vec3<f32>' } => ({
  value: new Float32Array(3),
  type: 'vec3<f32>',
});
const v2 = (): { value: Float32Array; type: 'vec2<f32>' } => ({
  value: new Float32Array(2),
  type: 'vec2<f32>',
});
const f1 = (value: number): { value: number; type: 'f32' } => ({ value, type: 'f32' });
const list = (n: number): { value: Float32Array; type: 'vec4<f32>'; size: number } => ({
  value: new Float32Array(4 * n),
  type: 'vec4<f32>',
  size: n,
});

/**
 * The nebulae (VIS-04, PH3.2, UI-015 rev 7): far back and moving little, so drawn by nebula.frag
 * into a cache a quarter of the screen bigger than it each way, a few strips a frame (each strip
 * a separate draw that keeps the rest). When to draw and where is nebula-plan.ts (pure, tested):
 * this draws what it says, with the GPU.
 *
 * How it scales (DEC-0079): a cache is the screen's size, each strip lists the few nebulae near
 * it (found by place), and every position reaches the GPU relative to the cache's middle, with
 * the noise's starting points wrapped in doubles, so the work and the precision are the same
 * anywhere in the world.
 */
export class NebulaCache implements CachePainter<RenderTexture> {
  private readonly plan = new NebulaPlan<RenderTexture>();
  private readonly settings: PlanSettings = {
    look: 0,
    grade: 0,
    density: 1,
    perFrame: 2,
    instant: false,
    drawing: false,
  };
  /** The look and grade last seen, to tell when they change without building a key a frame. */
  private readonly lookSeen = new Float64Array(LOOK_KEYS.length);
  private styleSeen = '';
  private readonly gradeSeen = new Float64Array(2);
  private readonly spare = new SparePool<RenderTexture>(
    SPARE,
    (width, height) => RenderTexture.create({ width, height, resolution: 1 }),
    (tex) => tex.destroy(true),
  );
  private readonly found: Nebula[] = [];
  // Set for the painter's calls during `update`.
  private renderer: Renderer | undefined;
  private fx: NebulaTuning | undefined;
  private style: Style | undefined;
  private readonly uniforms = new UniformGroup({
    uSize: v2(),
    uTexel: f1(200),
    uSteps: f1(32),
    uCount: f1(0),
    uCx: list(MAX_NEBULAE),
    uCp: list(MAX_NEBULAE),
    uCq: list(MAX_NEBULAE),
    uLobes: v2(),
    uWarp0: v2(),
    uWarp1: v2(),
    uFil: v2(),
    uCirrus: v2(),
    uG: { value: new Float32Array(3 * GAS_OCTAVES), type: 'vec3<f32>', size: GAS_OCTAVES },
    uAreaTurn: v3(),
    uStrength: f1(1),
    uSharp: f1(0.6),
    uDust: f1(1),
    uRims: f1(1),
    uGas: f1(1),
    uGlow: f1(1),
    uHaze: f1(1),
    uHue: f1(0),
    uSat: f1(1),
    uSpace: v3(),
    uColorA: v3(),
    uColorB: v3(),
    uColorC: v3(),
    uColorD: v3(),
    uWarm: v3(),
    uCool: v3(),
  });
  private readonly pass = new StripPass(nebulaFrag, { nebulaUniforms: this.uniforms });

  /** The cache on screen, and the one fading in over it (`fade` 0 to 1). */
  get shown(): DrawnCache | undefined {
    return this.plan.shown;
  }
  get incoming(): DrawnCache | undefined {
    return this.plan.incoming;
  }
  get fade(): number {
    return this.plan.fade;
  }
  /** For checking: caches drawn at once and a few strips at a time, and the most strips a frame. */
  get drawnAtOnce(): number {
    return this.plan.atOnce;
  }
  get drawnInStrips(): number {
    return this.plan.inStrips;
  }
  get mostStrips(): number {
    return this.plan.most;
  }

  /**
   * Keeps the cache ahead of the view at `view` on a `width` × `height` screen, `seconds` since
   * the last frame. `instant`: with nothing shown, draw it at once (the game's first frame).
   * `drawing` false: the sky is fading out; start nothing.
   */
  update(
    renderer: Renderer,
    view: SkyView,
    width: number,
    height: number,
    seconds: number,
    fx: NebulaTuning,
    style: Style,
    instant: boolean,
    drawing: boolean,
  ): void {
    const s = this.settings;
    if (this.changed(fx, style)) s.look++;
    const res = Math.max(1, Math.round(fx.skyRes));
    const steps = Math.max(4, Math.min(64, Math.round(fx.skySteps)));
    if (this.gradeSeen[0] !== res || this.gradeSeen[1] !== steps) {
      this.gradeSeen[0] = res;
      this.gradeSeen[1] = steps;
      s.grade++;
    }
    s.density = 1 / res;
    s.perFrame = fx.skyStrips;
    s.instant = instant;
    s.drawing = drawing;
    this.renderer = renderer;
    this.fx = fx;
    this.style = style;
    this.plan.update(this, view.x, view.y, view.ppu, width, height, seconds, s);
  }

  /** Frees every cache (the sky is off). */
  release(): void {
    this.plan.release(this);
    this.spare.clear();
  }

  destroy(): void {
    this.release();
    this.pass.destroy();
  }

  take(width: number, height: number): RenderTexture {
    return this.spare.take(width, height);
  }

  giveBack(tex: RenderTexture): void {
    this.spare.giveBack(tex);
  }

  begin(job: DrawnCache): void {
    if (this.fx && this.style) this.setUniforms(job, this.fx, this.style);
  }

  paint(job: DrawnCache, y0: number, y1: number, u0: number, u1: number): void {
    if (!this.renderer || !this.fx) return;
    this.setNebulae(job, u0, u1, this.fx.skyCover);
    this.pass.draw(this.renderer, job.tex, y0, y1);
  }

  /** Whether any look setting changed since the last frame (and notes the new ones). */
  private changed(fx: NebulaTuning, style: Style): boolean {
    let changed = style.name !== this.styleSeen;
    this.styleSeen = style.name;
    for (let k = 0; k < LOOK_KEYS.length; k++) {
      const value = fx[LOOK_KEYS[k] as (typeof LOOK_KEYS)[number]];
      if (this.lookSeen[k] !== value) {
        this.lookSeen[k] = value;
        changed = true;
      }
    }
    return changed;
  }

  /** The nebulae reaching rows `y0` to `y1` (sky units) of the job, relative to its middle. */
  private setNebulae(job: DrawnCache, y0: number, y1: number, cover: number): void {
    const u = this.uniforms.uniforms as Record<string, unknown>;
    const found = nebulaeIn(job.cx - job.uw / 2, y0, job.cx + job.uw / 2, y1, cover, this.found);
    const cx = u.uCx as Float32Array;
    const cp = u.uCp as Float32Array;
    const cq = u.uCq as Float32Array;
    found.forEach((n, k) => {
      cx.set([n.x - job.cx, n.y - job.cy, n.r, n.zc], k * 4);
      cp.set([n.power, n.turn, n.hollow, n.gas], k * 4);
      cq.set([n.octaves, n.shell, 0, 0], k * 4);
    });
    u.uCount = found.length;
  }

  private setUniforms(job: DrawnCache, fx: NebulaTuning, style: Style): void {
    const u = this.uniforms.uniforms as Record<string, unknown>;
    (u.uSize as Float32Array).set([job.uw, job.uh]);
    u.uTexel = job.tex.width / job.uw;
    u.uSteps = Math.max(4, Math.min(64, Math.round(fx.skySteps)));
    const start = (name: string, cells: number): void => {
      const v = u[name] as Float32Array;
      v[0] = layerStart(job.cx, cells);
      v[1] = layerStart(job.cy, cells);
    };
    start('uLobes', SKY_LAYERS.lobes);
    start('uWarp0', SKY_LAYERS.warp0);
    start('uWarp1', SKY_LAYERS.warp1);
    start('uFil', SKY_LAYERS.fil);
    start('uCirrus', SKY_LAYERS.cirrus);
    gasStarts(job.cx, job.cy, u.uG as Float32Array);
    areaTurnAround(job.cx, job.cy, fx.skyArea, u.uAreaTurn as Float32Array);
    u.uStrength = fx.skyNebulae;
    u.uSharp = fx.skyCrisp;
    u.uDust = fx.skyDust;
    u.uRims = fx.skyRims;
    u.uGas = fx.skyGas;
    u.uGlow = fx.skyGlow;
    u.uHaze = fx.skyHaze;
    u.uHue = (fx.skyHue * Math.PI) / 180;
    u.uSat = fx.skyColour;
    unitOf(style.space, u.uSpace as Float32Array);
    unitOf(style.nebula[0], u.uColorA as Float32Array);
    unitOf(style.nebula[1], u.uColorB as Float32Array);
    unitOf(style.nebula[2], u.uColorC as Float32Array);
    unitOf(style.core, u.uColorD as Float32Array);
    unitOf(style.warm, u.uWarm as Float32Array);
    unitOf(style.cool, u.uCool as Float32Array);
  }
}

/**
 * A quad drawn over some rows of a target, keeping the rest (PH3.2): the nebula cache is drawn a
 * few strips a frame. WebGL only (DEC-0002), as every pass.
 */
class StripPass {
  private readonly shader: Shader;
  private readonly geometry: Geometry;
  private readonly holder = new Container({ label: 'strip pass' });
  private readonly positions = new Float32Array(8);
  private readonly uvs = new Float32Array(8);

  constructor(fragment: string, resources: Record<string, unknown>) {
    this.shader = Shader.from({ gl: { vertex: fullscreenVert, fragment }, resources });
    this.geometry = new Geometry({
      attributes: { aPosition: this.positions, aUV: this.uvs },
      indexBuffer: new Uint32Array([0, 1, 2, 0, 2, 3]),
    });
    const mesh = new Mesh({ geometry: this.geometry, shader: this.shader });
    // Written over, not blended: the cache's alpha is the stars' visibility (sky.frag).
    mesh.blendMode = 'none';
    this.holder.addChild(mesh);
  }

  /** Draws texel rows `y0` to `y1` of `target`. */
  draw(renderer: Renderer, target: RenderTexture, y0: number, y1: number): void {
    const w = target.width;
    const h = target.height;
    this.positions.set([0, y0, w, y0, w, y1, 0, y1]);
    this.uvs.set([0, y0 / h, 1, y0 / h, 1, y1 / h, 0, y1 / h]);
    this.geometry.getBuffer('aPosition').update();
    this.geometry.getBuffer('aUV').update();
    renderer.render({ container: this.holder, target, clear: false });
  }

  destroy(): void {
    this.holder.destroy({ children: true });
    this.geometry.destroy();
    this.shader.destroy();
  }
}
