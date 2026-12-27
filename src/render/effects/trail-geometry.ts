/**
 * Trail ribbons (VIS-07, PH3.1): one strip of quads per trail, built on the CPU in screen px.
 * Pure, so it is unit tested; trails.ts feeds the arrays to a PixiJS mesh.
 *
 * A trail of `points` points has `points * 2` vertices: for each point, one on each side of
 * the path, `width` apart at the head and narrowing to nothing at the tail. Its shade (how
 * bright) is given per point.
 */

/** Vertices one trail of `points` points uses. */
export const trailVertices = (points: number): number => points * 2;

/** Indices one trail of `points` points uses: two triangles per segment. */
export const trailIndices = (points: number): number => Math.max(0, points - 1) * 6;

/**
 * The triangle indices for `trails` trails of `points` points each, written once: trail `t`
 * uses vertices `t * points * 2` onward.
 */
export function trailIndexBuffer(trails: number, points: number): Uint32Array {
  const per = trailIndices(points);
  const out = new Uint32Array(trails * per);
  let k = 0;
  for (let t = 0; t < trails; t++) {
    const base = t * trailVertices(points);
    for (let j = 0; j < points - 1; j++) {
      const a = base + j * 2;
      out[k++] = a;
      out[k++] = a + 1;
      out[k++] = a + 2;
      out[k++] = a + 1;
      out[k++] = a + 3;
      out[k++] = a + 2;
    }
  }
  return out;
}

/** Which side each vertex is on, -1 or 1, for `trails` trails of `points` points (aSide). */
export function trailSideBuffer(trails: number, points: number): Float32Array {
  const out = new Float32Array(trails * trailVertices(points));
  for (let v = 0; v < out.length; v++) out[v] = v % 2 === 0 ? -1 : 1;
  return out;
}

/**
 * Writes trail `slot`'s strip from the path `xs`, `ys` (screen px, head first, `count` points
 * used out of `points`) into `pos` (two floats a vertex) and `shade` (one a vertex). Points
 * past `count` collapse onto the last one, so a short trail draws nothing there. `halfWidth` is
 * half the strip's width at the head; `shades` holds each point's shade.
 */
export function writeTrail(
  pos: Float32Array,
  shade: Float32Array,
  slot: number,
  points: number,
  xs: ArrayLike<number>,
  ys: ArrayLike<number>,
  shades: ArrayLike<number>,
  count: number,
  halfWidth: number,
): void {
  const base = slot * trailVertices(points);
  const used = Math.max(1, Math.min(points, count));
  for (let j = 0; j < points; j++) {
    const k = Math.min(j, used - 1);
    const x = xs[k] ?? 0;
    const y = ys[k] ?? 0;
    // Direction along the path from the neighbours (one-sided at the ends).
    const prev = Math.max(0, k - 1);
    const next = Math.min(used - 1, k + 1);
    let dx = (xs[prev] ?? x) - (xs[next] ?? x);
    let dy = (ys[prev] ?? y) - (ys[next] ?? y);
    const len = Math.hypot(dx, dy);
    if (len > 1e-6) {
      dx /= len;
      dy /= len;
    } else {
      dx = 1;
      dy = 0;
    }
    // Narrowing to nothing at the tail, and nothing at all past the points used.
    const w = j < used ? halfWidth * (1 - j / Math.max(1, points - 1)) : 0;
    const nx = -dy * w;
    const ny = dx * w;
    const v = (base + j * 2) * 2;
    pos[v] = x + nx;
    pos[v + 1] = y + ny;
    pos[v + 2] = x - nx;
    pos[v + 3] = y - ny;
    const s = j < used ? (shades[k] ?? 0) : 0;
    shade[base + j * 2] = s;
    shade[base + j * 2 + 1] = s;
  }
}

/** Collapses trail `slot` to nothing (all its vertices at 0, shade 0). */
export function clearTrail(
  pos: Float32Array,
  shade: Float32Array,
  slot: number,
  points: number,
): void {
  const base = slot * trailVertices(points);
  pos.fill(0, base * 2, (base + trailVertices(points)) * 2);
  shade.fill(0, base, base + trailVertices(points));
}
