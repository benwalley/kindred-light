/**
 * Mockup UI-017 rev 2's darkness, taken from mockup UI-018 rev 1 (dropped, its source not kept;
 * PH4.3, DEC-0114, DEC-0115) as the owner asked: the Cloud edge, Dim where you have been, black where you have
 * never been, bright round your groups, your planet and lit beacons. build.mjs slots `DARK.mesh`
 * into the real play scene over the sky, planets and motes (under the beacons, lines, sparks and
 * marks) and calls `DARK.frame` with the camera each frame. main.ts marks where your groups have
 * been and says where the bright places are (beacons.ts adds the lit beacons).
 *
 * Where you have been is a grid of cells `CELL` px wide, kept in chunks made only where you go
 * (so it grows with the area flown, nothing else). Each cell holds how far inside your sight it
 * has been, 0 to 255, falling off over `RAMP` px either side of the sight's edge, so the drawn
 * edge is a smooth curve, not squares. Each frame a window of cells round the camera goes to the
 * GPU as a small texture, rebuilt only when it moves a cell or a mark changes it; a shader draws
 * the darkness from it and from up to `MAX_SOURCES` bright circles. Nothing here grows with play
 * time; what a frame costs depends on the screen, not the world.
 */
import { CanvasSource, Geometry, Mesh, Shader, UniformGroup } from 'pixi.js';
import fullscreenVert from '../../src/render/shaders/fullscreen.vert?raw';
import { skyNoiseTile } from '../../src/render/effects/sky-textures';

/** World px per cell of where you have been. */
export const CELL = 128;
/** World px from the sight's edge to fully in (or fully out): the stored values' fall-off. */
export const RAMP = 512;
const CHUNK = 64;
/** Cells across the window sent to the GPU each frame. */
export const WIN = 224;
export const MAX_SOURCES = 24;
/** World px per tile of the cloud edge's noise. */
const NOISE_TILE = 2600;

export type EdgeId = 'crisp' | 'soft' | 'cloud';
export type BeenId = 'dim' | 'veil' | 'full';
export type MemoryId = 'remember' | 'now';

export const OPTS = {
  edge: 'cloud' as EdgeId,
  been: 'dim' as BeenId,
  memory: 'remember' as MemoryId,
  /** Brightness where you have been (Dim and Veil), 0 to 1. */
  beenLight: 0.55,
  /** Brightness where you have never been: 0 is black. */
  dark: 0,
  /** How wide the edge is, × the edge's own width. */
  edgeWidth: 1,
};

const FRAG = `
precision highp float;
in vec2 vUV;
out vec4 finalColor;
uniform sampler2D uSeen;
uniform sampler2D uNoise;
uniform vec2 uSize;
uniform float uZoom;
uniform vec2 uWin;
uniform float uCell;
uniform float uWinN;
uniform float uRamp;
uniform vec2 uNoiseAt;
uniform float uNoiseTile;
uniform vec4 uSrc[${MAX_SOURCES}];
uniform float uSrcN;
uniform float uDark;
uniform float uBeen;
uniform float uMemory;
uniform float uEdge;
uniform float uEdgeW;
uniform vec3 uVeil;
uniform float uVeilAmt;
uniform float uTime;

float edgeOf(float v, float halfW) { return smoothstep(0.5 - halfW, 0.5 + halfW, v); }

void main() {
  vec2 rel = (vUV * uSize - 0.5 * uSize) / uZoom;
  float perPx = 0.5 / uRamp;
  float halfW = perPx * 2.0 * uEdgeW / uZoom;
  float n = 0.0;
  if (uEdge > 1.5) {
    vec2 p = (rel + uNoiseAt) / uNoiseTile;
    float a = texture(uNoise, p).r;
    float b = texture(uNoise, p * 2.7 + vec2(0.37, 0.71) + vec2(uTime * 0.004, -uTime * 0.003)).g;
    n = (a * 0.6 + b * 0.4 - 0.5) * 1.1 * uEdgeW;
    halfW = perPx * (30.0 * uEdgeW + 3.0 / uZoom);
  } else if (uEdge > 0.5) {
    halfW = perPx * 230.0 * uEdgeW;
  }
  halfW = clamp(halfW, 0.002, 0.49);
  float seen = texture(uSeen, (rel + uWin) / (uCell * uWinN)).r;
  float been = edgeOf(seen + n, halfW) * uMemory;
  float lit = 0.0;
  for (int i = 0; i < ${MAX_SOURCES}; i++) {
    if (float(i) >= uSrcN) break;
    vec4 s = uSrc[i];
    float v = 0.5 + (s.z - length(rel - s.xy)) * perPx;
    lit = max(lit, edgeOf(v + n, halfW));
  }
  float light = max(uDark, max(been * uBeen, lit));
  float a = 1.0 - light;
  vec3 rgb = uVeil * (uVeilAmt * been * (1.0 - lit));
  finalColor = vec4(rgb * a, a);
}
`;

