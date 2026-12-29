---
title: Save system
status: approved
owner: Lead developer
last_updated: 2026-12-29
decisions: [DEC-0004, DEC-0014, DEC-0016, DEC-0028, DEC-0098, DEC-0104, DEC-0114, DEC-0115, DEC-0118]
---

# Save system

One persistent world per device, saved locally in IndexedDB. A broken save would break pillar **P4** (one world that never ends), so saves are treated as the most sensitive data in the project.

## Rules

| ID | Rule |
|---|---|
| SAV-01 | Never break an existing save. Every schema change bumps `schemaVersion` and ships a migration from the previous version ([STD-05](../process/development-standards.md)). |
| SAV-02 | Migrations are chained (`v1→v2→v3...`), pure, and tested against golden save files for every past version kept in `tests/saves/`. |
| SAV-03 | Before migrating, the old save is copied to a backup store. If migration throws, the game loads the backup with the previous logic disabled and shows a calm error in the Journal, never a blank world. |
| SAV-04 | Writes happen every 5 seconds (only changed parts) and on `visibilitychange` to hidden and on `pagehide`, in a single IndexedDB transaction so a save is never half written. |
| SAV-05 | The save holds the seed, generator version, chunk deltas, flock, social state, veterans, memory sky, Journal timeline and meta. It never holds generated base content (GEN-04). |
| SAV-06 | Device-only preferences (quality tier, volume, reduced motion) live in a separate store and are not part of the world save. |
| SAV-07 | The game asks the browser for persistent storage (`navigator.storage.persist()`) after the player has invested some time (for example after the first beacon), not at boot. |
| SAV-08 | No accounts and no network sync in the current plan (DEC-0004). Local export and import of the save file is planned ([EP-033](../roadmap/backlog.md)). |
| SAV-09 | The IndexedDB database name includes the build's base path (`import.meta.env.BASE_URL`): preview builds share one origin on GitHub Pages, and a branch preview must never read, migrate or overwrite main's world (DEC-0028). |

## Save sections

Each simulation system owns its part of the save (MOD-10). The save is a set of **sections**, each with its own version and migrations, plus a global `schemaVersion` that changes only when the overall layout changes.

| Section | Owner system | Example contents |
|---|---|---|
| `flock` | Flock / light | Spark arrays, collected light |
| `world` | World / chunks | Seed, generator version, chunk deltas |
| `explored` | Sight (PH4.3) | Where you have been (WLD-17, DEC-0114): a coarse grid in chunks, only where you have been, written only as it changes; the one section that grows with the area flown, kept small (WS-05). As built (DEC-0118): the sim field `explored`, 128 px cells, a byte each, in 64 × 64 chunks (4 KiB a chunk). |
| `beacons` | Beacons (PH4.3) | Each beacon's light so far and whether it is lit, by its cell (WLD-12, DEC-0115); only beacons you have fed As built (DEC-0118): the sim fields `beaconFill` (beacon ID to light, unlit beacons only) and `beaconsLit` (IDs); a beacon ID is its cell, packed. |
| `gloom` | Gloom | Clouds, shadow, captured sparks |
| `social` | Social | Trust, kin reputation, waiting joiners |
| `outposts` | Outposts | Outposts, keepers, light lines |
| `veterans` | Veterans | Veteran table, memory sky |
| `journal` | Journal timeline | Timeline entries |

| ID | Rule |
|---|---|
| SAV-10 | A system reads and writes only its own section, through its own serializer. |
| SAV-11 | Each section has a `version` and a chain of pure migrations, tested against golden saves. Changing one system migrates only its section. |
| SAV-12 | If a system is disabled (MOD-07), its section is kept untouched and restored when the system is turned back on. |
| SAV-13 | A section that can't be read is quarantined into the backup store and the system starts from its default state, with a calm note in the Journal. The rest of the world still loads. |

## Stores (IndexedDB object stores)

| Store | Key | Contents |
|---|---|---|
| `meta` | `"world"` | `schemaVersion`, `generatorVersion`, seed, created/last played (for display only, never for game logic), play time |
| `flock` | `"flock"` | Packed spark arrays (as `ArrayBuffer`s), including each spark's own pull (`gravX/Y`) and stream factor (DEC-0016); veteran table, collected light (`pool`, PH2.5, DEC-0098). Groups and `held` are rebuilt, not saved |
| `chunks` (motes) | `"cx,cy"` | The loose light motes gathered (PH2.5, DEC-0098): until chunks exist the sim keeps their IDs in one set, `motesTaken`; at PH4.5 each chunk's delta holds those gathered in it. The motes themselves are never saved: the seed places them |
| `chunks` | `"cx,cy"` | Delta for that chunk |
| `social` | `"kin"` / settlement ID | Kin reputation, per-settlement trust and history |
| `memory` | veteran ID | Lost veterans and their stories |
| `journal` | sequence | Timeline entries for colonies and sparks |
| `backup` | version | Copy of the save before the last migration |
| `prefs` | key | Device preferences (SAV-06). **Not in IndexedDB** (DEC-0104): one JSON object in localStorage per build path (`kindred-light:prefs`, `@<base>` for a preview, as DEC-0028 keeps tuning edits), read synchronously at boot so the first frame already follows it (`platform/device-prefs.ts`). Since PH3.3 it holds `quality`: `{v: 1, tier, at}`, the tier the quality governor last decided. Storage that is missing, blocked or full is ignored: the game starts from its defaults |

## Platform risk: browser storage eviction

Browsers may clear site storage under pressure, and Safari on iOS may clear script-written storage for sites that are not used for a while unless the site is installed to the home screen. This is a direct threat to P4. Mitigations, in order:

1. Encourage installing to the home screen (PWA) at a natural moment, without nagging.
2. Request persistent storage (SAV-07).
3. Offer save export/import as a file ([EP-033](../roadmap/backlog.md)).
4. Consider an optional cloud save only with a decision on accounts ([EP-034](../roadmap/backlog.md), [OQ-09](../open-questions.md)).

Verify current browser behavior at PH4 and PH9 and record findings in [DECISIONS.md](../DECISIONS.md).

## Writing a migration (checklist)

1. Bump `schemaVersion` in `save/schema.ts`.
2. Add `save/migrations/vN-to-vN+1.ts` (pure function, old shape in, new shape out).
3. Add a golden save `tests/saves/vN.json` captured from the previous build if one doesn't exist yet.
4. Add a test that loads every golden save and migrates it to the latest version.
5. Note the change under "Save format" in [CHANGELOG.md](../CHANGELOG.md).
