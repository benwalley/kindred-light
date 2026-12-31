import type { Tuning } from '../config/tuning';
import { CONTENT } from '../content';
import { STRINGS } from '../content/strings';
import type { DevicePrefs } from '../platform/device-prefs';
import {
  createJournalUi,
  type JournalAlert,
  type JournalPage,
  type JournalSection,
  type MotionChoice,
  type SettingsView,
  type StoresView,
} from '../render/journal-ui';
import { crystalLook, crystalValue, crystalWhere, fmt } from '../render/crystal-look';
import {
  createGroupList,
  createPlanetGloom,
  createWorldTally,
  GloomStatus,
  HomePhase,
  homeRoom,
  START_PLANET_ID,
  START_PLANET_LOOK,
  type RaidInfo,
  type SimQueries,
} from '../sim';
import type { Loop } from './loop';
import type { Quality } from './quality/quality';
import type { World } from './world';

/**
 * The Journal (PH4.6, INF-01 to INF-06, mockup UI-020 rev 2, DEC-0125): opening it pauses the
 * game (INF-05) and shows the World page and Settings. This builds what it says from the sim, the
 * save and this device's preferences, and does what its controls ask. It is optional: without
 * it the game plays the same, with no glyph.
 *
 * How it scales (DEC-0079): nothing runs per frame or per step; opening it asks the sim for its
 * totals once, and the farthest place you have been costs about the chunks explored.
 */
export interface JournalOptions {
  readonly host: HTMLElement;
  readonly queries: SimQueries;
  readonly loop: Loop;
  readonly tuning: Tuning;
  readonly quality?: Quality;
  readonly world?: World;
  readonly prefs?: DevicePrefs;
  /** Motion was chosen in Settings: play applies it. */
  readonly onMotion: (choice: MotionChoice) => void;
  /** A link on the World page ("Show on map"): play flies the camera there. */
  readonly onShow: (x: number, y: number) => void;
}

export interface Journal {
  readonly open: boolean;
  /** Something new is worth seeing: the glyph glows until the Journal is opened. */
  markNew(): void;
  /**
   * A raid entered the light of planet `planet` of yours (PH5.5, GLM-37, DEC-0148): the glyph
   * beats red until the Journal is opened, then stays red until every raid is over.
   */
  warned(): void;
  /** The raid on planet `planet` (at `x`, `y`) is over: it held, or the Gloom `taken` it. */
  raidOver(planet: number, x: number, y: number, taken: boolean): void;
  /** Each frame: the glyph red while raids that warned you go on, beating until seen. */
  update(): void;
  /** The glyph's middle on screen, CSS px (found crystals fly to it, PH4.7). */
  glyphAt(): { x: number; y: number } | undefined;
  close(): void;
  destroy(): void;
}

/** The device preference holding the Motion choice (PH4.6). */
export const MOTION_PREF = 'motion';
/** The tiers in words, for Settings (T0 to T3). */
const TIER_WORDS = ['Low', 'Medium', 'High', 'Highest'];
/** Beacons started but not lit listed on the World page, at most. */
const STARTED_LISTED = 3;

/** The Motion choice stored on this device, `phone` if none. */
export function readMotion(prefs: DevicePrefs | undefined): MotionChoice {
  const v = prefs?.read(MOTION_PREF);
  return v === 'less' || v === 'full' ? v : 'phone';
}