const f1 = (value: number): { value: number; type: 'f32' } => ({ value, type: 'f32' });

class Darkness {
  readonly mesh: Mesh<Geometry, Shader>;
  /** Bright circles this frame: world x, y and reach, px. main.ts fills it. */
  readonly sources: { x: number; y: number; r: number }[] = [];
  /** Cells you have been to, for the chip. */
  cellsSeen = 0;
  private readonly chunks = new Map<number, Uint8Array>();
  private readonly canvas = document.createElement('canvas');
  private readonly ctx: CanvasRenderingContext2D;
  private readonly image: ImageData;
  private readonly source: CanvasSource;
  private readonly positions = new Float32Array(8);
  private readonly geometry: Geometry;
  private readonly uniforms = new UniformGroup({
    uSize: { value: new Float32Array(2), type: 'vec2<f32>' },
    uZoom: f1(1),
    uWin: { value: new Float32Array(2), type: 'vec2<f32>' },
    uCell: f1(CELL),
    uWinN: f1(WIN),
    uRamp: f1(RAMP),
    uNoiseAt: { value: new Float32Array(2), type: 'vec2<f32>' },
    uNoiseTile: f1(NOISE_TILE),
    uSrc: { value: new Float32Array(4 * MAX_SOURCES), type: 'vec4<f32>', size: MAX_SOURCES },
    uSrcN: f1(0),
    uDark: f1(0),
    uBeen: f1(0.55),
    uMemory: f1(1),
    uEdge: f1(0),
    uEdgeW: f1(1),
    uVeil: { value: new Float32Array([0.05, 0.08, 0.2]), type: 'vec3<f32>' },
    uVeilAmt: f1(0),
    uTime: f1(0),
  });
  private winX = Number.NaN;
  private winY = Number.NaN;
  private dirty = true;
  private time = 0;

