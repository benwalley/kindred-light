import { GROUP_COLOUR_COUNT, GROUP_NAME_MAX } from '../sim';
import { GROUP_COLOUR_NAMES, groupCss } from './group-colours';

/**
 * The groups' controls in Send (PH1.12, DEC-0072), as approved in mockup UI-007 rev 5 (with rev
 * 6's 1.2 s): DOM over the canvas, like the HUD, each keeping its touches to itself so using it
 * never pans the camera or sends anyone. Placeholder look from the mockup until the style tests
 * (PH3).
 *
 * - The **toast**, top centre, while a hold would send: "Send Vega", "let go to send · hold on
 *   to choose", and a thin line filling towards choosing.
 * - The **floating buttons**, bottom right, only while groups are selected: **Split** with one,
 *   **Merge** with several, and a small round **Info** with one.
 * - The **split card**, bottom centre: what stays and what splits off, in both colours, a
 *   slider and ¼, ½, ¾, then Cancel or Split.
 * - The **info popup** beside a group: its name (editable), how many, what it is doing and its
 *   colour, with a line for more later.
 * - The **chooser** beside the point a long hold was on: every group, the selected ones ticked,
 *   then Cancel or Send.
 */
export interface GroupUiHandlers {
  split(): void;
  merge(): void;
  /** The Info button: open or close the info popup. */
  info(): void;
  /** The split card's Split, with the share of the group on it. */
  splitGo(share: number): void;
  splitCancel(): void;
  /** The split card's share changed (slider or chip). */
  splitShare(share: number): void;
  rename(name: string): void;
  recolour(colour: number): void;
  infoClose(): void;
  /** The chooser's Send (or Call back) with the groups ticked. */
  chooseGo(groups: readonly number[]): void;
  chooseCancel(): void;
}

export interface ChooserRow {
  readonly id: number;
  readonly name: string;
  readonly colour: number;
  readonly size: number;
}

export interface InfoView {
  readonly name: string;
  readonly colour: number;
  /** "41", or "you + 40" for yours. */
  readonly count: string;
  /** What it is doing: "Resting", "On the way · about 4 s · double tap it to stop"… */
  readonly status: string;
  readonly yours: boolean;
}

export interface SplitView {
  readonly name: string;
  readonly stay: number;
  readonly off: number;
  readonly yours: boolean;
  readonly colour: number;
  readonly newColour: number;
  /** The share splitting off, 0 to 1, for the slider. */
  readonly share: number;
}

export interface GroupUi {
  /**
   * Shows the toast with `title` (dim when nothing is selected), `sub` and `progress` 0 to 1;
   * `cool` for braking in Lead (UI-010, DEC-0082), gold otherwise (a send, UI-007).
   */
  toast(title: string, sub: string, progress: number, none: boolean, cool?: boolean): void;
  hideToast(): void;
  /** The floating buttons: none, or `split` (with Info) or `merge`; `infoOpen` presses Info. */
  buttons(kind: 'none' | 'split' | 'merge', infoOpen: boolean): void;
  readonly splitOpen: boolean;
  showSplit(view: SplitView): void;
  hideSplit(): void;
  readonly infoOpen: boolean;
  showInfo(view: InfoView): void;
  hideInfo(): void;
  /** Places the info popup beside a group's marker at `mx`, `my` (the group at `gx`, `gy`, radius `r`), screen px. */
  placeInfo(mx: number, my: number, gx: number, gy: number, r: number): void;
  readonly chooserOpen: boolean;
  /** Opens the chooser with `title` over `rows`, `ticked` already ticked, its verb `verb` ("Send", "Call back"). */
  showChooser(
    title: string,
    verb: string,
    rows: readonly ChooserRow[],
    ticked: readonly number[],
  ): void;
  hideChooser(): void;
  /** Places the chooser beside screen point `x`, `y`. */
  placeChooser(x: number, y: number): void;
  /** The groups ticked in the chooser. */
  readonly chosen: readonly number[];
  destroy(): void;
}

