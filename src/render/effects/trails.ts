import { Container, Geometry, Mesh, Shader } from 'pixi.js';
import trailFrag from '../shaders/trail.frag?raw';
import trailVert from '../shaders/trail.vert?raw';
import { strideFor } from './fx-math';
import {
  clearTrail,
  trailIndexBuffer,
  trailSideBuffer,
  trailVertices,
  writeTrail,
} from './trail-geometry';

export interface TrailTuning {
  readonly trailSeconds: number;
  readonly trailPoints: number;
  readonly trailWidth: number;
  readonly trailAlpha: number;
  readonly trailMax: number;
}

/** A jump longer than this between two samples (world px) cuts the trail there: a teleport. */
const TRAIL_BREAK = 600;
/** Trails shorter than this on screen, px, are not drawn: a spark at rest leaves none. */
const TRAIL_MIN_LENGTH = 1;

/**
 * Spark trails (VIS-07, rendering.md pass 6, PH3.1): short fading ribbons from a ring buffer of
 * each spark's recent places, `fx.trailPoints` of them over `fx.trailSeconds`, drawn as one
 * mesh in one draw call. Places are kept in world px for every spark (a fixed amount of work
 * per spark); ribbons are built only for sparks on screen, at most `fx.trailMax` of them,
 * every second, third... one past that, so the cost stays fixed (DEC-0079).
 */
export class Trails {
  readonly layer = new Container({ label: 'trails' });
  private mesh: Mesh<Geometry, Shader> | undefined;
  private readonly shader = Shader.from({ gl: { vertex: trailVert, fragment: trailFrag } });
  private pos = new Float32Array(0);
  private shade = new Float32Array(0);
  /** Trails and points the mesh is built for. */
  private slots = 0;
  private points = 0;
  /** History: `points - 1` places per spark, world px; how many are filled; last frame seen. */
  private histX = new Float64Array(0);
  private histY = new Float64Array(0);
  private filled = new Uint8Array(0);
  private seenAt = new Uint32Array(0);
  private head = 0;
  private since = 0;
  private sampleNow = false;
  private frame = 1;
  private on = false;
  private used = 0;
  private usedBefore = 0;
  private seen = 0;
  private seenBefore = 0;
  private stride = 1;
  private width = 0;
  private height = 0;
  private camX = 0;
  private camY = 0;
  private zoom = 1;
  private every = 0.03;
  private alpha = 0.35;
  private widthBy = 0.8;
  private readonly xs = new Float64Array(33);
  private readonly ys = new Float64Array(33);
  private readonly shades = new Float64Array(33);

  constructor() {
    this.layer.blendMode = 'add';
    this.layer.visible = false;
  }

  begin(
    on: boolean,
    cameraX: number,
    cameraY: number,
    zoom: number,
    width: number,
    height: number,
    seconds: number,
    fx: TrailTuning,
  ): void {
    this.on = on;
    this.layer.visible = on;
    this.frame++;
    this.seenBefore = this.seen;
    this.seen = 0;
    this.usedBefore = this.used;
    this.used = 0;
    this.sampleNow = false;
    if (!on) return;
    const points = Math.max(2, Math.min(32, Math.round(fx.trailPoints))) + 1;
    const slots = Math.max(1, Math.round(fx.trailMax));
    if (points !== this.points || slots !== this.slots) this.build(slots, points);
    this.camX = cameraX;
    this.camY = cameraY;
    this.zoom = zoom;
    this.width = width;
    this.height = height;
    this.alpha = fx.trailAlpha;
    this.widthBy = fx.trailWidth;
    this.every = Math.max(1 / 240, fx.trailSeconds / (points - 1));
    this.since += seconds;
    if (this.since >= this.every) {
      this.since = Math.min(this.since - this.every, this.every);
      this.head = (this.head + 1) % (points - 1);
      this.sampleNow = true;
    }
    this.stride = strideFor(this.seenBefore, slots);
  }

