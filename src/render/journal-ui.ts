/**
 * The Journal (PH4.6, INF-01 to INF-06, mockup UI-020 rev 2, DEC-0125): HTML over the paused
 * canvas. One faint glyph in the top left corner, about 40% bright with a 44 px touch area, that
 * glows softly (never a number) when something new is worth seeing. A tap opens a glass sheet
 * from the bottom over the dimmed world, with a row of tabs, on the page last used; only pages
 * that are built show (World and Settings in PH4, and Stores with the crystals, PH4.7, INF-08).
 * Numbers appear here and only here (INF-02). Play decides what it says (`JournalView`) and what
 * its controls do.
 */
import { gemSvg } from './crystal-look';

export type JournalPage = 'world' | 'stores' | 'settings';
export type MotionChoice = 'phone' | 'less' | 'full';

export interface JournalRow {
  readonly label: string;
  readonly value?: string;
  /** A link at the end of the row, such as "Show on map" (INF-03). */
  readonly link?: { readonly id: string; readonly label: string };
  /** Said in the warning colour: the Gloom coming for a planet of yours (PH5.5, GLM-37). */
  readonly alert?: boolean;
}

export interface JournalSection {
  readonly title: string;
  readonly rows: readonly JournalRow[];
  /** A calm line under the rows (PH5.5: what is happening, and what to do). */
  readonly note?: string;
}

/** How the glyph warns (PH5.5, GLM-37, DEC-0148): not at all, red and beating, or steady red. */
export type JournalAlert = 'off' | 'beat' | 'red';

/** A crystal on the Stores page (PH4.7, mockup UI-021 rev 2). */
export interface JournalCrystal {
  readonly kind: number;
  readonly name: string;
  /** "Whole swarm · ring 2", or for one set, "ring 2". */
  readonly where: string;
  /** "+5% top speed". */
  readonly value: string;
}

/** A value crystals change: "Top speed 420 → 441 px/s" (`to` only when it differs). */
export interface JournalStat {
  readonly label: string;
  readonly from: string;
  readonly to?: string;
  readonly unit: string;
}

/** The Stores page (PH4.7, INF-08): your stores, the crystals set, and what they give. */
export interface StoresView {
  readonly stores: readonly JournalCrystal[];
  readonly set: readonly JournalCrystal[];
  readonly swarm: readonly JournalStat[];
  /** Home's values, once it is settled; else undefined. */
  readonly home?: readonly JournalStat[];
}

export interface SettingsView {
  /** The Graphics choice: -1 Auto, else the tier held (0 Low to 3 Highest). */
  readonly quality: number;
  /** With Auto, the tier drawn now, in words. */
  readonly autoNow: string;
  readonly motion: MotionChoice;
  /** How the world is kept: "Saved a moment ago", "Not kept: a test world". */
  readonly saved: string;
  /** Whether to suggest adding the game to the home screen. */
  readonly hint: boolean;
  /** Whether Hold to start a new world is offered. */
  readonly canNew: boolean;
}

export interface JournalView {
  readonly page: JournalPage;
  readonly world: readonly JournalSection[];
  /** A calm line at the top of the World page, such as part of the save starting fresh (SAV-13). */
  readonly note?: string;
  /** The Stores page, while the crystals are on (PH4.7); else undefined and its tab hidden. */
  readonly stores?: StoresView;
  readonly settings: SettingsView;
}

export interface JournalHandlers {
  open(): void;
  close(): void;
  page(page: JournalPage): void;
  quality(choice: number): void;
  motion(choice: MotionChoice): void;
  link(id: string): void;
  newWorld(): void;
}

export interface JournalUi {
  readonly open: boolean;
  /** Shows the sheet with `view` (also to repaint it while open). */
  show(view: JournalView): void;
  hide(): void;
  /** The glyph glows while something new is worth seeing. */
  setNew(on: boolean): void;
  /** The glyph turns red, beating or steady, while the Gloom comes for a planet (PH5.5). */
  setAlert(alert: JournalAlert): void;
  /** The glyph's middle on screen, CSS px. */
  glyphAt(): { x: number; y: number } | undefined;
  destroy(): void;
}

