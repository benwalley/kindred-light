import { CanvasSource, Texture } from 'pixi.js';
import { hash3 } from './sky-place';

/**
 * The textures of the space behind the flock (PH3.2, VIS-04, UI-015 rev 7), drawn once on a 2D
 * canvas the first time the sky is shown: a tile of smooth noise, a tile of stars and the spikes of
 * the brightest stars. The tiles repeat at their edges and are mipmapped, so sky.frag can lay them
 * over the sky at any size and angle without seams or sparkle.
 */

/** A tile of smooth noise that repeats at its edges: r star clouds, g dark lanes, b deep blue areas. */
export function skyNoiseTile(): Texture {
  const n = 256;
  const data = new Uint8ClampedArray(n * n * 4);
  const lattice = (seed: number, cells: number): Float32Array => {
    const v = new Float32Array(cells * cells);
    for (let k = 0; k < v.length; k++) v[k] = hash3(k % cells, Math.floor(k / cells), seed);
    return v;
  };
  const sample = (v: Float32Array, cells: number, x: number, y: number): number => {
    const fx = (x / n) * cells;
    const fy = (y / n) * cells;
    const ix = Math.floor(fx);
    const iy = Math.floor(fy);
    const tx = fx - ix;
    const ty = fy - iy;
    const ux = tx * tx * (3 - 2 * tx);
    const uy = ty * ty * (3 - 2 * ty);
    const at = (a: number, b: number): number => v[(b % cells) * cells + (a % cells)] ?? 0;
    const top = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * ux;
    const bottom = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * ux;
    return top + (bottom - top) * uy;
  };
  for (let ch = 0; ch < 3; ch++) {
    const octaves = [4, 8, 16, 32, 64].map((cells, o) => ({
      cells,
      amp: 0.5 ** o,
      v: lattice(331 + ch * 97 + o * 13, cells),
    }));
    const total = octaves.reduce((a, o) => a + o.amp, 0);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        let s = 0;
        for (const o of octaves) s += o.amp * sample(o.v, o.cells, x, y);
        data[(y * n + x) * 4 + ch] = Math.round((s / total) * 255);
      }
    }
  }
  for (let k = 0; k < n * n; k++) data[k * 4 + 3] = 255;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  canvas.getContext('2d')?.putImageData(new ImageData(data, n, n), 0, 0);
  return repeating(canvas);
}

/**
 * A tile of stars placed at random (seeded, so it is the same each visit), wrapping at its edges:
 * many faint, very few bright (brightness falls off steeply, like star counts by magnitude), coloured
 * by temperature, mostly white and pale yellow, a few blue-white and orange, subtly, as in a
 * photograph. A bright star's core is white with its colour round it; only the brightest have a
 * faint wide glow.
 */
export function skyStarTile(): Texture {
  const n = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  const g = canvas.getContext('2d');
  if (!g) return repeating(canvas);
  let seed = 9157;
  // A tiny seeded generator: render-only, so not the sim's rng.
  const rnd = (): number => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const temps: readonly [string, number][] = [
    ['200,215,255', 0.08],
    ['235,240,255', 0.32],
    ['255,248,235', 0.3],
    ['255,228,196', 0.18],
    ['255,200,160', 0.12],
  ];
  const pick = (): string => {
    let u = rnd();
    for (const [rgb, share] of temps) {
      if (u < share) return rgb;
      u -= share;
    }
    return '235,240,255';
  };
  const dab = (x: number, y: number, r: number, inner: string, outer: string, a: number): void => {
    // Drawn again across each edge it reaches, so the tile wraps.
    for (const ox of [-n, 0, n]) {
      for (const oy of [-n, 0, n]) {
        const cx = x + ox;
        const cy = y + oy;
        if (cx < -r * 3 || cy < -r * 3 || cx > n + r * 3 || cy > n + r * 3) continue;
        const grad = g.createRadialGradient(cx, cy, 0, cx, cy, r);
        grad.addColorStop(0, `rgba(${inner},${a})`);
        grad.addColorStop(0.4, `rgba(${outer},${a * 0.5})`);
        grad.addColorStop(1, `rgba(${outer},0)`);
        g.fillStyle = grad;
        g.fillRect(cx - r, cy - r, r * 2, r * 2);
      }
    }
  };
  for (let i = 0; i < 2000; i++) {
    const x = rnd() * n;
    const y = rnd() * n;
    const b = rnd() ** 6;
    const tint = pick();
    dab(x, y, 1.1 + 2.2 * b, b > 0.45 ? '255,255,255' : tint, tint, 0.25 + 0.75 * Math.sqrt(b));
    if (b > 0.8) dab(x, y, 6 + 10 * b, tint, tint, 0.05 + 0.1 * b);
  }
  return repeating(canvas);
}

/** Four thin crisp rays and a bright point, white, for the brightest stars (as a camera sees them). */
export function spikeTexture(): Texture {
  const n = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  const g = canvas.getContext('2d');
  if (g) {
    const m = n / 2;
    for (const [dx, dy] of [
      [1, 0],
      [0, 1],
    ] as const) {
      const grad = g.createLinearGradient(m - dx * m, m - dy * m, m + dx * m, m + dy * m);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.5, 'rgba(255,255,255,0.9)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      if (dx) g.fillRect(0, m - 0.75, n, 1.5);
      else g.fillRect(m - 0.75, 0, 1.5, n);
    }
    const core = g.createRadialGradient(m, m, 0, m, m, 6);
    core.addColorStop(0, 'rgba(255,255,255,1)');
    core.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = core;
    g.fillRect(m - 6, m - 6, 12, 12);
  }
  return Texture.from(canvas);
}

function repeating(canvas: HTMLCanvasElement): Texture {
  const source = new CanvasSource({
    resource: canvas,
    autoGenerateMipmaps: true,
    addressMode: 'repeat',
    scaleMode: 'linear',
  });
  return new Texture({ source });
}