const CSS = `
.kl-gui { --kl-hud-top: max(14px, env(safe-area-inset-top)); --kl-glass: rgba(20, 22, 44, 0.86); --kl-edge: rgba(255, 255, 255, 0.12); --kl-gold: #ffd89a; --kl-cool: #bfe6ff; --kl-dim: #8f8ca8; --kl-ink: #e9e6f5; }
.kl-gui, .kl-gui * { box-sizing: border-box; }
.kl-gui { font: 15px/1.4 Figtree, system-ui, sans-serif; color: var(--kl-ink); -webkit-user-select: none; user-select: none; -webkit-text-size-adjust: 100%; }
.kl-gui button { font: inherit; color: var(--kl-ink); background: transparent; border: 0; min-height: 44px; padding: 0 12px; border-radius: 9px; cursor: pointer; white-space: nowrap; touch-action: manipulation; }
.kl-gui button:active { transform: scale(0.97); }
.kl-gui button:focus-visible, .kl-gui input:focus-visible { outline: 2px solid var(--kl-cool); outline-offset: 2px; }
.kl-toast { position: fixed; left: 50%; transform: translateX(-50%); top: calc(var(--kl-hud-top) + 62px); min-width: min(300px, calc(100% - 24px)); max-width: calc(100% - 24px); padding: 10px 18px 12px; border-radius: 16px; background: rgba(28, 24, 18, 0.9); border: 1px solid rgba(255, 216, 154, 0.4); text-align: center; pointer-events: none; z-index: 9; box-shadow: 0 8px 26px rgba(0, 0, 0, 0.45); }
.kl-toast[hidden] { display: none; }
.kl-toast.kl-cool { background: rgba(20, 28, 44, 0.9); border-color: rgba(191, 230, 255, 0.4); }
.kl-toast.kl-cool b { color: var(--kl-cool); }
.kl-toast.kl-cool i u { background: var(--kl-cool); }
.kl-toast b { display: block; font-size: 18px; font-weight: 600; color: var(--kl-gold); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.kl-toast b.kl-none { color: var(--kl-ink); }
.kl-toast span { display: block; font-size: 13px; color: var(--kl-dim); margin-top: 2px; }
.kl-toast i { position: absolute; left: 16px; right: 16px; bottom: 5px; height: 2px; border-radius: 2px; background: rgba(255, 255, 255, 0.1); overflow: hidden; }
.kl-toast i u { position: absolute; left: 0; top: 0; bottom: 0; width: 100%; transform-origin: left; background: var(--kl-gold); opacity: 0.7; }
.kl-fabs { position: fixed; right: max(16px, env(safe-area-inset-right)); bottom: max(14px, env(safe-area-inset-bottom)); display: flex; gap: 10px; align-items: center; z-index: 7; }
.kl-gui .kl-fab { display: flex; align-items: center; gap: 8px; min-height: 56px; padding: 0 20px 0 16px; border-radius: 28px; background: rgba(32, 44, 70, 0.88); color: var(--kl-cool); border: 1px solid rgba(191, 230, 255, 0.32); -webkit-backdrop-filter: blur(12px); backdrop-filter: blur(12px); font-weight: 600; font-size: 16px; box-shadow: 0 8px 26px rgba(0, 0, 0, 0.45); }
.kl-gui .kl-fab[hidden] { display: none; }
.kl-gui .kl-fab.kl-small { width: 56px; padding: 0; justify-content: center; }
.kl-gui .kl-fab[aria-pressed='true'] { background: rgba(191, 230, 255, 0.22); }
.kl-fab svg { width: 24px; height: 24px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; }
.kl-pop { position: fixed; left: 0; top: 0; background: var(--kl-glass); border: 1px solid var(--kl-edge); border-radius: 16px; -webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px); z-index: 8; }
.kl-pop[hidden] { display: none; }
.kl-dot { width: 11px; height: 11px; border-radius: 50%; flex: none; box-shadow: 0 0 8px currentColor; }
.kl-info { width: min(320px, calc(100% - 24px)); padding: 10px 12px; }
.kl-ih { display: flex; gap: 8px; align-items: center; }
.kl-ih input { flex: 1; min-width: 0; font: inherit; font-size: 16px; font-weight: 600; color: var(--kl-ink); background: rgba(255, 255, 255, 0.07); border: 1px solid var(--kl-edge); border-radius: 10px; min-height: 44px; padding: 0 10px; -webkit-user-select: text; user-select: text; }
.kl-gui .kl-ih button { flex: 0 0 44px; padding: 0; color: var(--kl-dim); }
.kl-in { display: flex; align-items: baseline; gap: 6px; margin-top: 6px; }
.kl-in strong { font-size: 26px; font-weight: 600; font-variant-numeric: tabular-nums; }
.kl-in span, .kl-st { color: var(--kl-dim); font-size: 13px; }
.kl-in span { font-size: 14px; }
.kl-sw { display: flex; flex-wrap: wrap; gap: 2px; margin-top: 6px; }
.kl-sw[hidden] { display: none; }
.kl-gui .kl-sw button { width: 40px; padding: 0; display: grid; place-items: center; }
.kl-sw button i { width: 20px; height: 20px; border-radius: 50%; }
.kl-sw button[aria-pressed='true'] i { outline: 2px solid #fff; outline-offset: 3px; }
.kl-later { font-size: 13px; color: var(--kl-dim); border-top: 1px solid var(--kl-edge); margin-top: 8px; padding-top: 6px; opacity: 0.75; }
.kl-split { left: 50%; top: auto; transform: translateX(-50%); bottom: max(14px, env(safe-area-inset-bottom)); width: min(360px, calc(100% - 24px)); padding: 10px 14px 8px; }
.kl-sh { font-size: 14px; color: var(--kl-dim); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.kl-sh b { color: var(--kl-ink); font-weight: 600; }
.kl-two { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 4px; }
.kl-two div { display: grid; }
.kl-two div:last-child { text-align: right; }
.kl-two strong { font-size: 24px; font-weight: 600; font-variant-numeric: tabular-nums; }
.kl-two span { font-size: 13px; color: var(--kl-dim); }
.kl-chips { display: flex; gap: 2px; margin-top: 2px; }
.kl-gui .kl-chips button { flex: 1 1 0; padding: 0 4px; background: rgba(255, 255, 255, 0.06); min-height: 44px; }
.kl-ok { display: flex; gap: 6px; margin-top: 6px; }
.kl-gui .kl-ok button { flex: 1 1 0; background: rgba(255, 255, 255, 0.07); }
.kl-gui .kl-ok button.kl-go { background: rgba(255, 216, 154, 0.16); color: var(--kl-gold); font-weight: 600; }
.kl-gui .kl-ok button.kl-go:disabled { opacity: 0.4; cursor: default; }
.kl-gui .kl-split .kl-ok button.kl-go { background: rgba(191, 230, 255, 0.16); color: var(--kl-cool); }
.kl-chooser { width: min(300px, calc(100% - 24px)); padding: 10px 10px 8px; }
.kl-ct { font-size: 14px; color: var(--kl-dim); padding: 0 4px 6px; }
.kl-rows { display: grid; gap: 4px; max-height: 40vh; overflow-y: auto; }
.kl-gui .kl-row { display: flex; align-items: center; gap: 10px; background: rgba(255, 255, 255, 0.05); text-align: left; padding: 0 12px; }
.kl-row b { flex: 1; font-weight: 600; overflow: hidden; text-overflow: ellipsis; }
.kl-row span:last-child { color: var(--kl-dim); font-variant-numeric: tabular-nums; }
.kl-gui .kl-row[aria-pressed='true'] { background: rgba(255, 216, 154, 0.13); box-shadow: inset 0 0 0 1px rgba(255, 216, 154, 0.5); }
.kl-gui input[type='range'] { -webkit-appearance: none; appearance: none; display: block; width: 100%; height: 30px; margin: 0; background: transparent; }
.kl-gui input[type='range']::-webkit-slider-runnable-track { height: 6px; border-radius: 6px; background: linear-gradient(90deg, var(--a) var(--p), var(--b) var(--p)); }
.kl-gui input[type='range']::-moz-range-track { height: 6px; border-radius: 6px; background: linear-gradient(90deg, var(--a) var(--p), var(--b) var(--p)); }
.kl-gui input[type='range']::-webkit-slider-thumb { -webkit-appearance: none; width: 24px; height: 24px; margin-top: -9px; border-radius: 50%; background: #fff; box-shadow: 0 0 12px rgba(255, 255, 255, 0.6); }
.kl-gui input[type='range']::-moz-range-thumb { width: 24px; height: 24px; border: 0; border-radius: 50%; background: #fff; }
`;

