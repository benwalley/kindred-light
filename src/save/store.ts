import type { SaveWrite, StoredSave } from './schema';

/**
 * Where the world is kept (PH4.5, DEC-0123): IndexedDB in the game (`idb-store.ts`), memory in
 * tests. Every write is one transaction, so a save is never half written (SAV-04).
 */
export interface SaveStore {
  /** The whole save, or null if there is none yet. */
  load(): Promise<StoredSave | null>;
  /** Applies one write: meta and small sections replaced, chunks and pages put. */
  write(write: SaveWrite): Promise<void>;
  /** Keeps a copy of a save before it is migrated or when part of it can't be read (SAV-03). */
  backup(save: StoredSave): Promise<void>;
  /** The backups kept, newest first. */
  backups(): Promise<StoredSave[]>;
  /** Forgets the world (a new world); backups are kept. */
  clear(): Promise<void>;
}

/** Backups kept; older ones are dropped. */
export const BACKUPS_KEPT = 5;

/** A store in memory: for tests, and when the browser has no storage. */
export function createMemoryStore(initial?: StoredSave): SaveStore & { writes: number } {
  let save: StoredSave | null = initial ? copy(initial) : null;
  let kept: StoredSave[] = [];
  return {
    writes: 0,
    load: () => Promise.resolve(save ? copy(save) : null),
    write(w) {
      this.writes++;
      const next: StoredSave = save
        ? copy(save)
        : { meta: w.meta, sections: {}, explored: new Map(), motes: new Map() };
      next.meta = structuredClone(w.meta);
      for (const [k, v] of Object.entries(w.sections)) next.sections[k] = structuredClone(v);
      if (w.clearExplored) next.explored.clear();
      for (const [k, v] of w.explored) next.explored.set(k, v.slice());
      for (const [k, v] of w.motes) next.motes.set(k, v.slice());
      save = next;
      return Promise.resolve();
    },
    backup(s) {
      kept = [copy(s), ...kept].slice(0, BACKUPS_KEPT);
      return Promise.resolve();
    },
    backups: () => Promise.resolve(kept.map(copy)),
    clear() {
      save = null;
      return Promise.resolve();
    },
  };
}

function copy(save: StoredSave): StoredSave {
  return structuredClone(save);
}
