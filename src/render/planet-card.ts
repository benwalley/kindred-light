/**
 * The planet card (CTL-23, DEC-0119, DEC-0121), as approved in mockup UI-019 rev 7: DOM over the
 * canvas, like the groups' controls (group-ui.ts, whose base styles it shares), keeping its
 * touches to itself. It stays in one place, bottom centre, whatever the planet does (it may cover
 * it). Play decides what it says (`PlanetCardView`) and what its buttons do.
 *
 * - A title and a line under it: "An empty planet · Put sparks on it to make it yours", "Settling…",
 *   "Home · 6 on it · holds 20 · buds one every 10 s".
 * - On an empty planet, how many sparks it takes to take it.
 * - **Put on** / **Take off**; in Send, for Put on, whose sparks go (the selected group first).
 * - How many: a slider and ¼, ½, ¾, All.
 * - For Take off, where they go: **Join** a group orbiting there, or **New group**.
 * - The button: "Settle it with 1 spark", "Put 3 on · 2 more needed", "Put 3 on", "Take 4 off".
 */
export interface PlanetCardChoice {
  readonly id: number;
  readonly label: string;
}

export interface PlanetCardView {
  readonly title: string;
  readonly sub: string;
  /** How many sparks it takes to take it, shown on an empty planet; else undefined. */
  readonly need: number | undefined;
  readonly dir: 'on' | 'off';
  /** Take off is greyed out with nothing on the planet. */
  readonly offDisabled: boolean;
  /** In Send, for Put on: whose sparks go, and which is chosen; else empty. */
  readonly from: readonly PlanetCardChoice[];
  readonly fromId: number;
  /** How many at most, and how many now. */
  readonly max: number;
  readonly n: number;
  /** For Take off: where they go (groups to join, then New group, id -1); else empty. */
  readonly dest: readonly PlanetCardChoice[];
  readonly destId: number;
  readonly go: string;
  readonly goDisabled: boolean;
  readonly note: string;
}

export interface PlanetCardHandlers {
  dir(dir: 'on' | 'off'): void;
  from(id: number): void;
  count(n: number): void;
  /** ¼, ½, ¾ or All: a share of the most. */
  quick(share: number): void;
  dest(id: number): void;
  go(): void;
  close(): void;
}

export interface PlanetCard {
  readonly open: boolean;
  show(view: PlanetCardView): void;
  hide(): void;
  destroy(): void;
}

const CSS = `
.kl-pc { position: fixed; left: 50%; transform: translateX(-50%); bottom: max(14px, env(safe-area-inset-bottom)); width: min(300px, calc(100% - 24px)); padding: 10px 12px 10px; border-radius: 16px; background: var(--kl-glass); border: 1px solid var(--kl-edge); -webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px); z-index: 8; }
.kl-pc[hidden] { display: none; }
.kl-pc-hd { display: flex; justify-content: space-between; align-items: center; font-weight: 600; font-size: 16px; }
.kl-gui .kl-pc-hd button { flex: 0 0 44px; padding: 0; color: var(--kl-dim); }
.kl-pc-sub { font-size: 13px; color: var(--kl-dim); margin: 0 0 8px; }
.kl-pc-need { display: flex; justify-content: space-between; align-items: baseline; margin: 0 0 8px; padding: 6px 10px; border-radius: 10px; background: rgba(255, 216, 154, 0.1); font-size: 13px; color: var(--kl-dim); }
.kl-pc-need[hidden] { display: none; }
.kl-pc-need b { color: var(--kl-gold); font-size: 15px; }
.kl-pc-tabs { display: grid; grid-template-columns: 1fr 1fr; background: rgba(255, 255, 255, 0.06); border-radius: 10px; padding: 3px; gap: 3px; }
.kl-gui .kl-pc-tabs button { min-height: 38px; font-size: 14px; }
.kl-gui .kl-pc-tabs button:disabled { opacity: 0.4; cursor: default; }
.kl-gui .kl-pc-tabs button[aria-pressed='true'], .kl-gui .kl-pc-pick button[aria-pressed='true'] { background: rgba(255, 216, 154, 0.16); color: var(--kl-gold); font-weight: 600; }
.kl-pc-pick { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 6px; }
.kl-pc-pick[hidden] { display: none; }
.kl-gui .kl-pc-pick button { flex: 1 1 40%; min-height: 38px; font-size: 13px; background: rgba(255, 255, 255, 0.06); overflow: hidden; text-overflow: ellipsis; }
.kl-pc-cnt { display: grid; grid-template-columns: minmax(0, 1fr) 5.4em; align-items: center; gap: 8px; margin-top: 6px; }
.kl-pc-cnt output { font-size: 14px; text-align: right; font-variant-numeric: tabular-nums; }
.kl-pc .kl-pc-cnt input[type='range'] { --a: var(--kl-gold); --b: rgba(255, 255, 255, 0.15); }
.kl-pc-quick { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; }
.kl-gui .kl-pc-quick button { min-height: 38px; font-size: 14px; background: rgba(255, 255, 255, 0.06); }
.kl-gui .kl-pc-go { width: 100%; margin-top: 8px; min-height: 46px; background: rgba(255, 216, 154, 0.2); color: var(--kl-gold); font-weight: 600; }
.kl-gui .kl-pc-go:disabled { opacity: 0.45; cursor: default; }
.kl-pc-note { margin: 6px 0 0; font-size: 12px; color: var(--kl-dim); }
.kl-pc-note:empty { display: none; }
`;