/** Play time in words: "under a minute", "14 min", "2 h 14 min". */
export function playedWords(seconds: number): string {
  const minutes = Math.floor(Math.max(0, seconds) / 60);
  if (minutes < 1) return 'under a minute';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h} h ${m} min` : `${m} min`;
}

/** How long since the last save, in words. */
export function savedWords(lastAt: number, now: number): string {
  if (!(lastAt > 0)) return 'not yet';
  const ago = Math.max(0, now - lastAt) / 1000;
  if (ago < 15) return 'just now';
  if (ago < 90) return 'a moment ago';
  return `${Math.round(ago / 60)} min ago`;
}

/**
 * The Stores page (PH4.7, INF-08, mockup UI-021 rev 2): your stores, the crystals set in home, and
 * what they give: each value as it is without crystals and, where they change it, with them.
 */
export function storesView(queries: SimQueries, tuning: Tuning): StoresView {
  const c = queries.getCrystals();
  const now = queries.getTuning();
  const stat = (label: string, from: number, to: number, unit: string, digits = false) => {
    const a = digits ? fmt(from) : String(Math.round(from));
    const b = digits ? fmt(to) : String(Math.round(to));
    return a === b ? { label, from: a, unit } : { label, from: a, to: b, unit };
  };
  const swarm = [
    stat('Top speed', tuning.lead.topSpeed, now.lead.topSpeed, 'px/s'),
    stat('Safe speed', tuning.send.safeSpeed, now.send.safeSpeed, 'px/s'),
    stat('Hits cost nothing under', tuning.impact.soft, now.impact.soft, 'px/s'),
    stat('Sight', tuning.sight.reach, now.sight.reach, 'px'),
    stat('Light a spark holds', 100, 100 * (1 + c.boosts.light), ''),
  ];
  const home = queries.getHome();
  return {
    stores: c.stores.map((k) => ({
      kind: k.kind,
      name: crystalLook(k.kind).name,
      where: crystalWhere(k.kind, k.ring),
      value: crystalValue(k, tuning),
    })),
    set: c.set
      .filter((k) => k.planet === START_PLANET_ID)
      .map((k) => ({
        kind: k.kind,
        name: crystalLook(k.kind).name,
        where: `ring ${k.ring}`,
        value: crystalValue(k, tuning),
      })),
    swarm,
    ...(home.phase === HomePhase.home
      ? {
          home: [
            stat('Holds', tuning.home.holds, now.home.holds, 'sparks'),
            stat('Buds one every', tuning.home.every, now.home.every, 's', true),
          ],
        }
      : {}),
  };
}

/** The ring `d` px from the middle of the world is in, by name or "Ring n" (content/rings). */
export function ringWords(d: number, screen: number): string {
  const screens = d / Math.max(1, screen);
  const rings = CONTENT.rings.entries;
  const ring = rings.find((r) => screens < r.toScreens) ?? rings[rings.length - 1];
  if (!ring) return '';
  return (ring.name ? STRINGS[ring.name] : undefined) ?? `Ring ${ring.order}`;
}

/** What a save section starting fresh means for the player, in words (SAV-13). */
const FRESH_WORDS: Readonly<Record<string, string>> = {
  explored: 'where you have been is dark again',
  beacons: 'the beacons are unlit again',
  motes: 'the motes you gathered are back',
  home: 'your first planet is empty again',
};

/**
 * The calm note at the top of the World page (SAV-13, DEC-0123): part of the save couldn't be
 * read and started fresh, or the whole save couldn't and is kept while a new world begins.
 * Empty when there is nothing to say. It lasts until the page is loaded again.
 */
export function saveNote(status: string, fresh: readonly string[]): string {
  if (status === 'recovered') {
    return "The saved world couldn't be read. It is kept safe, and this is a new world.";
  }
  if (status !== 'loaded' || fresh.length === 0) return '';
  const parts = [...new Set(fresh.map((s) => FRESH_WORDS[s] ?? 'part of it starts over'))];
  const last = parts.pop() ?? '';
  const said = parts.length > 0 ? `${parts.join(', ')} and ${last}` : last;
  return `Part of the saved world couldn't be read, so ${said}.`;
}

/** How a raid's end is said under Lately (PH5.5): which planet, where, and whether it held. */
export interface RaidNews {
  readonly planet: number;
  readonly x: number;
  readonly y: number;
  readonly taken: boolean;
}

/** A planet's name in the Journal's words: "Home", or "your planet" (PH5.5). */
export function placeWords(planet: number, capital = false): string {
  if (planet === START_PLANET_ID) return 'Home';
  return capital ? 'Your planet' : 'your planet';
}

/**
 * The World page's Now and Lately (PH5.5, GLM-37, UI-026 rev 3): each raid that warned you, what
 * it is doing, with Go there and how many are on the planet and guarding it; else how the last
 * one ended. Empty when there is nothing to say.
 */
