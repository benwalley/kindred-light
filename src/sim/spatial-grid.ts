/**
 * The spatial hash (simulation.md#spatial-hash): which sparks are near which, rebuilt every
 * step by the Spatial hash system so neighbour searches cost about O(N) instead of O(N²).
 *
 * A uniform grid of square cells over an unbounded world: each cell's coordinates hash into a
 * fixed table of slots, and sparks are sorted by slot (a counting sort into flat arrays), so a
 * build allocates nothing once the arrays are big enough (SIM-05). Two cells can share a slot,
 * so a search checks each candidate's real cell.
 *
 * To visit the sparks in cell (cx, cy), which reads the grid and changes nothing:
 *
 *     const s = grid.slot(cx, cy);
 *     for (let k = grid.start[s], end = grid.start[s + 1]; k < end; k++) {
 *       const j = grid.order[k];
 *       if (grid.cellX[j] !== cx || grid.cellY[j] !== cy) continue;
 *       ...
 *     }
 */
export class SpatialGrid {
  /** Cell width, px. */
  cellSize = 1;
  /** Each spark's cell. */
  cellX: Int32Array;
  cellY: Int32Array;
  /** Spark indices sorted by slot. */
  order: Int32Array;
  /** Where each slot's sparks start in `order`; slot s runs to `start[s + 1]`. */
  start: Int32Array;
  private slotOf: Int32Array;
  private mask: number;

  constructor(capacity: number) {
    const size = tableSize(capacity);
    this.mask = size - 1;
    this.start = new Int32Array(size + 1);
    this.cellX = new Int32Array(capacity);
    this.cellY = new Int32Array(capacity);
    this.order = new Int32Array(capacity);
    this.slotOf = new Int32Array(capacity);
  }

  /**
   * Sorts the first `count` sparks into cells of `cellSize` px, leaving out any whose `group`
   * is `leaveOut` (the Spatial hash passes `GONE`, DEC-0089: a spark that went out is nobody's
   * neighbour).
   */
  build(
    posX: Float32Array,
    posY: Float32Array,
    count: number,
    cellSize: number,
    group?: Uint8Array,
    leaveOut = -1,
    leaveOutToo = -1,
  ): void {
    if (count > this.order.length) this.grow(count);
    this.cellSize = cellSize;
    const inv = 1 / cellSize;
    const { start, cellX, cellY, slotOf, order, mask } = this;
    start.fill(0);
    for (let i = 0; i < count; i++) {
      if (group !== undefined && (group[i] === leaveOut || group[i] === leaveOutToo)) {
        slotOf[i] = -1;
        continue;
      }
      const cx = Math.floor((posX[i] ?? 0) * inv);
      const cy = Math.floor((posY[i] ?? 0) * inv);
      cellX[i] = cx;
      cellY[i] = cy;
      const s = hashCell(cx, cy) & mask;
      slotOf[i] = s;
      start[s + 1] = (start[s + 1] ?? 0) + 1;
    }
    for (let s = 1; s < start.length; s++) start[s] = (start[s] ?? 0) + (start[s - 1] ?? 0);
    // Fill each slot from its end down, so `start[s]` ends up back at the slot's beginning.
    for (let s = 0; s < mask + 1; s++) start[s] = start[s + 1] ?? 0;
    for (let i = count - 1; i >= 0; i--) {
      const s = slotOf[i] ?? 0;
      if (s < 0) continue;
      const at = (start[s] ?? 0) - 1;
      start[s] = at;
      order[at] = i;
    }
  }

  /** The slot holding cell (cx, cy): its sparks are `order[start[s]]` to before `start[s + 1]`. */
  slot(cx: number, cy: number): number {
    return hashCell(cx, cy) & this.mask;
  }

  private grow(count: number): void {
    const capacity = Math.max(count, this.order.length * 2);
    const size = tableSize(capacity);
    this.mask = size - 1;
    this.start = new Int32Array(size + 1);
    this.cellX = new Int32Array(capacity);
    this.cellY = new Int32Array(capacity);
    this.order = new Int32Array(capacity);
    this.slotOf = new Int32Array(capacity);
  }
}

/** Slots: the power of two at least twice the sparks, so few cells share one. */
function tableSize(capacity: number): number {
  let size = 16;
  while (size < capacity * 2) size *= 2;
  return size;
}

function hashCell(cx: number, cy: number): number {
  return (Math.imul(cx, 0x9e3779b1) ^ Math.imul(cy, 0x85ebca77)) >>> 0;
}
