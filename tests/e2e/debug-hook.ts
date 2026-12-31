import type { Page } from '@playwright/test';

/** What `window.klDebug` offers with `?debug` (src/debug/debug-tools.ts). */
export interface LeaderReading {
  x: number;
  y: number;
  velX: number;
  velY: number;
  speed: number;
}

export interface OrderReading {
  kind: 'lead' | 'hold' | 'goto';
  x: number;
  y: number;
  arrived: boolean;
}

export interface GroupReading {
  id: number;
  size: number;
  /** Its leader. */
  x: number;
  y: number;
  /** The middle of its sparks. */
  cx: number;
  cy: number;
  moving: boolean;
  kind: number;
  name: string;
  colour: number;
}

/** `klDebug.quality()` (PH3.3, DEC-0104). */
export interface QualityReading {
  tier: number;
  auto: boolean;
  model: string;
  state: string;
  reason: string;
  verdict: string;
  periodMs: number;
  slowShare: number;
  drops: number;
  climbs: number;
  reverts: number;
  changes: number;
  settled: number;
  start: number;
  remembered: { tier: number; at: number } | null;
}

declare global {
  interface Window {
    klDebug?: {
      leader(): LeaderReading;
      map(): { mapness: number; card: boolean };
      mapMarkAt(x: number, y: number): { kind: string; x: number; y: number; id: number } | null;
      timeScale(): number;
      tick(): number;
      zoom(): number;
      mode(): 'lead' | 'send';
      order(): OrderReading;
      groups(): GroupReading[];
      selected(): readonly number[];
      panels(): {
        split: boolean;
        info: boolean;
        chooser: boolean;
        toast: boolean;
        card?: boolean;
        rocks?: boolean;
      };
      toScreen(x: number, y: number): { x: number; y: number };
      light(): { leader: number; mean: number; lowest: number; lit: number; out: number };
      skyDraws(): {
        atOnce: number;
        inStrips: number;
        most: number;
        shown: number;
        starTile: number;
      };
      quality(): QualityReading;
      /** Queues a sim command for the next step (tests only). */
      queue(command: Record<string, unknown>): void;
      /** The nearest glowing rocks with rocks left (PH4.7), or null. */
      rocks(): {
        site: number;
        x: number;
        y: number;
        left: number;
        rocks: { x: number; y: number }[];
      } | null;
      /** Crystals (PH4.7): stores and set (kinds), jobs, rocks mined. */
      crystals(): {
        stores: number[];
        set: number[];
        jobs: { site: number; miners: number; waiting: number }[];
        mined: number;
        boosts: Record<string, number>;
      };
      /** The swarms and shades out, their light and the duels this step (PH5.3). */
      fight(): { swarms: number; shades: number; light: number; duels: number };
      /** The Gloom planet nearest the leader of the group you fly (PH5.2), or null. */
      gloom(): {
        id: number;
        x: number;
        y: number;
        r: number;
        shades: number;
        limit: number;
        held: number;
        light: number;
      } | null;
      save(): {
        status: string;
        note: string;
        writes: number;
        failures: number;
        lastTick: number;
        lastError: string;
      };
    };
  }
}

/**
 * Sim steps per real second, measured in the page: the step count and the page clock are
 * read together right after a frame, `seconds` apart. Unlike counting the overlay's
 * half-second summaries, this stays accurate when frames are slow (software WebGL in CI).
 */
export function stepsPerSecond(page: Page, seconds = 2): Promise<number> {
  return page.evaluate(async (ms) => {
    const hook = window.klDebug;
    if (!hook) throw new Error('window.klDebug is missing: open the page with ?debug');
    const afterFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    await afterFrame();
    const t0 = performance.now();
    const k0 = hook.tick();
    await new Promise((resolve) => setTimeout(resolve, ms));
    await afterFrame();
    return (hook.tick() - k0) / ((performance.now() - t0) / 1000);
  }, seconds * 1000);
}

/**
 * Two quick taps at the same spot, 60 ms apart (CTL-13). Each event carries its own time, as
 * a phone's touches do, and the game times taps by it (DEC-0062): Playwright waits for each
 * event to be handled before sending the next, so on CI's slow software WebGL the taps would
 * otherwise land more than the 250 ms window apart (DEC-0063).
 */