export function raidSections(
  raids: readonly RaidInfo[],
  news: RaidNews | undefined,
): JournalSection[] {
  if (raids.length > 0) {
    const out: JournalSection[] = [];
    raids.forEach((r, k) => {
      const name = placeWords(r.planet);
      const its = r.planet === START_PLANET_ID ? 'Home’s' : 'your planet’s';
      out.push({
        title: k === 0 ? 'Now' : '',
        rows: [
          {
            label: r.fighting ? `The Gloom is attacking ${name}` : `Shades are in ${its} light`,
            link: { id: `raid:${r.planet}`, label: 'Go there' },
            alert: true,
          },
          { label: `On ${r.planet === START_PLANET_ID ? 'Home' : 'it'}`, value: String(r.on) },
          { label: 'Guarding it', value: String(r.guarding) },
        ],
        note: `${r.fighting ? 'Its sparks are fighting them off.' : 'A swarm is coming for it, slowly at first, then faster.'} Sparks on it and orbiting it meet it on their own; send more to help.`,
      });
    });
    return out;
  }
  if (!news) return [];
  const name = placeWords(news.planet);
  return [
    {
      title: 'Lately',
      rows: [
        news.taken
          ? {
              label: `The Gloom took ${name}`,
              link: { id: `at:${news.x},${news.y}`, label: 'Show' },
              alert: true,
            }
          : {
              label: `${placeWords(news.planet, true)} held against the Gloom`,
              link: { id: `at:${news.x},${news.y}`, label: 'Show' },
            },
      ],
      ...(news.taken ? { note: 'Its crystals are lost. Free it to have it back.' } : {}),
    },
  ];
}

export interface WorldFacts {
  readonly seconds: number;
  readonly sparks: number;
  readonly groups: number;
  readonly farthest: string;
  readonly homeSettled: boolean;
  readonly homeOn: number;
  readonly homeHolds: number;
  readonly beaconsLit: number;
  /** The beacons started but not lit listed, and how many there are in all. */
  readonly started: readonly number[];
  readonly startedAll: number;
  readonly motes: number;
  /** Home is the Gloom's (PH5.5). */
  readonly homeTaken?: boolean;
}

/** The World page (PH4.6): how far you have come, each place with Show on map (INF-03). */
export function worldSections(f: WorldFacts): JournalSection[] {
  const show = (id: string): { id: string; label: string } => ({ id, label: 'Show on map' });
  const places: JournalSection['rows'][number][] = [
    f.homeTaken
      ? { label: 'Home, taken', link: show('home'), alert: true }
      : f.homeSettled
        ? { label: `Home · ${f.homeOn} on it, holds ${f.homeHolds}`, link: show('home') }
        : { label: 'Your first planet · empty', link: show('home') },
    { label: `Beacons lit · ${f.beaconsLit}`, ...(f.beaconsLit > 0 ? { link: show('map') } : {}) },
  ];
  for (const id of f.started)
    places.push({ label: 'A beacon started', link: show(`beacon:${id}`) });
  if (f.startedAll > f.started.length) {
    places.push({ label: `${f.startedAll - f.started.length} more beacons started` });
  }
  places.push({ label: 'Motes gathered', value: String(f.motes) });
  return [
    {
      title: 'So far',
      rows: [
        { label: 'Played', value: playedWords(f.seconds) },
        { label: 'Sparks', value: String(f.sparks) },
        { label: 'Groups', value: String(f.groups) },
        ...(f.farthest ? [{ label: 'Farthest out', value: f.farthest }] : []),
      ],
    },
    { title: 'Places', rows: places },
  ];
}

