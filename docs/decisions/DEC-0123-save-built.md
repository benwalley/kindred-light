---
id: DEC-0123
title: PH4.5 saves the world in IndexedDB, in versioned sections, writing only what changed
status: Accepted
date: 2026-12-29
deciders: [Lead developer]
supersedes: []
affects: [docs/technical/save-system.md, docs/technical/architecture.md, docs/technical/modularity.md, docs/roadmap/phases.md, src/save, src/app/world.ts, src/platform/storage.ts, src/sim/motes/taken.ts, src/sim/sight/explored.ts, tests/saves]
---

# DEC-0123: PH4.5 saves the world in IndexedDB, in versioned sections, writing only what changed

## Context

PH4.5 saves and loads the whole world and flock with IndexedDB, with schema versioning and the first golden save ([save-system.md](../technical/save-system.md)). The design there predates PH4.3 and PH4.4. This record covers the choices made in building it. They are technical; nothing the player sees changes beyond the world still being there after a reload.

## Options considered

| Question | Options | Chosen |
|---|---|---|
| How sections are cut | One per writer system; by what the fields are | **By owner and purpose**: `world` (tick, seed), `flock` (every spark array, the groups, the leader's trail and the pool), and one each for the optional systems' state: `motes`, `beacons`, `explored` (Sight), `home`. A test checks every saved field is in exactly one section |
| What a write holds | Everything every time; only what changed | **Small sections whole** (`flock` changes every step and is the size of the spark count, which DEC-0079 allows); **where you have been** by chunk, only those changed; **gathered motes** in pages of 4,096 IDs, oldest first, only the newest page(s). So a save never grows with play time or the area flown |
| How gathered motes are kept in pages | Per world chunk (the old plan); in the order gathered | **In the order gathered**: `IdSet` now remembers that order (4 bytes a mote), so the writer appends without knowing the world's chunks |
| How loading checks a save fits | Trust it; check each piece | **Check each piece**: a fresh state is made and every field filled in place, typed arrays the same kind and length, objects with every key. A section that doesn't fit throws |
| A save the build can't use | Load what it can; leave it alone | A **newer** build's save (or storage that can't be read) is **not loaded and not written over**: the game plays a world that isn't saved. An **optional section** that can't be read starts fresh (SAV-13). A save whose `world` or `flock` can't be read, or that can't be migrated, is copied to the backup store first, then a new world begins (SAV-03, as far as it can go before the Journal exists) |
| When to ask to keep storage (SAV-07) | At boot; after the first beacon; once home is settled | **Once home is settled**: the first thing the player could lose |

## Decision

1. **`src/save/`**: `schema.ts` (schema version 1, generator version 1, the sections with their versions and migrations), `snapshot.ts` (taking a write, restoring a state), `load.ts` (read, back up, migrate, restore), `saver.ts` (writes every 5 s and when the page is hidden or closing, one write at a time; a failed write makes the next one whole), `json.ts` (the JSON form of a save, for golden saves and later export), `idb-store.ts` and `store.ts` (IndexedDB, and memory for tests).
2. **IndexedDB**: one database per build path (`kindred-light`, or `kindred-light@<base>` for a preview, SAV-09), with the stores `meta`, `sections`, `explored`, `motes` and `backup` (the last five backups kept). Every write is one transaction over the first four.
3. **Boot** (`app/world.ts`): the world is loaded before the sim is made; `data-save` on `<html>` says how it began (`new`, `loaded`, `recovered`, `readOnly`, `off`). `?debug&sparks=N` is a throwaway world, never loaded or saved, so smoke tests and stress runs never touch the real world. A loaded world always opens in Lead. The tuning panel has **New world** (the save is forgotten, backups kept) and `klDebug.save()`.
4. **Golden saves** live in `tests/saves/v<schema>.json`; a test fails if there isn't one for this build's section versions, and every golden save must load, migrate and play on with the debug checks. `tests/saves/` is never reformatted.

## Consequences

- A loaded world carries on exactly as if it had never stopped: a test plays 30 s, saves, goes through JSON, loads and plays both on for 8 s with every event the same.
- A new saved field must be put in a section (the test fails otherwise), and changing a saved structure needs a section version and a migration (SAV-01): loading refuses a save missing any key the state has.
- **Browser eviction** (checked 2026-12-29 from WebKit's notes and bug tracker): since iOS 17 a home-screen web app has the same quotas as the site in Safari, and Safari grants `persist()` by its own heuristics (such as being on the home screen); Safari's 7-day removal of script-written storage is reported not to apply to home-screen apps, though a WebKit bug about it is still open. The phone check on iOS (and Android when one is to hand) is on the PH4 exit checklist.
- P4 (one world that never ends) now holds across reloads; P1 to P3 and P5 are unchanged.

## Follow-up

- [x] Docs updated: save-system, architecture, modularity, phases
- [x] Changelog line added
- [x] Code and tests: `src/save/`, `tests/unit/ph4-5-save.test.ts`, `tests/e2e/ph4-5-save.spec.ts`, `tests/saves/v1.json`
- [x] Check storage eviction on the test phone at the PH4 gate (iPhone, DEC-0124)
- [x] A calm note in the Journal when part of a save started fresh (PH4.6, DEC-0126)
