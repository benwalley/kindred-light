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
  areaTurnAround,
  cacheArea,
  cacheHolds,
  cacheMargin,
  cacheStrips,
  gasStarts,
  GAS_OCTAVES,
  layerStart,
  MAX_NEBULAE,
  nebulaeIn,
  nextCacheCentre,
  SKY_LAYERS,
  type CacheArea,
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

/** A cache as drawn: its texture, where it is, and the settings it was drawn with. */
export interface DrawnCache extends CacheArea {
  readonly tex: RenderTexture;
  readonly key: string;
}

interface Job extends DrawnCache {
  row: number;
  readonly strips: number;
}

/** A new cache fades in over the last for this long, s. */
const FADE_S = 0.4;
/** Spare cache textures kept for reuse. */
const SPARE = 2;
/** The largest cache texture, texels. */
const MAX_TEXELS = 2048;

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
 * a separate draw that keeps the rest), and drawn again only when the view will soon near its
 * edge or the zoom changes by a fifth; the new cache fades in over the old. It is drawn all at
 * once only when there is none, the settings changed or the view jumped out of it.
 *
 * How it scales (DEC-0079): a cache is the screen's size, each strip lists the few nebulae near
 * it (found by place), and every position reaches the GPU relative to the cache's middle, with
 * the noise's starting points wrapped in doubles, so the work and the precision are the same
 * anywhere in the world.
 */
export class NebulaCache {
  /** The cache on screen, and the one fading in over it (`fade` 0 to 1). */
  shown: DrawnCache | undefined;
  incoming: DrawnCache | undefined;
  fade = 1;
  /** For checking: caches drawn at once, and a few strips at a time. */
  drawnAtOnce = 0;
  drawnInStrips = 0;
  private job: Job | undefined;
  private readonly spare: RenderTexture[] = [];
  private readonly last = { x: 0, y: 0, vx: 0, vy: 0 };
  private readonly found: Nebula[] = [];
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

  /**
   * Keeps the cache ahead of the view at `view` on a `width` × `height` screen, `seconds` since
   * the last frame.
   */
  update(
    renderer: Renderer,
    view: SkyView,
    width: number,
    height: number,
    seconds: number,
    fx: NebulaTuning,
    style: Style,
  ): void {
    const { x, y, ppu } = view;
    const last = this.last;
    if (seconds > 0) {
      const k = Math.min(1, seconds * 4);
      last.vx += ((x - last.x) / seconds - last.vx) * k;
      last.vy += ((y - last.y) / seconds - last.vy) * k;
    }
    // A jump (a new place, the first frame) is not motion.
    if (Math.hypot(x - last.x, y - last.y) > 2) last.vx = last.vy = 0;
    last.x = x;
    last.y = y;

    const key = settingsKey(fx, style);
    const latest = this.incoming ?? this.shown;
    if (!latest || latest.key !== key || !cacheHolds(latest, x, y, ppu, width, height, 0)) {
      // Nothing that will do: draw it all now.
      if (this.job) this.giveBack(this.job.tex);
      this.job = undefined;
      const job = this.newJob(x, y, ppu, width, height, key, fx);
      this.drawStrips(renderer, job, job.strips, fx, style);
      this.giveBack(this.shown?.tex);
      this.giveBack(this.incoming?.tex);
      this.shown = job;
      this.incoming = undefined;
      this.fade = 1;
      this.drawnAtOnce++;
      return;
    }
    if (!this.job) {
      const next = nextCacheCentre(latest, x, y, ppu, last.vx, last.vy, width, height);
      if (next) this.job = this.newJob(next.x, next.y, ppu, width, height, key, fx);
    }
    const perFrame = Math.max(1, Math.round(fx.skyStrips));
    if (this.job && this.fade >= 1 && this.drawStrips(renderer, this.job, perFrame, fx, style)) {
      if (this.incoming) {
        this.giveBack(this.shown?.tex);
        this.shown = this.incoming;
      }
      this.incoming = this.job;
      this.job = undefined;
      this.fade = 0;
      this.drawnInStrips++;
    }
    if (this.incoming) {
      this.fade = Math.min(1, this.fade + seconds / FADE_S);
      if (this.fade >= 1) {
        this.giveBack(this.shown?.tex);
        this.shown = this.incoming;
        this.incoming = undefined;
      }
    }
  }

  /** Frees every cache (the sky was switched off). */
  release(): void {
    for (const tex of [this.shown?.tex, this.incoming?.tex, this.job?.tex, ...this.spare])
      tex?.destroy(true);
    this.shown = this.incoming = this.job = undefined;
    this.spare.length = 0;
    this.fade = 1;
  }

  destroy(): void {
    this.release();
    this.pass.destroy();
  }

  private newJob(
    cx: number,
    cy: number,
    ppu: number,
    width: number,
    height: number,
    key: string,
    fx: NebulaTuning,
  ): Job {
    const area = cacheArea(cx, cy, ppu, width, height);
    const m = cacheMargin(width, height);
    const density = 1 / Math.max(1, Math.round(fx.skyRes));
    const tw = Math.max(1, Math.min(MAX_TEXELS, Math.round((width + 2 * m) * density)));
    const th = Math.max(1, Math.min(MAX_TEXELS, Math.round((height + 2 * m) * density)));
    return { ...area, tex: this.take(tw, th), key, row: 0, strips: cacheStrips(area.uh) };
  }

  /** Draws the job's next `count` strips; true when it is done. */
  private drawStrips(
    renderer: Renderer,
    job: Job,
    count: number,
    fx: NebulaTuning,
    style: Style,
  ): boolean {
    this.setUniforms(job, fx, style);
    const h = job.tex.height;
    const top = job.cy - job.uh / 2;
    for (let k = 0; k < count && job.row < job.strips; k++, job.row++) {
      const y0 = Math.round((h * job.row) / job.strips);
      const y1 = Math.round((h * (job.row + 1)) / job.strips);
      if (y1 <= y0) continue;
      this.setNebulae(job, top + (job.uh * y0) / h, top + (job.uh * y1) / h, fx.skyCover);
      this.pass.draw(renderer, job.tex, y0, y1);
    }
    return job.row >= job.strips;
  }

  /** The nebulae reaching rows `y0` to `y1` (sky units) of the job, relative to its middle. */
  private setNebulae(job: Job, y0: number, y1: number, cover: number): void {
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

  private setUniforms(job: Job, fx: NebulaTuning, style: Style): void {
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

  private take(width: number, height: number): RenderTexture {
    const i = this.spare.findIndex((t) => t.width === width && t.height === height);
    if (i >= 0) {
      const [tex] = this.spare.splice(i, 1);
      if (tex) return tex;
    }
    return RenderTexture.create({ width, height, resolution: 1 });
  }

  private giveBack(tex: RenderTexture | undefined): void {
    if (!tex) return;
    if (this.spare.length < SPARE) this.spare.push(tex);
    else tex.destroy(true);
  }
}

/** Every setting a cache is drawn with: a change draws it again at once. */
function settingsKey(fx: NebulaTuning, style: Style): string {
  return [
    style.name,
    fx.skyNebulae,
    fx.skyCrisp,
    fx.skyDust,
    fx.skyRims,
    fx.skyGas,
    fx.skyGlow,
    fx.skyHaze,
    fx.skyArea,
    fx.skyHue,
    fx.skyColour,
    fx.skyCover,
    Math.round(fx.skyRes),
    Math.round(fx.skySteps),
  ].join();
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
