/**
 * The save (PH4.5, DEC-0123, save-system.md): the world kept on this device in IndexedDB, in
 * sections with their own versions and migrations, written every few seconds and when the page
 * is hidden.
 */
export { createIdbStore, databaseName } from './idb-store';
export { loadWorld, migrate, type LoadResult } from './load';
export { saveFromJson, saveToJson } from './json';
export { createSaver, SAVE_EVERY, type Saver, type SaveReport } from './saver';
export {
  GENERATOR_VERSION,
  SCHEMA_VERSION,
  SECTIONS,
  type SaveMeta,
  type SaveWrite,
  type StoredSave,
} from './schema';
export { createTracker, restoreSave, takeSave, wholeSave, type SaveTracker } from './snapshot';
export { createMemoryStore, type SaveStore } from './store';