  constructor() {
    this.canvas.width = this.canvas.height = WIN;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: false }) as CanvasRenderingContext2D;
    this.image = this.ctx.createImageData(WIN, WIN);
    for (let k = 0; k < WIN * WIN; k++) this.image.data[k * 4 + 3] = 255;
    this.source = new CanvasSource({ resource: this.canvas, scaleMode: 'linear', addressMode: 'clamp-to-edge' });
    this.geometry = new Geometry({
      attributes: { aPosition: this.positions, aUV: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]) },
      indexBuffer: new Uint32Array([0, 1, 2, 0, 2, 3]),
    });
    const shader = Shader.from({
      gl: { vertex: fullscreenVert, fragment: FRAG },
      resources: { darkUniforms: this.uniforms, uSeen: this.source, uNoise: skyNoiseTile().source },
    });
    this.mesh = new Mesh({ geometry: this.geometry, shader, label: 'UI-017 darkness' });
  }

  private chunk(cx: number, cy: number, make: boolean): Uint8Array | undefined {
    const key = (Math.floor(cx / CHUNK) + 32768) * 65536 + (Math.floor(cy / CHUNK) + 32768);
    let c = this.chunks.get(key);
    if (!c && make) {
      c = new Uint8Array(CHUNK * CHUNK);
      this.chunks.set(key, c);
    }
    return c;
  }

  /** Your sight reached `r` px round world `x`, `y`. */
  mark(x: number, y: number, r: number): void {
    const reach = r + RAMP;
    const c0x = Math.floor((x - reach) / CELL);
    const c1x = Math.floor((x + reach) / CELL);
    const c0y = Math.floor((y - reach) / CELL);
    const c1y = Math.floor((y + reach) / CELL);
    for (let cy = c0y; cy <= c1y; cy++) {
      for (let cx = c0x; cx <= c1x; cx++) {
        const d = Math.hypot((cx + 0.5) * CELL - x, (cy + 0.5) * CELL - y);
        const v = Math.round(Math.max(0, Math.min(1, 0.5 + ((r - d) * 0.5) / RAMP)) * 255);
        if (v <= 0) continue;
        const c = this.chunk(cx, cy, true) as Uint8Array;
        const k = (cy - Math.floor(cy / CHUNK) * CHUNK) * CHUNK + (cx - Math.floor(cx / CHUNK) * CHUNK);
        const old = c[k] ?? 0;
        if (v > old) {
          if (old < 128 && v >= 128) this.cellsSeen++;
          c[k] = v;
          this.dirty = true;
        }
      }
    }
  }

  /** Forgets everywhere you have been. */
  forget(): void {
    this.chunks.clear();
    this.cellsSeen = 0;
    this.dirty = true;
  }

  /** Bytes the grid would take saved plainly (a byte a cell, chunks you have touched). */
  get bytes(): number {
    return this.chunks.size * CHUNK * CHUNK;
  }

  private rebuild(ox: number, oy: number): void {
    const data = this.image.data;
    for (let j = 0; j < WIN; j++) {
      const cy = oy + j;
      let chunkX = Number.NaN;
      let c: Uint8Array | undefined;
      for (let i = 0; i < WIN; i++) {
        const cx = ox + i;
        const kx = Math.floor(cx / CHUNK);
        if (kx !== chunkX) {
          chunkX = kx;
          c = this.chunk(cx, cy, false);
        }
        const v = c ? (c[(cy - Math.floor(cy / CHUNK) * CHUNK) * CHUNK + (cx - kx * CHUNK)] ?? 0) : 0;
        data[(j * WIN + i) * 4] = v;
      }
    }
    this.ctx.putImageData(this.image, 0, 0);
    this.source.update();
  }

  /** Called by the play scene each frame with its camera and the screen (CSS px). */
  frame(camX: number, camY: number, zoom: number, w: number, h: number, seconds: number): void {
    this.time += seconds;
    const p = this.positions;
    if (p[2] !== w || p[5] !== h) {
      p.set([0, 0, w, 0, w, h, 0, h]);
      this.geometry.getBuffer('aPosition').update();
    }
    const ox = Math.floor(camX / CELL) - WIN / 2;
    const oy = Math.floor(camY / CELL) - WIN / 2;
    if (this.dirty || ox !== this.winX || oy !== this.winY) {
      this.rebuild(ox, oy);
      this.winX = ox;
      this.winY = oy;
      this.dirty = false;
    }
    const u = this.uniforms.uniforms as Record<string, unknown> & {
      uSize: Float32Array;
      uWin: Float32Array;
      uNoiseAt: Float32Array;
      uSrc: Float32Array;
    };
    u.uSize[0] = w;
    u.uSize[1] = h;
    u.uZoom = zoom;
    u.uWin[0] = camX - ox * CELL;
    u.uWin[1] = camY - oy * CELL;
    const period = NOISE_TILE;
    u.uNoiseAt[0] = camX - Math.floor(camX / period) * period;
    u.uNoiseAt[1] = camY - Math.floor(camY / period) * period;
    const n = Math.min(MAX_SOURCES, this.sources.length);
    for (let k = 0; k < n; k++) {
      const s = this.sources[k] as { x: number; y: number; r: number };
      u.uSrc[k * 4] = s.x - camX;
      u.uSrc[k * 4 + 1] = s.y - camY;
      u.uSrc[k * 4 + 2] = s.r;
    }
    u.uSrcN = n;
    u.uDark = OPTS.dark;
    u.uBeen = OPTS.been === 'full' ? 1 : OPTS.beenLight;
    u.uMemory = OPTS.memory === 'remember' ? 1 : 0;
    u.uEdge = OPTS.edge === 'crisp' ? 0 : OPTS.edge === 'soft' ? 1 : 2;
    u.uEdgeW = OPTS.edgeWidth;
    u.uVeilAmt = OPTS.been === 'veil' ? 1 : 0;
    u.uTime = this.time;
    this.uniforms.update();
  }
}

export const DARK = new Darkness();
