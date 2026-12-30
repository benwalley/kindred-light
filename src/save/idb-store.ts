import type { SaveValue } from './data';
import type { SaveMeta, StoredSave } from './schema';
import { BACKUPS_KEPT, type SaveStore } from './store';

/**
 * The world in IndexedDB (PH4.5, SAV-04, SAV-09, DEC-0123). One database per build path, so a
 * branch preview never touches main's world. Stores:
 *
 * - `meta`: key `"world"`, the save's meta;
 * - `sections`: each small section by name (`world`, `flock`, `beacons`, `home`, and the headers
 *   of `motes` and `explored`);
 * - `explored`: where you have been, one chunk per key;
 * - `motes`: the motes gathered, one page per key;
 * - `backup`: whole saves kept before a migration or when part couldn't be read (SAV-03).
 *
 * Every write is one transaction over the first four, so a save is never half written.
 */
const DB_VERSION = 1;
const WORLD = ['meta', 'sections', 'explored', 'motes'] as const;

/** The database name for a build served from `base` (`import.meta.env.BASE_URL`). */
export function databaseName(base: string): string {
  return base === '/' ? 'kindred-light' : `kindred-light@${base}`;
}

function request<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error ?? new Error('IndexedDB request failed'));
  });
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
  });
}

function open(name: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available'));
      return;
    }
    const r = indexedDB.open(name, DB_VERSION);
    r.onupgradeneeded = () => {
      const db = r.result;
      for (const store of [...WORLD, 'backup']) {
        if (!db.objectStoreNames.contains(store)) db.createObjectStore(store);
      }
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error ?? new Error('IndexedDB could not open'));
    r.onblocked = () => reject(new Error('IndexedDB is blocked by another tab'));
  });
}

/** Every key and value of a store, in key order. */
async function entries<T>(store: IDBObjectStore): Promise<[IDBValidKey, T][]> {
  const [keys, values] = await Promise.all([
    request(store.getAllKeys()),
    request(store.getAll() as IDBRequest<T[]>),
  ]);
  return keys.map((k, i) => [k, values[i] as T]);
}

export function createIdbStore(name: string): SaveStore {
  let db: Promise<IDBDatabase> | undefined;
  const database = (): Promise<IDBDatabase> => {
    db ??= open(name).catch((error: unknown) => {
      db = undefined;
      throw error;
    });
    return db;
  };

  return {
    async load() {
      const d = await database();
      const tx = d.transaction([...WORLD], 'readonly');
      // Every read is asked for at once, so the transaction never waits on our code.
      const [meta, sections, explored, motes] = await Promise.all([
        request(tx.objectStore('meta').get('world') as IDBRequest<SaveMeta | undefined>),
        entries<SaveValue>(tx.objectStore('sections')),
        entries<Uint8Array>(tx.objectStore('explored')),
        entries<Uint32Array>(tx.objectStore('motes')),
      ]);
      if (!meta) return null;
      return {
        meta,
        sections: Object.fromEntries(sections.map(([k, v]) => [String(k), v])),
        explored: new Map(explored.map(([k, v]) => [Number(k), v])),
        motes: new Map(motes.map(([k, v]) => [Number(k), v])),
      };
    },

    async write(w) {
      const d = await database();
      const tx = d.transaction([...WORLD], 'readwrite');
      const finished = done(tx);
      tx.objectStore('meta').put(w.meta, 'world');
      const sections = tx.objectStore('sections');
      for (const [k, v] of Object.entries(w.sections)) sections.put(v, k);
      const explored = tx.objectStore('explored');
      if (w.clearExplored) explored.clear();
      for (const [k, v] of w.explored) explored.put(v, k);
      const motes = tx.objectStore('motes');
      for (const [k, v] of w.motes) motes.put(v, k);
      await finished;
    },

    async backup(save: StoredSave) {
      const d = await database();
      const tx = d.transaction('backup', 'readwrite');
      const finished = done(tx);
      const store = tx.objectStore('backup');
      // Keyed by time, newest last; only the last few are kept.
      const keys = (await request(store.getAllKeys())).map(Number).sort((a, b) => a - b);
      const key = Math.max(Date.now(), (keys[keys.length - 1] ?? 0) + 1);
      store.put(save, key);
      for (const old of keys.slice(0, Math.max(0, keys.length + 1 - BACKUPS_KEPT)))
        store.delete(old);
      await finished;
    },

    async backups() {
      const d = await database();
      const tx = d.transaction('backup', 'readonly');
      const all = await entries<StoredSave>(tx.objectStore('backup'));
      return all.sort((a, b) => Number(b[0]) - Number(a[0])).map(([, v]) => v);
    },

    async clear() {
      const d = await database();
      const tx = d.transaction([...WORLD], 'readwrite');
      const finished = done(tx);
      for (const s of WORLD) tx.objectStore(s).clear();
      await finished;
    },
  };
}
