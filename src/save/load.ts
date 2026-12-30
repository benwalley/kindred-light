import type { SimState } from '../sim/state';
import {
  SCHEMA_VERSION,
  SECTIONS,
  type SaveMeta,
  type SectionDef,
  type StoredSave,
} from './schema';
import { restoreSave } from './snapshot';
import type { SaveStore } from './store';

/**
 * Loading the world at boot (PH4.5, DEC-0123): read, back up and migrate if it is older,
 * restore. Whatever goes wrong, the save is never lost: it is kept in the backup store before
 * anything is changed, and a save from a newer build is neither loaded nor written over.
 */
export type LoadResult =
  /** No world saved yet: start a new one and save it. */
  | { readonly kind: 'none' }
  /** The saved world. `problems`: optional sections that couldn't be read and start fresh. */
  | {
      readonly kind: 'loaded';
      readonly state: SimState;
      readonly meta: SaveMeta;
      readonly problems: readonly string[];
      readonly migrated: boolean;
    }
  /**
   * The save can't be used here (a newer build's, or storage can't be read): play a world that
   * is not saved, so the save is left alone.
   */
  | { readonly kind: 'readOnly'; readonly reason: string }
  /** The save couldn't be loaded; it is in the backup store. Start a new world. */
  | { readonly kind: 'broken'; readonly reason: string };

/** Whether any part of `save` is older than this build's. */
export function isOlder(save: StoredSave, sections: readonly SectionDef[] = SECTIONS): boolean {
  if (save.meta.schemaVersion < SCHEMA_VERSION) return true;
  return sections.some((s) => {
    const v = save.meta.sections[s.name];
    return v !== undefined && v < s.version;
  });
}

/** Why `save` is too new for this build, or undefined if it isn't. */
export function tooNew(
  save: StoredSave,
  sections: readonly SectionDef[] = SECTIONS,
): string | undefined {
  if (save.meta.schemaVersion > SCHEMA_VERSION) {
    return `schema ${save.meta.schemaVersion} is newer than ${SCHEMA_VERSION}`;
  }
  for (const s of sections) {
    const v = save.meta.sections[s.name];
    if (v !== undefined && v > s.version) return `${s.name} ${v} is newer than ${s.version}`;
  }
  return undefined;
}

/**
 * Brings each section of `save` up to this build's version, one migration at a time (SAV-02,
 * SAV-11), changing `save` in place. Throws if a migration is missing or fails.
 */
export function migrate(save: StoredSave, sections: readonly SectionDef[] = SECTIONS): StoredSave {
  const versions: Record<string, number> = { ...save.meta.sections };
  for (const s of sections) {
    let v = versions[s.name];
    if (v === undefined) continue;
    while (v < s.version) {
      const step = s.migrations[v];
      if (!step) throw new Error(`no migration for ${s.name} from version ${v}`);
      step(save);
      v++;
    }
    versions[s.name] = v;
  }
  save.meta = { ...save.meta, schemaVersion: SCHEMA_VERSION, sections: versions };
  return save;
}

export async function loadWorld(
  store: SaveStore,
  isEnabled: (name: string) => boolean,
): Promise<LoadResult> {
  let save: StoredSave | null;
  try {
    save = await store.load();
  } catch (error) {
    return { kind: 'readOnly', reason: `storage can't be read: ${message(error)}` };
  }
  if (!save) return { kind: 'none' };
  const newer = tooNew(save);
  if (newer) return { kind: 'readOnly', reason: newer };
  const original = structuredClone(save);
  let backedUp = false;
  const keep = async (): Promise<void> => {
    if (backedUp) return;
    backedUp = true;
    await store.backup(original);
  };
  try {
    const migrated = isOlder(save);
    if (migrated) {
      await keep();
      migrate(save);
    }
    const { state, problems } = restoreSave(save, isEnabled);
    if (problems.length > 0) await keep();
    return { kind: 'loaded', state, meta: save.meta, problems, migrated };
  } catch (error) {
    try {
      await keep();
    } catch (backupError) {
      // Without a backup the save must not be written over: leave it as it is.
      return {
        kind: 'readOnly',
        reason: `${message(error)}; backup failed: ${message(backupError)}`,
      };
    }
    return { kind: 'broken', reason: message(error) };
  }
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