const ICONS = {
  split:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="12" r="3.2"/><circle cx="18.5" cy="6" r="2.5"/><circle cx="18.5" cy="18" r="2.5"/><path d="M9.2 10.6 15.8 7.2M9.2 13.4l6.6 3.4"/></svg>',
  merge:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5.5" cy="6" r="2.5"/><circle cx="5.5" cy="18" r="2.5"/><circle cx="18" cy="12" r="3.2"/><path d="M8.2 7.2 14.8 10.6M8.2 16.8l6.6-3.4"/></svg>',
  info: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v6"/><circle cx="12" cy="7.6" r=".6" fill="currentColor"/></svg>',
} as const;

/** The split card's quick shares. */
const SHARES: readonly (readonly [number, string])[] = [
  [0.25, '¼'],
  [0.5, '½'],
  [0.75, '¾'],
];

/** Popups keep this far inside the screen, and clear of the chip at the top and the buttons below, px. */
const EDGE = 12;
const TOP = 70;
const BOTTOM = 84;
/** The chooser sits this far above (or below) its point, px. */
const CHOOSER_GAP = 44;

const el = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  parent?: HTMLElement,
): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  parent?.append(e);
  return e;
};
const setText = (e: HTMLElement, text: string): void => {
  if (e.textContent !== text) e.textContent = text;
};
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