export function createJournal(options: JournalOptions): Journal {
  const { host, queries, loop, tuning, quality, world, prefs } = options;
  let page: JournalPage = 'world';
  const tally = createWorldTally();
  const groups = createGroupList();
  const started = new Uint32Array(STARTED_LISTED);
  const at = { x: 0, y: 0 };
  /** Paused by the Journal (not by anything else). */
  let pausedHere = false;
  /** PH5.5: whether the Journal was opened since the last warning, and how the last raid ended. */
  let seen = true;
  let news: RaidNews | undefined;
  let alert: JournalAlert = 'off';
  const homeGloom = createPlanetGloom();

  const facts = (): WorldFacts => {
    queries.getTally(tally);
    queries.getGroups(groups);
    const home = queries.getHome();
    const held = home.ring.length + home.landing.length + home.buds.length;
    const startedAll = queries.getBeaconsStarted(started);
    const { field } = tuning;
    // Home holds more with crystals set in it (PH4.7).
    const ht = queries.getTuning().home;
    const farthest = queries.getExploredFarthest(0, 0);
    return {
      seconds: queries.getTick() / tuning.sim.hz,
      sparks: queries.countLit() + held,
      groups: groups.count,
      farthest: farthest > 0 ? ringWords(farthest, field.screen) : '',
      homeSettled: home.phase === HomePhase.home,
      homeOn: held,
      homeHolds: held + homeRoom(home, ht),
      beaconsLit: tally.beaconsLit,
      started: Array.from(started.subarray(0, Math.min(STARTED_LISTED, startedAll))),
      startedAll,
      motes: tally.motes,
      homeTaken:
        queries.getPlanetGloom(
          START_PLANET_ID,
          field.startPlanetX,
          field.startPlanetY,
          field.startPlanetRadius,
          START_PLANET_LOOK,
          homeGloom,
        ).status === GloomStatus.gloom,
    };
  };

  const settings = (): SettingsView => {
    const status = world?.status ?? 'off';
    const saved =
      status === 'off'
        ? 'not kept (a test world)'
        : status === 'readOnly'
          ? 'not kept (a newer version saved it)'
          : `saved ${savedWords(world?.report?.lastAt ?? 0, Date.now())}`;
    const nav = navigator as Navigator & { standalone?: boolean };
    const standalone =
      window.matchMedia?.('(display-mode: standalone)').matches === true || nav.standalone === true;
    return {
      quality: quality?.choice ?? -1,
      autoNow: TIER_WORDS[quality?.tier ?? 3] ?? 'Highest',
      motion: readMotion(prefs),
      saved,
      hint: !standalone && status !== 'off',
      canNew: world !== undefined && status !== 'readOnly',
    };
  };

  const crystalsOn = (): boolean => queries.getActiveSystems().includes('crystals');
  const paint = (): void => {
    if (page === 'stores' && !crystalsOn()) page = 'world';
    ui.show({
      page,
      world:
        page === 'world'
          ? [...raidSections(queries.getRaids(), news), ...worldSections(facts())]
          : [],
      note: saveNote(world?.status ?? 'off', world?.fresh ?? []),
      ...(crystalsOn() ? { stores: storesView(queries, tuning) } : {}),
      settings: settings(),
    });
  };

  const close = (): void => {
    if (!ui.open) return;
    ui.hide();
    if (pausedHere) loop.paused = false;
    pausedHere = false;
  };

  const ui = createJournalUi(host, {
    open() {
      if (ui.open) {
        close();
        return;
      }
      ui.setNew(false);
      seen = true;
      if (!loop.paused) {
        loop.paused = true;
        pausedHere = true;
      }
      paint();
    },
    close,
    page(next) {
      page = next;
      paint();
    },
    quality(choice) {
      quality?.choose(choice >= 0 ? (Math.min(3, Math.round(choice)) as 0 | 1 | 2 | 3) : -1);
      paint();
    },
    motion(choice) {
      prefs?.write(MOTION_PREF, choice === 'phone' ? undefined : choice);
      options.onMotion(choice);
      paint();
    },
    link(id) {
      const { field } = tuning;
      if (id === 'home') {
        close();
        options.onShow(field.startPlanetX, field.startPlanetY);
      } else if (id === 'map') {
        close();
        options.onShow(Number.NaN, Number.NaN);
      } else if (id.startsWith('raid:')) {
        const planet = Number(id.slice(5));
        const r = queries.getRaids().find((k) => k.planet === planet);
        if (r) {
          close();
          options.onShow(r.x, r.y);
        }
      } else if (id.startsWith('at:')) {
        const [x, y] = id.slice(3).split(',').map(Number);
        if (Number.isFinite(x) && Number.isFinite(y)) {
          close();
          options.onShow(x ?? 0, y ?? 0);
        }
      } else if (id.startsWith('beacon:')) {
        if (queries.getBeaconAt(Number(id.slice(7)), at)) {
          close();
          options.onShow(at.x, at.y);
        }
      }
    },
    newWorld() {
      void world?.newWorld(true);
    },
  });

  return {
    get open() {
      return ui.open;
    },
    markNew() {
      if (!ui.open) ui.setNew(true);
    },
    warned() {
      news = undefined;
      if (!ui.open) seen = false;
    },
    raidOver(planet, x, y, taken) {
      news = { planet, x, y, taken };
      if (!ui.open) ui.setNew(true);
      else paint();
    },
    update() {
      const next: JournalAlert = queries.countRaidsWarned() > 0 ? (seen ? 'red' : 'beat') : 'off';
      if (next === alert) return;
      alert = next;
      ui.setAlert(next);
    },
    glyphAt: () => ui.glyphAt(),
    close,
    destroy() {
      close();
      ui.destroy();
    },
  };
}