  /**
   * Spark `i` is at world `wx`, `wy` (screen `sx`, `sy`), `halfWidth` screen px across and
   * `light` 0 to 1 bright. Call for every spark drawn, each frame.
   */
  spark(
    i: number,
    wx: number,
    wy: number,
    sx: number,
    sy: number,
    halfWidth: number,
    light: number,
  ): void {
    if (!this.on) return;
    const hist = this.points - 1;
    if (i >= this.filled.length) this.grow(i + 1);
    const base = i * hist;
    // A spark not drawn last frame (new, or back from off) starts a fresh trail.
    if (this.seenAt[i] !== this.frame - 1) this.filled[i] = 0;
    this.seenAt[i] = this.frame;
    if (this.sampleNow) {
      this.histX[base + this.head] = wx;
      this.histY[base + this.head] = wy;
      this.filled[i] = Math.min(hist, (this.filled[i] ?? 0) + 1);
    }
    const m = halfWidth + 4;
    if (sx < -m || sy < -m || sx > this.width + m || sy > this.height + m) return;
    const k = this.seen++;
    if (k % this.stride !== 0 || this.used >= this.slots) return;
    const have = this.filled[i] ?? 0;
    if (have === 0) return;
    // The head where the spark is drawn, then its places newest first, fading with age.
    const xs = this.xs;
    const ys = this.ys;
    const shades = this.shades;
    xs[0] = sx;
    ys[0] = sy;
    shades[0] = light * this.alpha;
    const age = this.since / this.every;
    let count = 1;
    let length = 0;
    let lastX = wx;
    let lastY = wy;
    for (let j = 0; j < have; j++) {
      const slot = (this.head - j + hist) % hist;
      const px = this.histX[base + slot] ?? wx;
      const py = this.histY[base + slot] ?? wy;
      if (Math.abs(px - lastX) + Math.abs(py - lastY) > TRAIL_BREAK) break;
      const x = (px - this.camX) * this.zoom + this.width / 2;
      const y = (py - this.camY) * this.zoom + this.height / 2;
      length += Math.abs(x - (xs[count - 1] ?? x)) + Math.abs(y - (ys[count - 1] ?? y));
      xs[count] = x;
      ys[count] = y;
      shades[count] = light * this.alpha * Math.max(0, 1 - (j + age) / hist);
      count++;
      lastX = px;
      lastY = py;
    }
    if (count < 2 || length < TRAIL_MIN_LENGTH) return;
    writeTrail(
      this.pos,
      this.shade,
      this.used++,
      this.points,
      xs,
      ys,
      shades,
      count,
      halfWidth * this.widthBy,
    );
  }

  end(tint: number): void {
    const mesh = this.mesh;
    if (!this.on || !mesh) return;
    for (let s = this.used; s < this.usedBefore; s++) {
      clearTrail(this.pos, this.shade, s, this.points);
    }
    const reach = Math.max(this.used, this.usedBefore) * trailVertices(this.points);
    mesh.geometry.getBuffer('aPosition').update(reach * 2 * 4);
    mesh.geometry.getBuffer('aShade').update(reach * 4);
    mesh.tint = tint;
  }

  private dropMesh(): void {
    const mesh = this.mesh;
    if (!mesh) return;
    const geometry = mesh.geometry;
    mesh.destroy();
    geometry.destroy();
    this.mesh = undefined;
  }

  private build(slots: number, points: number): void {
    this.dropMesh();
    this.slots = slots;
    this.points = points;
    this.used = this.usedBefore = 0;
    this.pos = new Float32Array(slots * trailVertices(points) * 2);
    this.shade = new Float32Array(slots * trailVertices(points));
    const geometry = new Geometry({
      attributes: {
        aPosition: this.pos,
        aShade: this.shade,
        aSide: trailSideBuffer(slots, points),
      },
      indexBuffer: trailIndexBuffer(slots, points),
    });
    this.mesh = new Mesh({ geometry, shader: this.shader });
    this.layer.addChild(this.mesh);
    // A new history length: every trail starts again.
    this.histX = new Float64Array(this.filled.length * (points - 1));
    this.histY = new Float64Array(this.filled.length * (points - 1));
    this.filled.fill(0);
    this.head = 0;
  }

  private grow(count: number): void {
    const n = Math.max(count, this.filled.length * 2, 64);
    const hist = this.points - 1;
    const hx = new Float64Array(n * hist);
    hx.set(this.histX);
    this.histX = hx;
    const hy = new Float64Array(n * hist);
    hy.set(this.histY);
    this.histY = hy;
    const f = new Uint8Array(n);
    f.set(this.filled);
    this.filled = f;
    const s = new Uint32Array(n);
    s.set(this.seenAt);
    this.seenAt = s;
  }

  destroy(): void {
    this.dropMesh();
    this.layer.destroy({ children: true });
    this.shader.destroy();
  }
}
