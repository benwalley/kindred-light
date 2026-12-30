import { CanvasSource, Geometry, Mesh, Shader, UniformGroup } from 'pixi.js';
import type { Tuning } from '../../config/tuning';
import { EXPLORED_CHUNK, SIGHT_RAMP, type SimQueries } from '../../sim';
import darknessFrag from '../shaders/darkness.frag?raw';
import fullscreenVert from '../shaders/fullscreen.vert?raw';
import { skyNoiseTile } from './sky-textures';

/**
 * The dark where you have never been (PH4.3, WLD-14 to WLD-17, mockup UI-017 rev 3, DEC-0118):
 * one full-screen quad over the sky, planets, motes and beacons, under your lines, sparks and
 * marks. The play scene says each frame where the bright circles are (`source`): round your
 * groups, your planet and lit beacons. Where you have been comes from the sim (`readExplored`): a
 * window of `WIN` × `WIN` cells round the camera goes to the GPU as a small texture, copied again
 * only when the camera moves a cell or the map grows (`getExploredVersion`).
 *
 * When everything on screen is fully lit (every point well inside where you have been or a bright
 * circle) the pass is skipped: zoomed in, near home and in lit beacons' light it costs nothing
 * (phones are fill-bound, PERF-02). darkness.frag fades the cloud out deep inside the light, so
 * the skip never changes what is drawn.
 *
 * Zoomed out to the map (PH4.6, UI-020) the window would no longer cover the screen, so it is
 * copied coarser: at level L each texel is the average of 2^L × 2^L cells. The coarse texels come
 * from a cache of each chunk's average at that level, rebuilt only when the chunk changes
 * (`getExploredStamp`). On the map the ground you have seen can be lifted by a faint blue
 * (`lift`).
 *
 * How it scales (DEC-0079): a frame costs the screen's pixels and at most `MAX_SOURCES` circles,
 * the skip check the cells on screen; a copy costs `WIN`² texels, plus a chunk's cells for each
 * chunk that changed; the cache holds at most `CACHE_MAX` chunks; none grows with the area
 * explored or play time. WebGL only (DEC-0002): on any other renderer it is not drawn and
 * nothing is dark.
 */

/** Cells across the window copied to the GPU: enough for the farthest zoom, the moment's too. */
export const WIN = 192;
/** The most bright circles one frame draws (darkness.frag's array). */
export const MAX_SOURCES = 32;
/** Past this many cells on screen the skip check gives up and the pass is drawn. */
const SKIP_CHECK_MAX = 4096;
/** World px per tile of the cloud edge's noise. */
const NOISE_TILE = 2600;
/** The coarsest level: a chunk's whole average in one texel. */
const MAX_LEVEL = Math.log2(EXPLORED_CHUNK);
/** The window keeps this many texels spare round the screen before going a level coarser. */
const LEVEL_SPARE = 16;
/** Coarse chunks kept; past this the least recently used are forgotten. */
const CACHE_MAX = 1024;

/**
 * The level the window needs for a screen `w` × `h` at `zoom` with cells `cell` px: 0 while
 * `WIN` cells cover it, then one coarser for each doubling (PH4.6).
 */
export function darknessLevel(w: number, h: number, zoom: number, cell: number): number {
  const view = Math.max(w, h) / Math.max(1e-6, zoom);
  let level = 0;
  while (level < MAX_LEVEL && view > cell * 2 ** level * (WIN - LEVEL_SPARE)) level++;
  return level;
}

/** `cells` (`n` × `n`) averaged down `level` times, 2 × 2 at a time. */
export function averageDown(cells: Uint8Array, n: number, level: number): Uint8Array {
  let from = cells;
  let size = n;
  for (let l = 0; l < level; l++) {
    const half = size >> 1;
    const to = new Uint8Array(half * half);
    for (let j = 0; j < half; j++) {
      for (let i = 0; i < half; i++) {
        const a = (j * 2 * size + i * 2) | 0;
        const sum =
          (from[a] ?? 0) + (from[a + 1] ?? 0) + (from[a + size] ?? 0) + (from[a + size + 1] ?? 0);
        to[j * half + i] = (sum + 2) >> 2;
      }
    }
    from = to;
    size = half;
  }
  return from;
}

const f1 = (value: number): { value: number; type: 'f32' } => ({ value, type: 'f32' });

export interface Darkness {
  readonly mesh: Mesh<Geometry, Shader>;
  /** Starts this frame's bright circles. */
  clearSources(): void;
  /** A bright circle this frame: world `x`, `y` and its reach, px. Ignored past `MAX_SOURCES`. */
  source(x: number, y: number, r: number): void;
  /**
   * Draws the frame for this camera and screen (CSS px). `lift` (0 to 1) tints the ground you have
   * seen a faint blue, on the map.
   */
  frame(
    camX: number,
    camY: number,
    zoom: number,
    w: number,
    h: number,
    seconds: number,
    reduced: boolean,
    lift?: number,
  ): void;
  /** The level the window was last copied at (0 in play; coarser on the map), for tests and debug. */
  readonly level: number;
  destroy(): void;
}

