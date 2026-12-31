---
title: Save system
status: approved
owner: Lead developer
last_updated: 2026-12-31
decisions: [DEC-0004, DEC-0014, DEC-0016, DEC-0028, DEC-0098, DEC-0104, DEC-0114, DEC-0115, DEC-0118, DEC-0123, DEC-0124, DEC-0129, DEC-0131, DEC-0132, DEC-0150, DEC-0151, DEC-0153, DEC-0154]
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

**As built (PH4.5, DEC-0123)**, in `src/save/schema.ts`; a test checks every saved state field (`STATE_FIELDS`) is in exactly one section:

| Section | Owner | Holds | Written |
|---|---|---|---|
| `world` | the pipeline | `tick`, `seed` | whole, every write |
| `flock` | Light, Groups and the flocking systems | `sparkCount`, `led` (the group you fly, DEC-0131), every saved spark array (the spare room too), the flock's shape, trail, path and plume, `orbitFree`, `braking`, `group`, `groups`, `loose`, `light` (`pool` until DEC-0132) | whole, every write (its size is the spark count, never play time) |
| `motes` | Motes (optional) | the motes gathered, as their IDs in the order gathered (`IdSet` keeps that order) | pages of `MOTE_PAGE` (4,096) IDs: only the page(s) that grew |
| `beacons` | Beacons (optional) | `beaconFill` (beacon ID and light, unlit beacons you have fed) and `beaconsLit` | whole (a few numbers) |
| `explored` | Sight (optional) | where you have been: 128 px cells, a byte each, in 64 × 64 chunks (4 KiB a chunk) | only the chunks changed since the last write (`ExploredMap.takeChanged`); rewritten whole after a debug clear |
| `home` | Home (optional) | home's phase, settling, next bud, ring, landings and buds; from version 2 (PH5.4, DEC-0153), `holds`: every other planet you hold or are settling, the same with its ID, place and size; from version 3 (PH5.5, DEC-0154), each planet's `guards` | whole (grows only with the planets you settle) |
| `crystals` | Crystals (optional, PH4.7, DEC-0129) | the glowing rocks mined (IDs), the jobs under way (groups waiting, each rock's progress, the miners), your stores and the crystals set; the boosts are worked out on load | whole (grows only with the rocks you mine) |
| `gloom` | Gloom (optional, PH5.2, DEC-0150) | the Gloom planets whose shades have changed, each as `[planet ID, shades then, tick then]`; the rest are full, from the seed. From version 2 (PH5.3, DEC-0151): the shades out (where, how fast, their light, the spark each is locked onto and heading for), the swarms (from where, after which group, how calm) and how long each group has stayed in one place, in fixed room. From version 3 (PH5.4, DEC-0153): each planet as `[ID, shades, tick, freed, choice, lit, litAt]` (-1 where unset), the defenders' side (`dx`, `dy`) and `ranAt`, the tick Gloom last ran. From version 4 (PH5.5, DEC-0154): each planet with `taken` after `litAt` (0 or 1), and the swarms' raid fields (`to`, `toX`, `toY`, `toR`, `warnedAt`, `near`, `took`) | whole (grows only with the planets fought over; the rest is fixed room) |

**Schema 2** (PH4.7): adds the `crystals` section. A schema 1 save has no `crystals` section and loads as a world with no crystals yet; golden saves `tests/saves/v1.json` and `v2.json` both load.

**Schema 3** (DEC-0131): the `flock` section goes to version 2. No spark is you, so `leader` (your spark) and `order` (your group's order) go and `led` (the group you fly) comes in. The migration (`flockTo2` in `save/schema.ts`) keeps everything: slot 0's kind becomes `lead`, `hold` or `goto` from the old order, its leader the old `leader`, its point the old order's, the old `order`'s other fields dropped; a first group still named Your flock takes the first star name no other group has; `plume.of` is 0 and `led` is 0. Golden save `tests/saves/v3.json`; v1 and v2 migrate to it.

**Schema 4** (DEC-0132): the `flock` section goes to version 3. Light lives in the sparks, so `pool` goes. The migration (`flockTo3`) spreads the pool over the sparks in play, the emptiest first, up to 100 (the starting limit), as a gathered mote's light is spread; what no spark can hold is lost. Golden save `tests/saves/v4.json`; v1 to v3 migrate to it.

**Schema 5** (PH5.2, DEC-0150): adds the `gloom` section. An older save has none and loads with every Gloom planet full, as the seed made it; golden save `tests/saves/v5.json`, v1 to v4 load.

**Schema 6** (PH5.3, DEC-0151): the `gloom` section goes to version 2, adding the shades and swarms out and how long groups have stayed. The migration (`gloomTo2`) adds them empty: an older save loads with no swarm out. The fight's duels are rebuilt every step and not saved. Golden save `tests/saves/v6.json` (with a swarm out); v1 to v5 load.

**Schema 7** (PH5.4, DEC-0153): the `home` section goes to version 2, adding `holds` (`homeTo2` adds none), and the `gloom` section to version 3, adding freed planets, the choice about their Held and how bright they are, the defenders' side and `ranAt` (`gloomTo3`: nothing freed, no defenders, `ranAt` -1 until the next step). Golden save `tests/saves/v7.json` (with a freed planet whose Held were left, a defending swarm and a second planet held); v1 to v6 load.

**Schema 8** (PH5.5, DEC-0154): the `home` section goes to version 3, adding each planet's `guards` (`homeTo3` adds none), and the `gloom` section to version 4, adding each planet's `taken` and the raid fields of the swarms (`gloomTo4`: nothing taken, no raid out). Golden save `tests/saves/v8.json` (with a planet the Gloom took, a raid warned and near the second planet held, and one guard out); v1 to v7 load.

Planned with the systems that bring them: `social`, `outposts`, `veterans`, `journal`.

| ID | Rule |
|---|---|
| SAV-10 | A system reads and writes only its own section, through its own serializer. |
| SAV-11 | Each section has a `version` and a chain of pure migrations, tested against golden saves. Changing one system migrates only its section. |
| SAV-12 | If a system is disabled (MOD-07), its section is kept untouched and restored when the system is turned back on. |
| SAV-13 | A section that can't be read is quarantined into the backup store and the system starts from its default state, with a calm note in the Journal. The rest of the world still loads. |

**Loading** (`load.ts`) makes a fresh state and fills every field in place, checked: a typed array must be the same kind and length, an object must have every key the state has. A save from a **newer** build (or storage that can't be read) is neither loaded nor written over: the game plays a world that isn't saved (`data-save="readOnly"`). An older save is copied to the backup store, then migrated section by section. An optional section that can't be read starts fresh and the save is backed up (SAV-13; the note goes to the console until the Journal exists). A save whose `world` or `flock` can't be read, or that can't be migrated, is backed up and a new world begins (`recovered`). A loaded world always opens in Lead.

**Writing** (`saver.ts`, `app/world.ts`): every 5 s while playing (`SAVE_EVERY`) and at once on `visibilitychange` to hidden and on `pagehide`, between steps, so a save is always a whole step's state; one write at a time, and a failed write makes the next one whole. `?debug&sparks=N` worlds are never loaded or saved (`off`). The tuning panel's **New world** forgets the world (backups are kept); `klDebug.save()` reports what the saver has done.

## Stores (IndexedDB object stores)

**As built (PH4.5, DEC-0123):** one database per build path, `kindred-light` for main or `kindred-light@<base>` for a preview (SAV-09), version 1. Every write is one transaction over the first four stores.

| Store | Key | Contents |
|---|---|---|
| `meta` | `"world"` | `schemaVersion`, `generatorVersion`, `created` and `lastPlayed` (ms, for display only, never for game logic), `playTime` (s of sim time), each section's version |
| `sections` | section name | `world`, `flock`, `beacons`, `home` whole; the headers of `motes` (the count) and `explored` (cell and chunk sizes) |
| `explored` | chunk key | one chunk of where you have been (`Uint8Array`, 4,096 cells) |
| `motes` | page number | up to 4,096 gathered mote IDs (`Uint32Array`), oldest first |
| `backup` | time (ms) | a whole save, kept before a migration or when part of it couldn't be read; the last five are kept |
| `prefs` | key | Device preferences (SAV-06). **Not in IndexedDB** (DEC-0104): one JSON object in localStorage per build path (`kindred-light:prefs`, `@<base>` for a preview, as DEC-0028 keeps tuning edits), read synchronously at boot so the first frame already follows it (`platform/device-prefs.ts`). Since PH3.3 it holds `quality`: `{v: 1, tier, at}`, the tier the quality governor last decided. Storage that is missing, blocked or full is ignored: the game starts from its defaults |

Planned with their systems: `chunks` (world chunk deltas: freed rocks, settlements' light and trust, GEN-04), `social`, `memory`, `journal`.

## Platform risk: browser storage eviction

Browsers may clear site storage under pressure, and Safari on iOS may clear script-written storage for sites that are not used for a while unless the site is installed to the home screen. This is a direct threat to P4. Mitigations, in order:

1. Encourage installing to the home screen (PWA) at a natural moment, without nagging.
2. Request persistent storage (SAV-07).
3. Offer save export/import as a file ([EP-033](../roadmap/backlog.md)).
4. Consider an optional cloud save only with a decision on accounts ([EP-034](../roadmap/backlog.md), [OQ-09](../open-questions.md)).

Verify current browser behavior at PH4 and PH9 and record findings in [DECISIONS.md](../DECISIONS.md). **PH4.5 (DEC-0123), from WebKit's notes and bug tracker:** since iOS 17 a home-screen web app has the same quotas as the site in Safari, and Safari grants `navigator.storage.persist()` by its own heuristics (such as being on the home screen); the 7-day removal of script-written storage is reported not to apply to home-screen apps, though a WebKit bug about it is still open. The game asks to keep storage once home is settled (SAV-07, `platform/storage.ts`). Checked by the owner on the test iPhone (DEC-0124); Android not yet, no phone to hand.

## Writing a migration (checklist)

1. Bump the section's `version` in `save/schema.ts` (or `SCHEMA_VERSION` if the overall layout changes).
2. Add its migration from the old version to the section's `migrations` (a pure function that changes the save in place), one per version step.
3. Bump `SCHEMA_VERSION` too, so the new versions get a golden save, and capture it: `UPDATE_GOLDEN=1 npx vitest run tests/unit/ph4-5-save.test.ts` writes `tests/saves/v<schema>.json` if it is missing. Never rewrite an old golden save: it stands for saves already on phones.
4. The golden-save test loads every golden save, migrates it to the latest version and plays it on with the debug checks.
5. Note the change under "Save format" in [CHANGELOG.md](../CHANGELOG.md).
