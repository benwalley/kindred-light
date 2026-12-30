import { EventType } from '../events';
import { outOfPlay, type SimState } from '../state';
import type { SimSystem } from '../system';
import { motesContract } from './contract';
import { MoteField, PER_TILE } from './field';

/**
 * Motes (PH2.5, LGT-13, DEC-0097, DEC-0098). Each step it finds the mote tiles any spark could
 * reach: every tile within `motes.reach` + `motes.wander` of a spark, each once. For each mote
 * there not yet gathered it works out where the mote is now and looks in the spatial hash for a
 * spark within `motes.reach`; the first it finds gathers it: the mote joins `motesTaken` and a
 * `MoteTaken` event asks Light to spread `motes.worth` over the sparks (DEC-0132). Any spark in
 * play gathers, in a group or waiting on its own; a spark that went out is not in the hash.
 *
 * How it scales (DEC-0079): one pass over the sparks to find their tiles, then only the motes in
 * those few tiles, each checked against the hash cells round it. Nothing grows with the area
 * explored, the distance between groups or play time; `motesTaken` grows by one per mote
 * gathered, and a lookup in it costs the same however big it is.
 */
export function createMotes(): SimSystem {
  const field = new MoteField();
  // The tiles to look at this step: an open-addressed table stamped per step, so it is never
  // cleared, and a list of what it holds.
  let mask = -1;
  let keyX = new Int32Array(0);
  let keyY = new Int32Array(0);
  let mark = new Int32Array(0);
  let listX = new Int32Array(0);
  let listY = new Int32Array(0);
  let stamp = 0;
  let listed = 0;

  const visit = (tx: number, ty: number): void => {
    let h = (Math.imul(tx, 0x9e3779b1) ^ Math.imul(ty, 0x85ebca77)) & mask;
    while (mark[h] === stamp) {
      if (keyX[h] === tx && keyY[h] === ty) return;
      h = (h + 1) & mask;
    }
    mark[h] = stamp;
    keyX[h] = tx;
    keyY[h] = ty;
    listX[listed] = tx;
    listY[listed] = ty;
    listed++;
  };

  return {
    contract: motesContract,
    step(state: SimState, ctx) {
      const { motes } = ctx.tuning;
      const size = motes.tileSize;
      const n = state.sparkCount;
      if (!(size > 0) || n === 0) return;
      // Each spark touches at most 4 tiles: room for every one at half load.
      if (listX.length < n * 4) {
        let tableSize = 64;
        while (tableSize < n * 8) tableSize *= 2;
        mask = tableSize - 1;
        keyX = new Int32Array(tableSize);
        keyY = new Int32Array(tableSize);
        mark = new Int32Array(tableSize);
        listX = new Int32Array(n * 4);
        listY = new Int32Array(n * 4);
        stamp = 0;
      }
      stamp++;
      listed = 0;
      const reach = Math.max(0, motes.reach);
      const margin = reach + Math.max(0, motes.wander);
      const { posX, posY, grid, group } = state;
      for (let i = 0; i < n; i++) {
        if (outOfPlay(group[i] ?? 0)) continue;
        const x = posX[i] ?? 0;
        const y = posY[i] ?? 0;
        const tx0 = Math.floor((x - margin) / size);
        const tx1 = Math.floor((x + margin) / size);
        const ty0 = Math.floor((y - margin) / size);
        const ty1 = Math.floor((y + margin) / size);
        for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) visit(tx, ty);
      }

      const seconds = state.tick * ctx.dt;
      const taken = state.motesTaken;
      const cs = grid.cellSize;
      const reach2 = reach * reach;
      const worth = Math.max(0, motes.worth);
      for (let t = 0; t < listed; t++) {
        const slot = field.tile(state.seed, motes, ctx.tuning.field, listX[t] ?? 0, listY[t] ?? 0);
        const count = field.count[slot] ?? 0;
        for (let k = 0; k < count; k++) {
          const c = slot * PER_TILE + k;
          const id = field.id[c] ?? 0;
          if (taken.has(id)) continue;
          const mx = field.xAt(c, seconds);
          const my = field.yAt(c, seconds);
          const spark = sparkWithin(state, mx, my, reach2, reach, cs);
          if (spark < 0) continue;
          taken.add(id);
          ctx.emit(EventType.MoteTaken, spark, id, worth);
        }
      }
    },
  };
}

/** The first spark in the spatial hash within `reach` of (`x`, `y`), or -1. */
function sparkWithin(
  state: SimState,
  x: number,
  y: number,
  reach2: number,
  reach: number,
  cellSize: number,
): number {
  const { grid, posX, posY } = state;
  const cx0 = Math.floor((x - reach) / cellSize);
  const cx1 = Math.floor((x + reach) / cellSize);
  const cy0 = Math.floor((y - reach) / cellSize);
  const cy1 = Math.floor((y + reach) / cellSize);
  for (let cy = cy0; cy <= cy1; cy++) {
    for (let cx = cx0; cx <= cx1; cx++) {
      const s = grid.slot(cx, cy);
      for (let k = grid.start[s] ?? 0, end = grid.start[s + 1] ?? 0; k < end; k++) {
        const j = grid.order[k] ?? 0;
        if (grid.cellX[j] !== cx || grid.cellY[j] !== cy) continue;
        const dx = (posX[j] ?? 0) - x;
        const dy = (posY[j] ?? 0) - y;
        if (dx * dx + dy * dy < reach2) return j;
      }
    }
  }
  return -1;
}

export const motesSystem: SimSystem = createMotes();