const QUICK: readonly (readonly [number, string])[] = [
  [0.25, '¼'],
  [0.5, '½'],
  [0.75, '¾'],
  [1, 'All'],
];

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
const button = (parent: HTMLElement, label: string, onClick: () => void): HTMLButtonElement => {
  const b = el('button', '', parent);
  b.type = 'button';
  b.textContent = label;
  b.addEventListener('click', onClick);
  return b;
};

export function createPlanetCard(host: HTMLElement, handlers: PlanetCardHandlers): PlanetCard {
  const style = el('style');
  style.textContent = CSS;
  document.head.append(style);
  const root = el('div', 'kl-gui', host);
  const card = el('div', 'kl-pc', root);
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', 'Planet');
  card.hidden = true;
  const head = el('div', 'kl-pc-hd', card);
  const title = el('span', '', head);
  const close = button(head, '✕', () => handlers.close());
  close.setAttribute('aria-label', 'Close');
  const sub = el('p', 'kl-pc-sub', card);
  const need = el('div', 'kl-pc-need', card);
  el('span', '', need).textContent = 'To take it';
  const needCount = el('b', '', need);
  const tabs = el('div', 'kl-pc-tabs', card);
  tabs.setAttribute('role', 'group');
  tabs.setAttribute('aria-label', 'Which way');
  const onTab = button(tabs, 'Put on', () => handlers.dir('on'));
  const offTab = button(tabs, 'Take off', () => handlers.dir('off'));
  const from = el('div', 'kl-pc-pick', card);
  from.setAttribute('role', 'group');
  from.setAttribute('aria-label', 'Whose sparks go on');
  const cnt = el('div', 'kl-pc-cnt', card);
  const slider = el('input', '', cnt);
  slider.type = 'range';
  slider.min = '1';
  slider.step = '1';
  slider.setAttribute('aria-label', 'How many');
  const out = el('output', '', cnt);
  slider.addEventListener('input', () => handlers.count(Number(slider.value)));
  const quick = el('div', 'kl-pc-quick', card);
  for (const [share, label] of QUICK) button(quick, label, () => handlers.quick(share));
  const dest = el('div', 'kl-pc-pick', card);
  dest.setAttribute('role', 'group');
  dest.setAttribute('aria-label', 'Where they go');
  const go = button(card, '', () => handlers.go());
  go.className = 'kl-pc-go';
  const note = el('p', 'kl-pc-note', card);

  // Its touches are its own: using it never steers, pans or sends anyone.
  const keep = (event: Event): void => event.stopPropagation();
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'wheel']) {
    card.addEventListener(type, keep);
  }

  /** Fills `parent` with one button per choice, rebuilt only when the choices change. */
  const picks = (
    parent: HTMLElement,
    choices: readonly PlanetCardChoice[],
    chosen: number,
    onPick: (id: number) => void,
  ): void => {
    parent.hidden = choices.length === 0;
    const key = choices.map((c) => `${c.id}:${c.label}`).join('|');
    if (parent.dataset['key'] !== key) {
      parent.dataset['key'] = key;
      parent.replaceChildren();
      for (const c of choices) {
        const b = button(parent, c.label, () => onPick(c.id));
        b.dataset['id'] = String(c.id);
      }
    }
    for (const b of parent.querySelectorAll('button')) {
      b.setAttribute('aria-pressed', String(Number(b.dataset['id']) === chosen));
    }
  };

  return {
    get open() {
      return !card.hidden;
    },
    show(view) {
      card.hidden = false;
      setText(title, view.title);
      setText(sub, view.sub);
      need.hidden = view.need === undefined;
      if (view.need !== undefined) {
        setText(needCount, `${view.need} ${view.need === 1 ? 'spark' : 'sparks'}`);
      }
      onTab.setAttribute('aria-pressed', String(view.dir === 'on'));
      offTab.setAttribute('aria-pressed', String(view.dir === 'off'));
      offTab.disabled = view.offDisabled;
      picks(from, view.from, view.fromId, (id) => handlers.from(id));
      const max = Math.max(1, view.max);
      slider.max = String(max);
      slider.value = String(view.n);
      slider.disabled = view.max <= 1;
      slider.style.setProperty(
        '--p',
        `${(((view.n - 1) / Math.max(1, max - 1)) * 100).toFixed(1)}%`,
      );
      setText(out, `${view.n} ${view.n === 1 ? 'spark' : 'sparks'}`);
      picks(dest, view.dest, view.destId, (id) => handlers.dest(id));
      setText(go, view.go);
      go.disabled = view.goDisabled;
      setText(note, view.note);
    },
    hide() {
      card.hidden = true;
    },
    destroy() {
      root.remove();
      style.remove();
    },
  };
}