/** Hold to start a new world takes this long, ms. */
export const NEW_WORLD_HOLD = 2000;

const PAGES: readonly (readonly [JournalPage, string])[] = [
  ['world', 'World'],
  ['stores', 'Stores'],
  ['settings', 'Settings'],
];
const QUALITY: readonly (readonly [number, string])[] = [
  [-1, 'Auto'],
  [0, 'Low'],
  [1, 'Medium'],
  [2, 'High'],
  [3, 'Highest'],
];
const MOTION: readonly (readonly [MotionChoice, string])[] = [
  ['phone', 'As my phone'],
  ['less', 'Less'],
  ['full', 'Full'],
];

const GLYPH =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4.5h9.5a3 3 0 0 1 3 3V20H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h9.5"/><path d="M11 7.2l.9 1.9 2 .3-1.5 1.4.4 2-1.8-1-1.8 1 .4-2L8.1 9.4l2-.3z"/></svg>';

const CSS = `
.kl-jg { position: fixed; left: max(10px, env(safe-area-inset-left)); top: max(10px, env(safe-area-inset-top)); z-index: 6; }
.kl-gui .kl-jg button { width: 44px; height: 44px; min-height: 44px; padding: 0; display: grid; place-items: center; border-radius: 50%; opacity: 0.4; transition: opacity 0.3s; }
.kl-gui .kl-jg button:active { opacity: 0.8; }
.kl-jg svg { width: 24px; height: 24px; fill: none; stroke: var(--kl-ink); stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
.kl-gui .kl-jg button.kl-new { opacity: 0.9; animation: kl-jglow 2.4s ease-in-out infinite; }
.kl-jg button.kl-new svg { stroke: var(--kl-gold); }
.kl-gui .kl-jg button.kl-red { opacity: 0.95; filter: drop-shadow(0 0 4px rgba(255, 80, 70, 0.6)); }
.kl-jg button.kl-red svg { stroke: #ff6b62; }
.kl-gui .kl-jg button.kl-red.kl-beat { animation: kl-jbeat 1.5s ease-out infinite; }
@keyframes kl-jbeat { 0% { transform: scale(1); filter: drop-shadow(0 0 3px rgba(255, 80, 70, 0.5)); } 7% { transform: scale(1.22); filter: drop-shadow(0 0 12px rgba(255, 60, 50, 1)); } 16% { transform: scale(1); filter: drop-shadow(0 0 4px rgba(255, 80, 70, 0.6)); } 24% { transform: scale(1.14); filter: drop-shadow(0 0 10px rgba(255, 60, 50, 0.9)); } 40%, 100% { transform: scale(1); filter: drop-shadow(0 0 3px rgba(255, 80, 70, 0.5)); } }
.kl-jn-row.kl-alert > span { color: #ff9a90; font-weight: 600; }
@keyframes kl-jglow { 0%, 100% { filter: drop-shadow(0 0 2px rgba(255, 216, 154, 0.4)); } 50% { filter: drop-shadow(0 0 9px rgba(255, 216, 154, 0.95)); } }
.kl-jn { position: fixed; inset: 0; z-index: 20; }
.kl-jn[hidden] { display: none; }
.kl-jn-dim { position: absolute; inset: 0; background: rgba(5, 6, 15, 0.55); -webkit-backdrop-filter: blur(3px); backdrop-filter: blur(3px); }
.kl-jn-sheet { position: absolute; left: 50%; bottom: 0; transform: translateX(-50%); width: min(460px, 100%); height: min(86%, 720px); display: flex; flex-direction: column; border-radius: 22px 22px 0 0; background: rgba(16, 18, 38, 0.9); border: 1px solid var(--kl-edge); -webkit-backdrop-filter: blur(18px); backdrop-filter: blur(18px); padding-bottom: env(safe-area-inset-bottom); }
.kl-jn-hd { display: flex; align-items: center; padding: 10px 10px 2px 18px; }
.kl-jn-hd h2 { flex: 1; margin: 0; font-size: 19px; font-weight: 600; }
.kl-gui .kl-jn-hd button { width: 44px; padding: 0; color: var(--kl-dim); }
.kl-jn-paused { padding: 0 18px 6px; font-size: 12px; letter-spacing: 0.06em; text-transform: uppercase; color: var(--kl-dim); }
.kl-jn-tabs { display: flex; gap: 4px; padding: 4px 12px 8px; overflow-x: auto; scrollbar-width: none; }
.kl-gui .kl-jn-tabs button { min-height: 36px; font-size: 14px; border-radius: 18px; padding: 0 14px; background: rgba(255, 255, 255, 0.06); }
.kl-gui .kl-jn-tabs button[aria-selected='true'] { background: rgba(255, 216, 154, 0.16); color: var(--kl-gold); font-weight: 600; }
.kl-jn-body { flex: 1; overflow-y: auto; padding: 4px 18px 18px; -webkit-user-select: none; user-select: none; }
.kl-jn-sect { margin: 14px 0 6px; font-size: 12px; letter-spacing: 0.06em; text-transform: uppercase; color: var(--kl-dim); }
.kl-jn-row { display: flex; justify-content: space-between; align-items: center; gap: 10px; min-height: 40px; border-bottom: 1px solid rgba(255, 255, 255, 0.06); font-size: 15px; }
.kl-jn-row b { font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
.kl-gui .kl-jn-row button { min-height: 40px; padding: 0 2px 0 8px; font-size: 13px; color: var(--kl-cool); }
.kl-jn-choice { display: flex; flex-wrap: wrap; gap: 4px; padding: 3px; border-radius: 12px; background: rgba(255, 255, 255, 0.05); }
.kl-gui .kl-jn-choice button { flex: 1 1 auto; min-height: 38px; padding: 0 6px; font-size: 14px; }
.kl-gui .kl-jn-choice button[aria-pressed='true'] { background: rgba(255, 216, 154, 0.16); color: var(--kl-gold); font-weight: 600; }
.kl-jn-small { margin: 6px 0 0; font-size: 13px; line-height: 1.45; color: var(--kl-dim); }
.kl-jn-small b { color: var(--kl-ink); font-weight: 600; }
.kl-jn-note { margin: 2px 0 4px; }
.kl-jn-row em { font-style: normal; color: var(--kl-gold); }
.kl-jn-gem { display: flex; align-items: center; gap: 10px; padding: 4px 0; }
.kl-jn-gem small { display: block; font-size: 13px; color: var(--kl-dim); }
.kl-gem { flex: none; display: block; }
.kl-gui .kl-jn-hold { position: relative; overflow: hidden; width: 100%; margin-top: 10px; background: rgba(255, 120, 110, 0.1); color: #ffb3a8; }
.kl-jn-hold i { position: absolute; left: 0; top: 0; bottom: 0; width: 0; background: rgba(255, 120, 110, 0.24); }
.kl-jn-hold span { position: relative; }
@media (prefers-reduced-motion: reduce) { .kl-gui .kl-jg button.kl-new, .kl-gui .kl-jg button.kl-red.kl-beat { animation: none; } }
:root[data-motion='less'] .kl-gui .kl-jg button.kl-new, :root[data-motion='less'] .kl-gui .kl-jg button.kl-red.kl-beat { animation: none; }
:root[data-motion='full'] .kl-gui .kl-jg button.kl-new { animation: kl-jglow 2.4s ease-in-out infinite; }
:root[data-motion='full'] .kl-gui .kl-jg button.kl-red.kl-beat { animation: kl-jbeat 1.5s ease-out infinite; }
`;

