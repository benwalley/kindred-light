/**
 * The motes already gathered (PH2.5, DEC-0098): a set of mote IDs, saved with the world, as the
 * world's deltas will be (GEN-04, "collected motes"). Motes themselves come from the seed and are
 * never saved; only which are gone.
 *
 * An open-addressed hash set of 32-bit IDs. Looking one up costs the same however many are in
 * it; it grows only as motes are gathered (each gathered mote adds one entry), never with play
 * time or the area explored (DEC-0079). Whether gathered motes ever come back is OQ-36: until
 * then a gathered mote is gone for good.
 */
export class IdSet {
  /** Each slot holds an ID + 1, or 0 for empty. */
  private slots: Uint32Array;
  private count = 0;

  constructor(capacity = 64) {
    let size = 16;
    while (size < capacity * 2) size *= 2;
    this.slots = new Uint32Array(size);
  }

  /** How many IDs are in the set. */
  get size(): number {
    return this.count;
  }

  has(id: number): boolean {
    const key = (id + 1) >>> 0;
    const { slots } = this;
    const mask = slots.length - 1;
    for (let h = hash(key) & mask; ; h = (h + 1) & mask) {
      const s = slots[h] ?? 0;
      if (s === 0) return false;
      if (s === key) return true;
    }
  }

  /** Adds `id`; returns false if it was already there. */
  add(id: number): boolean {
    if ((this.count + 1) * 2 > this.slots.length) this.grow();
    const key = (id + 1) >>> 0;
    const { slots } = this;
    const mask = slots.length - 1;
    for (let h = hash(key) & mask; ; h = (h + 1) & mask) {
      const s = slots[h] ?? 0;
      if (s === key) return false;
      if (s === 0) {
        slots[h] = key;
        this.count++;
        return true;
      }
    }
  }

  /** Every ID in the set, in no particular order (for the save, PH4.5). */
  ids(): number[] {
    const out: number[] = [];
    for (const s of this.slots) if (s !== 0) out.push((s - 1) >>> 0);
    return out;
  }

  private grow(): void {
    const old = this.slots;
    this.slots = new Uint32Array(old.length * 2);
    this.count = 0;
    for (const s of old) if (s !== 0) this.add((s - 1) >>> 0);
  }
}

/** The murmur3 finaliser: spreads tile-ordered IDs over the table. */
function hash(k: number): number {
  let h = k >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