export function createDarkness(options: {
  readonly queries: SimQueries;
  readonly tuning: Tuning;
  readonly webgl: boolean;
}): Darkness {
  const { queries, tuning, webgl } = options;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = WIN;
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  const image = ctx.createImageData(WIN, WIN);
  for (let k = 0; k < WIN * WIN; k++) image.data[k * 4 + 3] = 255;
  const seen = new CanvasSource({
    resource: canvas,
    scaleMode: 'linear',
    addressMode: 'clamp-to-edge',
  });
  const positions = new Float32Array(8);
  const geometry = new Geometry({
    attributes: { aPosition: positions, aUV: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]) },
    indexBuffer: new Uint32Array([0, 1, 2, 0, 2, 3]),
  });
  const uniforms = new UniformGroup({
    uSize: { value: new Float32Array(2), type: 'vec2<f32>' },
    uZoom: f1(1),
    uWin: { value: new Float32Array(2), type: 'vec2<f32>' },
    uWinPx: f1(WIN * 128),
    uRamp: f1(SIGHT_RAMP),
    uNoiseAt: { value: new Float32Array(2), type: 'vec2<f32>' },
    uNoiseTile: f1(NOISE_TILE),
    uSrc: { value: new Float32Array(4 * MAX_SOURCES), type: 'vec4<f32>', size: MAX_SOURCES },
    uSrcN: f1(0),
    uDark: f1(0),
    uEdgeW: f1(1),
    uTime: f1(0),
    uLift: f1(0),
  });
  const noise = skyNoiseTile();
  const shader = Shader.from({
    gl: { vertex: fullscreenVert, fragment: darknessFrag },
    resources: { darkUniforms: uniforms, uSeen: seen, uNoise: noise.source },
  });
  const mesh = new Mesh({ geometry, shader, label: 'darkness' });
  mesh.visible = false;
  const src = new Float64Array(3 * MAX_SOURCES);
  let srcN = 0;
  let winX = Number.NaN;
  let winY = Number.NaN;
  let version = -1;
  let time = 0;
  let level = 0;
  /** Each chunk's average at a level, by chunk and level, with the stamp it was made at. */
  const coarse = new Map<number, { stamp: number; cells: Uint8Array }>();
  const chunkCells = new Uint8Array(EXPLORED_CHUNK * EXPLORED_CHUNK);

  /** The window's value at cell (`cx`, `cy`), as copied; 0 outside it. */
  const seenAt = (cx: number, cy: number): number => {
    const i = cx - winX;
    const j = cy - winY;
    if (i < 0 || j < 0 || i >= WIN || j >= WIN) return 0;
    return image.data[(j * WIN + i) * 4] ?? 0;
  };

  /** Whether the world square from (`x0`, `y0`) to (`x1`, `y1`) is inside one bright circle by `SIGHT_RAMP`. */
  const inSource = (x0: number, y0: number, x1: number, y1: number): boolean => {
    for (let k = 0; k < srcN; k++) {
      const sx = src[k * 3] ?? 0;
      const sy = src[k * 3 + 1] ?? 0;
      const r = (src[k * 3 + 2] ?? 0) - SIGHT_RAMP;
      if (r <= 0) continue;
      const dx = Math.max(Math.abs(x0 - sx), Math.abs(x1 - sx));
      const dy = Math.max(Math.abs(y0 - sy), Math.abs(y1 - sy));
      if (dx * dx + dy * dy <= r * r) return true;
    }
    return false;
  };

  /**
   * Whether every point on screen is fully lit: each cell under it either has all nine cells
   * round it well inside where you have been (255, so the smoothed map is 255 there too) or lies
   * inside a bright circle by `SIGHT_RAMP` or more. Either way darkness.frag draws it clear.
   */
  const allLit = (
    camX: number,
    camY: number,
    zoom: number,
    w: number,
    h: number,
    cell: number,
  ): boolean => {
    const halfW = w / 2 / zoom;
    const halfH = h / 2 / zoom;
    if (srcN > 0 && inSource(camX - halfW, camY - halfH, camX + halfW, camY + halfH)) return true;
    const c0x = Math.floor((camX - halfW) / cell);
    const c1x = Math.floor((camX + halfW) / cell);
    const c0y = Math.floor((camY - halfH) / cell);
    const c1y = Math.floor((camY + halfH) / cell);
    if ((c1x - c0x + 1) * (c1y - c0y + 1) > SKIP_CHECK_MAX) return false;
    for (let cy = c0y; cy <= c1y; cy++) {
      for (let cx = c0x; cx <= c1x; cx++) {
        let seen = true;
        for (let j = -1; j <= 1 && seen; j++)
          for (let i = -1; i <= 1 && seen; i++) seen = seenAt(cx + i, cy + j) === 255;
        if (seen) continue;
        if (!inSource(cx * cell, cy * cell, (cx + 1) * cell, (cy + 1) * cell)) return false;
      }
    }
    return true;
  };

  /** Chunk `kx`, `ky` averaged to `lv`, from the cache unless it changed since (stamp `stamp`). */
  const coarseChunk = (kx: number, ky: number, lv: number, stamp: number): Uint8Array => {
    const key = ((kx + 32768) * 65536 + (ky + 32768)) * 8 + lv;
    const hit = coarse.get(key);
    coarse.delete(key);
    if (hit && hit.stamp === stamp) {
      coarse.set(key, hit);
      return hit.cells;
    }
    queries.readExplored(
      kx * EXPLORED_CHUNK,
      ky * EXPLORED_CHUNK,
      EXPLORED_CHUNK,
      EXPLORED_CHUNK,
      chunkCells,
      1,
    );
    const cells = averageDown(chunkCells, EXPLORED_CHUNK, lv);
    coarse.set(key, { stamp, cells });
    while (coarse.size > CACHE_MAX) {
      const oldest = coarse.keys().next().value;
      if (oldest === undefined) break;
      coarse.delete(oldest);
    }
    return cells;
  };

  /** Copies the window from texel `ox`, `oy` at level `lv` (0: one texel a cell). */
  const copy = (ox: number, oy: number, lv: number): void => {
    if (lv === 0) queries.readExplored(ox, oy, WIN, WIN, image.data, 4);
    else {
      const per = EXPLORED_CHUNK >> lv;
      const data = image.data;
      for (let ky = Math.floor(oy / per); ky * per < oy + WIN; ky++) {
        for (let kx = Math.floor(ox / per); kx * per < ox + WIN; kx++) {
          const stamp = queries.getExploredStamp(kx, ky);
          const cells = stamp > 0 ? coarseChunk(kx, ky, lv, stamp) : undefined;
          const i0 = Math.max(0, kx * per - ox);
          const i1 = Math.min(WIN, (kx + 1) * per - ox);
          const j0 = Math.max(0, ky * per - oy);
          const j1 = Math.min(WIN, (ky + 1) * per - oy);
          for (let j = j0; j < j1; j++) {
            const row = (oy + j - ky * per) * per - kx * per;
            for (let i = i0; i < i1; i++) {
              data[(j * WIN + i) * 4] = cells ? (cells[row + ox + i] ?? 0) : 0;
            }
          }
        }
      }
    }
    ctx.putImageData(image, 0, 0);
    seen.update();
  };

  return {
    mesh,
    clearSources() {
      srcN = 0;
    },
    source(x, y, r) {
      if (srcN >= MAX_SOURCES || !(r > 0)) return;
      src[srcN * 3] = x;
      src[srcN * 3 + 1] = y;
      src[srcN * 3 + 2] = r;
      srcN++;
    },
    get level() {
      return level;
    },
    frame(camX, camY, zoom, w, h, seconds, reduced, lift = 0) {
      const { sight } = tuning;
      mesh.visible = webgl && sight.dark < 1;
      if (!mesh.visible) return;
      if (!reduced) time += seconds;
      if (positions[2] !== w || positions[5] !== h) {
        positions.set([0, 0, w, 0, w, h, 0, h]);
        geometry.getBuffer('aPosition').update();
      }
      const fine = queries.getExploredCell();
      const lv = darknessLevel(w, h, zoom, fine);
      const cell = fine * 2 ** lv;
      const ox = Math.floor(camX / cell) - WIN / 2;
      const oy = Math.floor(camY / cell) - WIN / 2;
      const now = queries.getExploredVersion();
      if (now !== version || ox !== winX || oy !== winY || lv !== level) {
        copy(ox, oy, lv);
        version = now;
        winX = ox;
        winY = oy;
        level = lv;
      }
      if (lv === 0 && !(lift > 0) && allLit(camX, camY, zoom, w, h, cell)) {
        mesh.visible = false;
        return;
      }
      const u = uniforms.uniforms as Record<string, unknown> & {
        uSize: Float32Array;
        uWin: Float32Array;
        uNoiseAt: Float32Array;
        uSrc: Float32Array;
      };
      u.uSize[0] = w;
      u.uSize[1] = h;
      u.uZoom = zoom;
      u.uWin[0] = camX - ox * cell;
      u.uWin[1] = camY - oy * cell;
      u.uWinPx = WIN * cell;
      u.uNoiseAt[0] = camX - Math.floor(camX / NOISE_TILE) * NOISE_TILE;
      u.uNoiseAt[1] = camY - Math.floor(camY / NOISE_TILE) * NOISE_TILE;
      for (let k = 0; k < srcN; k++) {
        u.uSrc[k * 4] = (src[k * 3] ?? 0) - camX;
        u.uSrc[k * 4 + 1] = (src[k * 3 + 1] ?? 0) - camY;
        u.uSrc[k * 4 + 2] = src[k * 3 + 2] ?? 0;
      }
      u.uSrcN = srcN;
      u.uDark = Math.max(0, sight.dark);
      u.uEdgeW = Math.max(0.05, sight.edge);
      u.uTime = time;
      u.uLift = Math.max(0, Math.min(1, lift));
      uniforms.update();
    },
    destroy() {
      mesh.destroy();
      geometry.destroy();
      shader.destroy();
      seen.destroy();
      noise.destroy(true);
    },
  };
}