const el = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  parent?: HTMLElement,
  text?: string,
): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  parent?.append(e);
  return e;
};
const button = (parent: HTMLElement, label: string, onClick: () => void): HTMLButtonElement => {
  const b = el('button', '', parent, label);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
};

export function createJournalUi(host: HTMLElement, handlers: JournalHandlers): JournalUi {
  const style = el('style');
  style.textContent = CSS;
  document.head.append(style);
  const root = el('div', 'kl-gui', host);
  const corner = el('div', 'kl-jg', root);
  const glyph = el('button', '', corner);
  glyph.type = 'button';
  glyph.innerHTML = GLYPH;
  glyph.setAttribute('aria-label', 'Journal');
  glyph.addEventListener('click', () => handlers.open());

  const overlay = el('div', 'kl-jn', root);
  overlay.hidden = true;
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'Journal');
  const dim = el('div', 'kl-jn-dim', overlay);
  dim.addEventListener('click', () => handlers.close());
  const sheet = el('div', 'kl-jn-sheet', overlay);
  const head = el('div', 'kl-jn-hd', sheet);
  el('h2', '', head, 'Journal');
  const close = button(head, '✕', () => handlers.close());
  close.setAttribute('aria-label', 'Close');
  el('div', 'kl-jn-paused', sheet, 'Paused · the world waits');
  const tabs = el('div', 'kl-jn-tabs', sheet);
  tabs.setAttribute('role', 'tablist');
  const tabButtons = new Map<JournalPage, HTMLButtonElement>();
  for (const [page, label] of PAGES) {
    const b = button(tabs, label, () => handlers.page(page));
    b.setAttribute('role', 'tab');
    tabButtons.set(page, b);
  }
  const body = el('div', 'kl-jn-body', sheet);
  body.setAttribute('role', 'tabpanel');

  // Its touches are its own: nothing reaches the game under it.
  const keep = (event: Event): void => event.stopPropagation();
  for (const target of [corner, overlay]) {
    for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'wheel']) {
      target.addEventListener(type, keep);
    }
  }
  const onKey = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && !overlay.hidden) handlers.close();
  };
  window.addEventListener('keydown', onKey);

  /** A row of choices, the chosen one pressed. */
  const choice = <T extends string | number>(
    parent: HTMLElement,
    options: readonly (readonly [T, string])[],
    chosen: T,
    onPick: (value: T) => void,
  ): void => {
    const box = el('div', 'kl-jn-choice', parent);
    box.setAttribute('role', 'group');
    for (const [value, label] of options) {
      const b = button(box, label, () => onPick(value));
      b.setAttribute('aria-pressed', String(value === chosen));
    }
  };

  let holdFrame = 0;
  const worldPage = (sections: readonly JournalSection[], note: string | undefined): void => {
    if (note) el('p', 'kl-jn-small kl-jn-note', body, note);
    for (const section of sections) {
      el('div', 'kl-jn-sect', body, section.title);
      for (const row of section.rows) {
        const r = el('div', row.alert ? 'kl-jn-row kl-alert' : 'kl-jn-row', body);
        el('span', '', r, row.label);
        if (row.value !== undefined) el('b', '', r, row.value);
        if (row.link) {
          const { id, label } = row.link;
          button(r, label, () => handlers.link(id));
        }
      }
      if (section.note) el('p', 'kl-jn-small', body, section.note);
    }
  };
  const crystalRows = (list: readonly JournalCrystal[], empty: string): void => {
    if (list.length === 0) el('p', 'kl-jn-small', body, empty);
    for (const c of list) {
      const r = el('div', 'kl-jn-row', body);
      const left = el('span', 'kl-jn-gem', r);
      left.innerHTML = gemSvg(c.kind, 20);
      const words = el('span', '', left, c.name);
      el('small', '', words, c.where);
      el('b', '', r, c.value);
    }
  };
  const statRows = (list: readonly JournalStat[]): void => {
    for (const st of list) {
      const r = el('div', 'kl-jn-row', body);
      el('span', '', r, st.label);
      const b = el('b', '', r);
      if (st.to === undefined) b.textContent = `${st.from} ${st.unit}`.trim();
      else {
        b.append(`${st.from} → `);
        el('em', '', b, st.to);
        if (st.unit) b.append(` ${st.unit}`);
      }
    }
  };
  const storesPage = (v: StoresView): void => {
    el('div', 'kl-jn-sect', body, 'In your stores');
    crystalRows(v.stores, 'Empty. Mine glowing rocks to find crystals.');
    el('div', 'kl-jn-sect', body, 'Set in Home');
    crystalRows(v.set, 'None yet. Tap Home in play to set one.');
    el('div', 'kl-jn-sect', body, 'What your swarm has');
    statRows(v.swarm);
    if (v.home) {
      el('div', 'kl-jn-sect', body, 'Home');
      statRows(v.home);
    }
    el(
      'p',
      'kl-jn-small',
      body,
      'Crystals set in a planet stay there for good, and are lost if it is taken; then your swarm loses what they gave.',
    );
  };
  const settingsPage = (s: SettingsView): void => {
    el('div', 'kl-jn-sect', body, 'Graphics');
    choice(body, QUALITY, s.quality, (v) => handlers.quality(v));
    el(
      'p',
      'kl-jn-small',
      body,
      s.quality < 0
        ? `Auto picks what this phone draws smoothly. Now: ${s.autoNow}.`
        : 'Held here, however smoothly it draws.',
    );
    el('div', 'kl-jn-sect', body, 'Motion');
    choice(body, MOTION, s.motion, (v) => handlers.motion(v));
    el(
      'p',
      'kl-jn-small',
      body,
      'Less: the camera never moves on its own, the light holds steady and nothing shimmers.',
    );
    el('div', 'kl-jn-sect', body, 'Your world');
    const kept = el('div', 'kl-jn-row', body);
    el('span', '', kept, 'Kept on this phone');
    el('b', '', kept, s.saved);
    if (s.hint) {
      el(
        'p',
        'kl-jn-small',
        body,
        'Add Kindred Light to your home screen so your phone keeps your world safe.',
      );
    }
    if (s.canNew) {
      const hold = el('button', 'kl-jn-hold', body);
      hold.type = 'button';
      const bar = el('i', '', hold);
      const label = el('span', '', hold, 'Hold to start a new world');
      let t0 = 0;
      const stop = (): void => {
        cancelAnimationFrame(holdFrame);
        bar.style.width = '0';
      };
      const run = (): void => {
        const k = Math.min(1, (performance.now() - t0) / NEW_WORLD_HOLD);
        bar.style.width = `${(k * 100).toFixed(1)}%`;
        if (k >= 1) {
          label.textContent = 'Starting a new world…';
          hold.disabled = true;
          handlers.newWorld();
          return;
        }
        holdFrame = requestAnimationFrame(run);
      };
      hold.addEventListener('pointerdown', () => {
        t0 = performance.now();
        cancelAnimationFrame(holdFrame);
        run();
      });
      for (const type of ['pointerup', 'pointerleave', 'pointercancel']) {
        hold.addEventListener(type, stop);
      }
      el('p', 'kl-jn-small', body, 'The world you have now is kept as a backup.');
    }
  };

  return {
    get open() {
      return !overlay.hidden;
    },
    show(view) {
      const opening = overlay.hidden;
      overlay.hidden = false;
      for (const [page, b] of tabButtons) {
        b.setAttribute('aria-selected', String(page === view.page));
        b.hidden = page === 'stores' && !view.stores;
      }
      const top = body.scrollTop;
      cancelAnimationFrame(holdFrame);
      body.replaceChildren();
      if (view.page === 'world') worldPage(view.world, view.note);
      else if (view.page === 'stores' && view.stores) storesPage(view.stores);
      else settingsPage(view.settings);
      body.scrollTop = opening ? 0 : top;
      if (opening) close.focus({ preventScroll: true });
    },
    hide() {
      if (overlay.hidden) return;
      cancelAnimationFrame(holdFrame);
      overlay.hidden = true;
      glyph.focus({ preventScroll: true });
    },
    glyphAt() {
      const r = glyph.getBoundingClientRect();
      return r.width > 0 ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : undefined;
    },
    setNew(on) {
      glyph.classList.toggle('kl-new', on);
      if (!glyph.classList.contains('kl-red'))
        glyph.setAttribute('aria-label', on ? 'Journal, something new' : 'Journal');
    },
    setAlert(alert) {
      glyph.classList.toggle('kl-red', alert !== 'off');
      glyph.classList.toggle('kl-beat', alert === 'beat');
      glyph.setAttribute(
        'aria-label',
        alert !== 'off'
          ? 'Journal, the Gloom is coming for your planet'
          : glyph.classList.contains('kl-new')
            ? 'Journal, something new'
            : 'Journal',
      );
    },
    destroy() {
      cancelAnimationFrame(holdFrame);
      window.removeEventListener('keydown', onKey);
      root.remove();
      style.remove();
    },
  };
}