export function createGroupUi(host: HTMLElement, handlers: GroupUiHandlers): GroupUi {
  const style = el('style');
  style.textContent = CSS;
  document.head.append(style);
  const root = el('div', 'kl-gui', host);

  // Toast.
  const toastBox = el('div', 'kl-toast', root);
  toastBox.setAttribute('role', 'status');
  toastBox.hidden = true;
  const toastTitle = el('b', '', toastBox);
  const toastSub = el('span', '', toastBox);
  const toastBar = el('u', '', el('i', '', toastBox));

  // Floating buttons.
  const fabs = el('div', 'kl-fabs', root);
  const infoButton = el('button', 'kl-fab kl-small', fabs);
  infoButton.type = 'button';
  infoButton.innerHTML = ICONS.info;
  infoButton.setAttribute('aria-label', 'Info about the selected group');
  infoButton.hidden = true;
  const fab = el('button', 'kl-fab', fabs);
  fab.type = 'button';
  fab.hidden = true;
  let fabKind: 'split' | 'merge' | '' = '';
  infoButton.addEventListener('click', () => handlers.info());
  fab.addEventListener('click', () => (fabKind === 'merge' ? handlers.merge() : handlers.split()));

  // Info popup.
  const info = el('div', 'kl-pop kl-info', root);
  info.setAttribute('role', 'dialog');
  info.setAttribute('aria-label', 'Group info');
  info.hidden = true;
  const head = el('div', 'kl-ih', info);
  const infoDot = el('span', 'kl-dot', head);
  const nameInput = el('input', '', head);
  nameInput.maxLength = GROUP_NAME_MAX;
  nameInput.autocomplete = 'off';
  nameInput.spellcheck = false;
  nameInput.enterKeyHint = 'done';
  nameInput.setAttribute('aria-label', 'Group name');
  const closeInfo = el('button', '', head);
  closeInfo.type = 'button';
  closeInfo.textContent = '✕';
  closeInfo.setAttribute('aria-label', 'Close info');
  const countLine = el('div', 'kl-in', info);
  const countText = el('strong', '', countLine);
  el('span', '', countLine).textContent = 'sparks';
  const statusText = el('div', 'kl-st', info);
  const swatches = el('div', 'kl-sw', info);
  swatches.setAttribute('role', 'group');
  swatches.setAttribute('aria-label', 'Colour');
  const swatchButtons: HTMLButtonElement[] = [];
  for (let c = 1; c < GROUP_COLOUR_COUNT; c++) {
    const b = el('button', '', swatches);
    b.type = 'button';
    b.setAttribute('aria-label', GROUP_COLOUR_NAMES[c] ?? `colour ${c}`);
    const dot = el('i', '', b);
    dot.style.background = groupCss(c);
    dot.style.boxShadow = `0 0 8px ${groupCss(c)}`;
    b.addEventListener('click', () => handlers.recolour(c));
    swatchButtons.push(b);
  }
  el('div', 'kl-later', info).textContent =
    "More here later: kinds, light, trust, where they've been.";
  closeInfo.addEventListener('click', () => handlers.infoClose());
  nameInput.addEventListener('change', () => handlers.rename(nameInput.value));
  nameInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') nameInput.blur();
  });

  // Split card.
  const split = el('div', 'kl-pop kl-split', root);
  split.setAttribute('role', 'dialog');
  split.setAttribute('aria-label', 'Split the group');
  split.hidden = true;
  const splitHead = el('div', 'kl-sh', split);
  const splitName = el('b');
  splitHead.append('Split ', splitName);
  const two = el('div', 'kl-two', split);
  const stayBox = el('div', '', two);
  const stayCount = el('strong', '', stayBox);
  const stayLabel = el('span', '', stayBox);
  const offBox = el('div', '', two);
  const offCount = el('strong', '', offBox);
  el('span', '', offBox).textContent = 'split off';
  const slider = el('input', '', split);
  slider.type = 'range';
  slider.min = '0';
  slider.max = '100';
  slider.step = '1';
  slider.setAttribute('aria-label', 'How many split off');
  const chips = el('div', 'kl-chips', split);
  for (const [share, label] of SHARES) {
    const b = el('button', '', chips);
    b.type = 'button';
    b.textContent = label;
    b.addEventListener('click', () => {
      slider.blur();
      handlers.splitShare(share);
    });
  }
  const splitOk = el('div', 'kl-ok', split);
  const splitCancel = el('button', '', splitOk);
  splitCancel.type = 'button';
  splitCancel.textContent = 'Cancel';
  const splitGo = el('button', 'kl-go', splitOk);
  splitGo.type = 'button';
  splitGo.textContent = 'Split';
  let splitShare = 0.5;
  // The slider reads left to right: what stays, then what splits off.
  slider.addEventListener('input', () => handlers.splitShare(1 - Number(slider.value) / 100));
  splitCancel.addEventListener('click', () => handlers.splitCancel());
  splitGo.addEventListener('click', () => handlers.splitGo(splitShare));

  // Chooser.
  const chooser = el('div', 'kl-pop kl-chooser', root);
  chooser.setAttribute('role', 'dialog');
  chooser.setAttribute('aria-label', 'Choose who goes');
  chooser.hidden = true;
  const chooserTitle = el('div', 'kl-ct', chooser);
  const rows = el('div', 'kl-rows', chooser);
  rows.setAttribute('role', 'group');
  rows.setAttribute('aria-label', 'Groups');
  const chooserOk = el('div', 'kl-ok', chooser);
  const chooserCancel = el('button', '', chooserOk);
  chooserCancel.type = 'button';
  chooserCancel.textContent = 'Cancel';
  const chooserGo = el('button', 'kl-go', chooserOk);
  chooserGo.type = 'button';
  const ticked = new Set<number>();
  let chooserVerb = 'Send';
  const syncChooser = (): void => {
    for (const row of rows.querySelectorAll<HTMLButtonElement>('.kl-row')) {
      row.setAttribute('aria-pressed', String(ticked.has(Number(row.dataset['id']))));
    }
    const n = ticked.size;
    chooserGo.disabled = n === 0;
    chooserGo.textContent =
      n === 0 ? 'Choose who goes' : `${chooserVerb} ${n === 1 ? '1 group' : `${n} groups`}`;
  };
  chooserCancel.addEventListener('click', () => handlers.chooseCancel());
  chooserGo.addEventListener('click', () => {
    if (ticked.size > 0) handlers.chooseGo([...ticked]);
  });

  // Its touches are its own: the play gestures on the host never see them.
  const keep = (event: Event): void => event.stopPropagation();
  for (const part of [fabs, info, split, chooser]) {
    for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'wheel']) {
      part.addEventListener(type, keep);
    }
  }

  return {
    toast(title, sub, progress, none, cool = false) {
      toastBox.hidden = false;
      toastBox.classList.toggle('kl-cool', cool);
      setText(toastTitle, title);
      toastTitle.classList.toggle('kl-none', none);
      setText(toastSub, sub);
      toastBar.style.transform = `scaleX(${clamp(progress, 0, 1).toFixed(3)})`;
    },
    hideToast() {
      toastBox.hidden = true;
    },
    buttons(kind, infoOpen) {
      fab.hidden = kind === 'none';
      infoButton.hidden = kind !== 'split';
      infoButton.setAttribute('aria-pressed', String(infoOpen));
      if (kind === 'none' || kind === fabKind) return;
      fabKind = kind;
      fab.innerHTML = `${ICONS[kind]}<span>${kind === 'split' ? 'Split' : 'Merge'}</span>`;
      fab.setAttribute(
        'aria-label',
        kind === 'split' ? 'Split the selected group' : 'Merge the selected groups',
      );
    },
    get splitOpen() {
      return !split.hidden;
    },
    showSplit(view) {
      split.hidden = false;
      splitShare = view.share;
      setText(splitName, view.name);
      setText(stayCount, String(view.stay));
      setText(stayLabel, view.yours ? 'stay with you' : 'stay');
      setText(offCount, String(view.off));
      const a = groupCss(view.colour);
      const b = groupCss(view.newColour);
      stayCount.style.color = a;
      offCount.style.color = b;
      const total = view.stay + view.off;
      const offShare = total > 0 ? view.off / total : view.share;
      slider.style.setProperty('--a', a);
      slider.style.setProperty('--b', b);
      slider.style.setProperty('--p', `${(100 - offShare * 100).toFixed(1)}%`);
      if (document.activeElement !== slider)
        slider.value = String(Math.round(100 - offShare * 100));
    },
    hideSplit() {
      split.hidden = true;
    },
    get infoOpen() {
      return !info.hidden;
    },
    showInfo(view) {
      info.hidden = false;
      const colour = groupCss(view.colour);
      infoDot.style.background = colour;
      infoDot.style.color = colour;
      if (document.activeElement !== nameInput && nameInput.value !== view.name) {
        nameInput.value = view.name;
      }
      setText(countText, view.count);
      setText(statusText, view.status);
      swatches.hidden = view.yours;
      swatchButtons.forEach((b, k) =>
        b.setAttribute('aria-pressed', String(k + 1 === view.colour)),
      );
    },
    hideInfo() {
      if (document.activeElement === nameInput) nameInput.blur();
      info.hidden = true;
    },
    placeInfo(mx, my, gx, gy, r) {
      if (info.hidden) return;
      const w = info.offsetWidth;
      const h = info.offsetHeight;
      const W = window.innerWidth;
      const H = window.innerHeight;
      const bot = H - BOTTOM;
      // Beside the marker if there is room, else beside the group, below it or above it: never over it.
      const tries: [number, number][] = [
        [mx + 24, my - 24],
        [gx - r - 14 - w, my - 24],
        [gx - w / 2, gy + r + 14],
        [gx - w / 2, Math.min(my, gy - r) - 24 - h],
      ];
      for (const t of tries) t[0] = clamp(t[0], EDGE, W - w - EDGE);
      const fits = ([, y]: [number, number]): boolean => y >= TOP && y + h <= bot;
      const clear = ([x, y]: [number, number]): boolean =>
        Math.hypot(gx - clamp(gx, x, x + w), gy - clamp(gy, y, y + h)) > r + 8;
      const at = tries.find((t) => fits(t) && clear(t)) ??
        tries.find(fits) ??
        tries[2] ?? [EDGE, TOP];
      info.style.left = `${Math.round(at[0])}px`;
      info.style.top = `${Math.round(clamp(at[1], TOP, Math.max(TOP, bot - h)))}px`;
    },
    get chooserOpen() {
      return !chooser.hidden;
    },
    showChooser(title, verb, list, initial) {
      chooserVerb = verb;
      setText(chooserTitle, title);
      ticked.clear();
      rows.replaceChildren();
      for (const row of list) {
        const b = el('button', 'kl-row', rows);
        b.type = 'button';
        b.dataset['id'] = String(row.id);
        const dot = el('span', 'kl-dot', b);
        dot.style.background = groupCss(row.colour);
        dot.style.color = groupCss(row.colour);
        el('b', '', b).textContent = row.name;
        el('span', '', b).textContent = String(row.size);
        b.addEventListener('click', () => {
          if (ticked.has(row.id)) ticked.delete(row.id);
          else ticked.add(row.id);
          syncChooser();
        });
        if (initial.includes(row.id)) ticked.add(row.id);
      }
      chooser.hidden = false;
      syncChooser();
    },
    hideChooser() {
      chooser.hidden = true;
    },
    placeChooser(x, y) {
      if (chooser.hidden) return;
      const w = chooser.offsetWidth;
      const h = chooser.offsetHeight;
      const W = window.innerWidth;
      const H = window.innerHeight;
      let top = y - h - CHOOSER_GAP;
      if (top < TOP) top = y + CHOOSER_GAP;
      chooser.style.left = `${Math.round(clamp(x - w / 2, EDGE, W - w - EDGE))}px`;
      chooser.style.top = `${Math.round(clamp(top, TOP, Math.max(TOP, H - h - EDGE)))}px`;
    },
    get chosen() {
      return [...ticked];
    },
    destroy() {
      root.remove();
      style.remove();
    },
  };
}
