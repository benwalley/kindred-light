/**
 * Where you have been (PH4.3, WLD-15 to WLD-17, DEC-0114): a coarse grid of cells, kept in
 * square chunks made only where your sight has reached. Each cell holds how far inside your sight
 * it has ever been, 0 to 255: 128 is the sight's edge, falling off over `ramp` px either side, so
 * the renderer can draw a smooth edge from a coarse grid (mockup UI-017 rev 3). Values only grow.
 *
 * How it scales (DEC-0079, WLD-17): it grows with the area flown and nothing else, a byte a cell
 * in chunks of `CHUNK` × `CHUNK` cells; a mark touches only the cells round one place; reading a
 * window costs its size, never the world's. `version` changes whenever a cell does, so a reader
 * rebuilds only after a change.
 */
export const CHUNK = 64;

/** The edge of sight in a cell's value. */
export const EDGE = 128;

export class ExploredMap {
  private readonly chunks = new Map<number, Uint8Array>();
  /** Changes whenever any cell grows (not saved; for readers). */
  version = 0;
  /** Cells at or past the edge of sight, for debug tools and tests. */
  cellsSeen = 0;

  constructor(
    /** World px per cell. */
    readonly cell = 128,
  ) {}

  /** Chunks made so far: what the map costs, `CHUNK²` bytes each. */
  get chunkCount(): number {
    return this.chunks.size;
  }

  private key(kx: number, ky: number): number {
    return (kx + 32768) * 65536 + (ky + 32768);
  }

  private chunkOf(cx: number, cy: number, make: boolean): Uint8Array | undefined {
    const kx = Math.floor(cx / CHUNK);
    const ky = Math.floor(cy / CHUNK);
    const key = this.key(kx, ky);
    let c = this.chunks.get(key);
    if (!c && make) {
      c = new Uint8Array(CHUNK * CHUNK);
      this.chunks.set(key, c);
    }
    return c;
  }

  /** The value of cell `cx`, `cy`, 0 where you have never been. */
  at(cx: number, cy: number): number {
    const c = this.chunkOf(cx, cy, false);
    if (!c) return 0;
    const kx = Math.floor(cx / CHUNK);
    const ky = Math.floor(cy / CHUNK);
    return c[(cy - ky * CHUNK) * CHUNK + (cx - kx * CHUNK)] ?? 0;
  }

  /**
   * Your sight reached `r` px round world `x`, `y`: every cell within `r` + `ramp` grows to how
   * far inside it is. Returns how many cells it looked at.
   */
  mark(x: number, y: number, r: number, ramp: number): number {
    const cell = this.cell;
    const fall = Math.max(1, ramp);
    const reach = Math.max(0, r) + fall;
    const c0x = Math.floor((x - reach) / cell);
    const c1x = Math.floor((x + reach) / cell);
    const c0y = Math.floor((y - reach) / cell);
    const c1y = Math.floor((y + reach) / cell);
    let looked = 0;
    for (let cy = c0y; cy <= c1y; cy++) {
      for (let cx = c0x; cx <= c1x; cx++) {
        looked++;
        const dx = (cx + 0.5) * cell - x;
        const dy = (cy + 0.5) * cell - y;
        const d = Math.sqrt(dx * dx + dy * dy);
        const share = 0.5 + (r - d) / (2 * fall);
        if (!(share > 0)) continue;
        const v = Math.round(Math.min(1, share) * 255);
        if (v <= 0) continue;
        const c = this.chunkOf(cx, cy, true) as Uint8Array;
        const kx = Math.floor(cx / CHUNK);
        const ky = Math.floor(cy / CHUNK);
        const k = (cy - ky * CHUNK) * CHUNK + (cx - kx * CHUNK);
        const old = c[k] ?? 0;
        if (v > old) {
          if (old < EDGE && v >= EDGE) this.cellsSeen++;
          c[k] = v;
          this.version++;
        }
      }
    }
    return looked;
  }

  /**
   * Copies the `w` × `h` cells from cell `ox`, `oy` into `out`, row by row, `stride` bytes apart
   * (4 for RGBA image data, the value in each red byte).
   */
  read(
    ox: number,
    oy: number,
    w: number,
    h: number,
    out: Uint8Array | Uint8ClampedArray,
    stride = 1,
  ): void {
    for (let j = 0; j < h; j++) {
      const cy = oy + j;
      const ky = Math.floor(cy / CHUNK);
      let kxNow = Number.NaN;
      let c: Uint8Array | undefined;
      for (let i = 0; i < w; i++) {
        const cx = ox + i;
        const kx = Math.floor(cx / CHUNK);
        if (kx !== kxNow) {
          kxNow = kx;
          c = this.chunks.get(this.key(kx, ky));
        }
        out[(j * w + i) * stride] = c ? (c[(cy - ky * CHUNK) * CHUNK + (cx - kx * CHUNK)] ?? 0) : 0;
      }
    }
  }

  /** Forgets everywhere you have been (a debug press). */
  clear(): void {
    this.chunks.clear();
    this.cellsSeen = 0;
    this.version++;
  }
}