export async function doubleTap(page: Page, x: number, y: number): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  const start = Date.now() / 1000;
  for (const time of [start, start + 0.06]) {
    for (const type of ['mousePressed', 'mouseReleased'] as const) {
      await cdp.send('Input.dispatchMouseEvent', {
        type,
        x,
        y,
        button: 'left',
        clickCount: 1,
        timestamp: time,
      });
    }
  }
  await cdp.detach();
}

/**
 * A press held on one spot for `ms` (DEC-0072): in Send, from `send.holdSend` (0.15 s) letting
 * go sends the selected groups there; from `send.holdChoose` (1.2 s) the chooser opens. With
 * `lift` false the finger stays down.
 */
export async function hold(
  page: Page,
  x: number,
  y: number,
  ms: number,
  lift = true,
): Promise<void> {
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.waitForTimeout(ms);
  if (lift) await page.mouse.up();
}

/**
 * Starts the game with these tuning values (saved tuning panel edits, set before the page
 * loads; with `?debug` only). The key is the one `tuningStorageKey` gives for the build's base
 * path. It runs before every load, reloads included, and adds a value only where no saved edit
 * has it, so an edit a test saved survives a reload.
 */
export async function presetTuning(page: Page, values: Record<string, number>): Promise<void> {
  const base = process.env['BASE_PATH'] ?? '/';
  const key = base === '/' ? 'kindred-light:debug:tuning' : `kindred-light:debug:tuning@${base}`;
  await page.addInitScript(
    ([k, v]) => {
      const saved = JSON.parse(window.localStorage.getItem(k) ?? '{}') as Record<string, number>;
      window.localStorage.setItem(k, JSON.stringify({ ...v, ...saved }));
    },
    [key, values] as const,
  );
}

/**
 * Starts play at `zoom` (`camera.zoomStart`), for tests that tap world points and were written
 * at zoom 1. Play starts close in since DEC-0080.
 */
export async function startAtZoom(page: Page, zoom: number): Promise<void> {
  await presetTuning(page, { 'camera.zoomStart': zoom });
}

/**
 * Starts the game with the sky off (`fx.sky` 0, DEC-0103), for the tests of controls and the
 * loop. CI draws WebGL in software, where the sky's nebulae and its full-screen pass cost what a
 * phone's GPU draws with ease: on since PH3.2, it slowed every frame there and tipped the timed
 * tests past their 30 s. The sky's own tests (PH3.1, PH3.2) keep it, and so does every page
 * opened without `?debug`, which always draws the game as tuning.ts sets it.
 */
export async function withoutSky(page: Page): Promise<void> {
  await presetTuning(page, { 'fx.sky': 0 });
}

/**
 * A cheaper nebula for the sky's own tests (DEC-0103): 8 samples through the gas, not 32, into
 * a cache drawn at half the screen's resolution. When it is drawn, and how, is unchanged.
 */
export async function cheapNebulae(page: Page): Promise<void> {
  await presetTuning(page, { 'fx.skySteps': 8, 'fx.skyRes': 2 });
}

/**
 * Holds the quality tier (`quality.force`, PH3.3, DEC-0104) for tests that look at what is drawn:
 * CI's software WebGL is slow enough that the automatic tiers would lower the look under them.
 */
export async function fixedTier(page: Page, tier: 0 | 1 | 2 | 3): Promise<void> {
  await presetTuning(page, { 'quality.force': tier });
}

/**
 * Starts the game as a phone that settled at `tier` `hoursAgo` hours ago (the device preference,
 * SAV-06), set before the page loads. The key is the one `prefsStorageKey` gives for the base path.
 */
export async function rememberTier(page: Page, tier: number, hoursAgo = 0): Promise<void> {
  const base = process.env['BASE_PATH'] ?? '/';
  const key = base === '/' ? 'kindred-light:prefs' : `kindred-light:prefs@${base}`;
  await page.addInitScript(
    ([k, t, h]) => {
      const at = Date.now() - h * 3_600_000;
      window.localStorage.setItem(k, JSON.stringify({ quality: { v: 1, tier: t, at } }));
    },
    [key, tier, hoursAgo] as const,
  );
}
