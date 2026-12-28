/**
 * Device-only preferences (SAV-06, TEC-06, PH3.3): things this phone has learned or chosen, such
 * as the quality tier it holds, kept apart from the world save and from the debug tuning edits.
 * One JSON object in localStorage, read synchronously at boot, so the first frame is already
 * drawn as the device prefers (DEC-0104).
 *
 * Every preview build shares one origin on GitHub Pages, so the object is kept per build path,
 * as the tuning edits are (DEC-0028): a branch preview that draws more never lowers main's tier.
 * Storage that is missing, blocked (private browsing) or full is ignored: the game then starts
 * from its defaults each time, which costs a few seconds of learning, never a crash.
 */
export interface DevicePrefs {
  /** The value stored under `key`, or undefined. Callers validate what they read. */
  read(key: string): unknown;
  /** Stores `value` (JSON) under `key`; undefined removes it. */
  write(key: string, value: unknown): void;
}

/** The localStorage key for a build served at `basePath`. */
export function prefsStorageKey(basePath: string): string {
  const key = 'kindred-light:prefs';
  return basePath === '/' ? key : `${key}@${basePath}`;
}

/** Device preferences in localStorage for the build at `basePath`. */
export function localDevicePrefs(
  basePath: string,
  storage: Storage | undefined = safeStorage(),
): DevicePrefs {
  const storageKey = prefsStorageKey(basePath);
  const load = (): Record<string, unknown> => {
    try {
      const raw = storage?.getItem(storageKey);
      if (!raw) return {};
      const parsed: unknown = JSON.parse(raw);
      return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  };
  return {
    read(key) {
      const all = load();
      return Object.hasOwn(all, key) ? all[key] : undefined;
    },
    write(key, value) {
      if (!storage) return;
      const all = load();
      if (value === undefined) Reflect.deleteProperty(all, key);
      else all[key] = value;
      try {
        if (Object.keys(all).length === 0) storage.removeItem(storageKey);
        else storage.setItem(storageKey, JSON.stringify(all));
      } catch {
        // Full or blocked: the preference holds for this session only.
      }
    },
  };
}

/** Preferences kept in memory only (tests, or when nothing should persist). */
export function memoryDevicePrefs(initial: Record<string, unknown> = {}): DevicePrefs {
  const all: Record<string, unknown> = { ...initial };
  return {
    read: (key) => (Object.hasOwn(all, key) ? all[key] : undefined),
    write(key, value) {
      if (value === undefined) Reflect.deleteProperty(all, key);
      else all[key] = value;
    },
  };
}

function safeStorage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}
