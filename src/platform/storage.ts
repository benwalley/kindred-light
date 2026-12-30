/**
 * Asking the browser to keep the world (SAV-07, PH4.5, DEC-0123). Browsers may clear a site's
 * storage under pressure, and Safari may clear it for a site not used for a while unless it is
 * on the home screen (save-system.md, "Platform risk"). Asked once the player has something to
 * lose (home settled), never at boot. The answer is the browser's: some say yes only to sites
 * installed or used often, and none of them show the player anything.
 */
export interface StorageReport {
  /** Whether the browser has promised to keep this site's storage, or null if it can't say. */
  readonly persisted: boolean | null;
  /** Bytes used and allowed, if the browser says. */
  readonly usage: number | null;
  readonly quota: number | null;
}

/** Asks for persistent storage; resolves whether it is kept. Never throws. */
export async function askToKeepStorage(): Promise<boolean> {
  try {
    const storage = typeof navigator === 'undefined' ? undefined : navigator.storage;
    if (!storage?.persist) return false;
    if (await storage.persisted()) return true;
    return await storage.persist();
  } catch {
    return false;
  }
}

/** What the browser says about this site's storage (debug tools). Never throws. */
export async function storageReport(): Promise<StorageReport> {
  try {
    const storage = typeof navigator === 'undefined' ? undefined : navigator.storage;
    if (!storage) return { persisted: null, usage: null, quota: null };
    const [persisted, estimate] = await Promise.all([
      storage.persisted ? storage.persisted() : Promise.resolve(null),
      storage.estimate ? storage.estimate() : Promise.resolve(undefined),
    ]);
    return { persisted, usage: estimate?.usage ?? null, quota: estimate?.quota ?? null };
  } catch {
    return { persisted: null, usage: null, quota: null };
  }
}
