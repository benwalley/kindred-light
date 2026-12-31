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
 * - On home, the crystal row (PH4.7, DEC-0128, mockup UI-021 rev 2): "Crystals", the gems set in it
 *   and "Set one · n"; that opens your stores in place of putting on and taking off: pick one, read
 *   what it does and the warning, and "Set Speed into Home".
 * - On a Gloom planet (PH5.4, GLM-10, mockup UI-026 rev 3), in place of putting on: whose sparks
 *   attack (in Send), how many (slider and ¼ ½ ¾ All), "Attack with n", a small note, and "Pull
 *   Vega back" for each group fighting there. Never how strong the Gloom is (DEC-0146).
 * - On a freed planet whose Held live (GLM-41, UI-026 rev 3): Take it (in warning colour), Leave
 *   them (until a choice is made) and Give them light, which opens how much light: a slider in
 *   tens, ¼ ½ ¾ All, "Give n light" and Back.
 */
import { crystalLook, crystalWhere, gemSvg } from './crystal-look';

/** The crystal row and your stores, on a planet you hold (PH4.7). */
export interface PlanetCardCrystals {
  /** The kinds set in it, in the order set. */
  readonly set: readonly number[];
  /** Your stores, oldest first. */
  readonly stores: readonly { readonly kind: number; readonly ring: number }[];
  /** The stores are open in place of putting on and taking off. */
  readonly choosing: boolean;
  /** The crystal picked in the stores, or -1. */
  readonly chosen: number;
}
export interface PlanetCardChoice {
  readonly id: number;
  readonly label: string;
  /** A colour dot before the label, CSS; none if unset. */
  readonly colour?: string;
  /** Greyed out. */
  readonly disabled?: boolean;
}

/** Attacking a Gloom planet (PH5.4, GLM-10). */
export interface PlanetCardAttack {
  /** In Send: whose sparks attack, and which is chosen; else empty. */
  readonly from: readonly PlanetCardChoice[];
  readonly fromId: number;
  /** How many at most (0: none can go), and how many now. */
  readonly max: number;
  readonly n: number;
  /** Under the button, or in its place with none to go. */
  readonly note: string;
  /** Groups fighting there, each with "Pull <name> back". */
  readonly back: readonly PlanetCardChoice[];
}

/** A freed planet's Held (PH5.4, GLM-41). */
export interface PlanetCardHeld {
  /** Leave them is offered (until a choice is made). */
  readonly leave: boolean;
  /** Give them light is open: how much light at most (under 10: none to give) and now. */
  readonly giving: { readonly max: number; readonly n: number } | undefined;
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
  /** The crystal row, on a planet you hold; else undefined. */
  readonly crystals?: PlanetCardCrystals;
  /** On a Gloom planet, attacking in place of putting on (PH5.4). */
  readonly attack?: PlanetCardAttack;
  /** On a freed planet whose Held live, their choices in place of putting on (PH5.4). */
  readonly held?: PlanetCardHeld;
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
  /** "Set one" or "Back": opens or closes your stores. */
  choose(): void;
  /** A crystal in your stores picked (or picked again, to unpick). */
  pickCrystal(index: number): void;
  /** "Set X into Home". */
  setCrystal(): void;
  /** Attacking (PH5.4): whose sparks, how many, ¼ ½ ¾ All, the button, and Pull back. */
  attackFrom(id: number): void;
  attackCount(n: number): void;
  attackQuick(share: number): void;
  attack(): void;
  pullBack(id: number): void;
  /** The Held (PH5.4): Take it, Leave them, Give them light (open or Back), how much, Give. */
  take(): void;
  leave(): void;
  giving(open: boolean): void;
  giveCount(n: number): void;
  giveQuick(share: number): void;
  give(): void;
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
.kl-gui .kl-pc-go[hidden] { display: none; }
.kl-pc-note { margin: 6px 0 0; font-size: 12px; color: var(--kl-dim); }
.kl-pc-note:empty { display: none; }
.kl-pc-crow { display: flex; align-items: center; gap: 8px; margin: 0 0 8px; padding: 4px 4px 4px 10px; border-radius: 12px; background: rgba(255, 255, 255, 0.05); }
.kl-pc-crow[hidden], .kl-pc-sparks[hidden], .kl-pc-stores[hidden] { display: none; }
.kl-pc-crow .kl-pc-cl { font-size: 13px; color: var(--kl-dim); }
.kl-pc-gems { flex: 1; display: flex; gap: 2px; align-items: center; font-size: 13px; color: var(--kl-dim); min-width: 0; overflow: hidden; }
.kl-gui .kl-pc-crow button { min-height: 38px; font-size: 14px; background: rgba(255, 216, 154, 0.14); color: var(--kl-gold); font-weight: 600; }
.kl-gui .kl-pc-crow button:disabled { opacity: 0.45; cursor: default; }
.kl-gem { flex: none; display: block; }
.kl-pc-list { display: flex; flex-direction: column; gap: 3px; margin: 4px 0; max-height: 40vh; overflow-y: auto; }
.kl-gui .kl-pc-list button { display: flex; align-items: center; gap: 10px; text-align: left; min-height: 48px; background: rgba(255, 255, 255, 0.05); white-space: normal; }
.kl-gui .kl-pc-list button[aria-pressed='true'] { background: rgba(255, 216, 154, 0.16); color: var(--kl-gold); font-weight: 600; }
.kl-pc-list span { display: flex; flex-direction: column; }
.kl-pc-list small { color: var(--kl-dim); font-size: 13px; font-weight: 400; }
.kl-pc-what { margin: 6px 0 0; font-size: 13px; }
.kl-pc-warn { margin: 4px 0 0; font-size: 12px; color: #ffb59e; }
.kl-pc-what:empty, .kl-pc-warn:empty, .kl-pc-empty:empty { display: none; }
.kl-pc-empty { margin: 4px 0; font-size: 13px; color: var(--kl-dim); }
.kl-pc-attack[hidden], .kl-pc-held[hidden], .kl-pc-opts[hidden], .kl-pc-give[hidden], .kl-pc-acnt[hidden] { display: none; }
.kl-pc-pick i { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 6px; vertical-align: 1px; }
.kl-gui .kl-pc-pick button:disabled { opacity: 0.4; cursor: default; }
.kl-gui .kl-pc-dark { width: 100%; margin-top: 8px; min-height: 46px; background: rgba(169, 139, 255, 0.18); color: #dccfff; font-weight: 600; }
.kl-pc-opts { display: flex; flex-direction: column; gap: 4px; margin: 4px 0; }
.kl-gui .kl-pc-opts button { display: flex; flex-direction: column; align-items: flex-start; text-align: left; min-height: 52px; padding: 6px 12px; background: rgba(255, 255, 255, 0.05); white-space: normal; }
.kl-gui .kl-pc-opts button[hidden] { display: none; }
.kl-pc-opts small { color: var(--kl-dim); font-size: 13px; font-weight: 400; }
.kl-pc-opts .kl-pc-bad { color: #ffb59e; }
.kl-pc-small { margin: 8px 0 0; font-size: 13px; line-height: 1.45; color: var(--kl-dim); }
.kl-pc-small:empty { display: none; }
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
  // The crystal row and your stores (PH4.7).
  const crow = el('div', 'kl-pc-crow', card);
  el('span', 'kl-pc-cl', crow).textContent = 'Crystals';
  const gems = el('span', 'kl-pc-gems', crow);
  const chooseButton = button(crow, '', () => handlers.choose());
  const stores = el('div', 'kl-pc-stores', card);
  const storeList = el('div', 'kl-pc-list', stores);
  storeList.setAttribute('role', 'group');
  storeList.setAttribute('aria-label', 'Your stores');
  const storesEmpty = el('p', 'kl-pc-empty', stores);
  const what = el('p', 'kl-pc-what', stores);
  const warn = el('p', 'kl-pc-warn', stores);
  const setButton = button(stores, '', () => handlers.setCrystal());
  setButton.className = 'kl-pc-go';
  // Putting sparks on and taking them off, hidden while the stores are open.
  const sparks = el('div', 'kl-pc-sparks', card);
  const need = el('div', 'kl-pc-need', sparks);
  el('span', '', need).textContent = 'To take it';
  const needCount = el('b', '', need);
  const tabs = el('div', 'kl-pc-tabs', sparks);
  tabs.setAttribute('role', 'group');
  tabs.setAttribute('aria-label', 'Which way');
  const onTab = button(tabs, 'Put on', () => handlers.dir('on'));
  const offTab = button(tabs, 'Take off', () => handlers.dir('off'));
  const from = el('div', 'kl-pc-pick', sparks);
  from.setAttribute('role', 'group');
  from.setAttribute('aria-label', 'Whose sparks go on');
  const cnt = el('div', 'kl-pc-cnt', sparks);
  const slider = el('input', '', cnt);
  slider.type = 'range';
  slider.min = '1';
  slider.step = '1';
  slider.setAttribute('aria-label', 'How many');
  const out = el('output', '', cnt);
  slider.addEventListener('input', () => handlers.count(Number(slider.value)));
  const quick = el('div', 'kl-pc-quick', sparks);
  for (const [share, label] of QUICK) button(quick, label, () => handlers.quick(share));
  const dest = el('div', 'kl-pc-pick', sparks);
  dest.setAttribute('role', 'group');
  dest.setAttribute('aria-label', 'Where they go');
  const go = button(sparks, '', () => handlers.go());
  go.className = 'kl-pc-go';
  const note = el('p', 'kl-pc-note', sparks);
  // Attacking a Gloom planet (PH5.4), in place of putting on.
  const attack = el('div', 'kl-pc-attack', card);
  const attackFrom = el('div', 'kl-pc-pick', attack);
  attackFrom.setAttribute('role', 'group');
  attackFrom.setAttribute('aria-label', 'Whose sparks attack');
  const attackCnt = el('div', 'kl-pc-acnt', attack);
  const aRow = el('div', 'kl-pc-cnt', attackCnt);
  const aSlider = el('input', '', aRow);
  aSlider.type = 'range';
  aSlider.min = '1';
  aSlider.step = '1';
  aSlider.setAttribute('aria-label', 'How many attack');
  const aOut = el('output', '', aRow);
  aSlider.addEventListener('input', () => handlers.attackCount(Number(aSlider.value)));
  const aQuick = el('div', 'kl-pc-quick', attackCnt);
  for (const [share, label] of QUICK) button(aQuick, label, () => handlers.attackQuick(share));
  const attackGo = button(attackCnt, '', () => handlers.attack());
  attackGo.className = 'kl-pc-go';
  const attackNote = el('p', 'kl-pc-small', attack);
  const backs = el('div', '', attack);
  // The Held (PH5.4), in place of putting on.
  const held = el('div', 'kl-pc-held', card);
  const opts = el('div', 'kl-pc-opts', held);
  const option = (
    label: string,
    says: string,
    onClick: () => void,
    bad = false,
  ): HTMLButtonElement => {
    const b = button(opts, '', onClick);
    el('b', '', b).textContent = label;
    el('small', bad ? 'kl-pc-bad' : '', b).textContent = says;
    return b;
  };
  option(
    'Take it',
    'Destroy them. The planet is yours and some join you, Bound. Their kin will remember.',
    () => handlers.take(),
    true,
  );
  const leaveOption = option(
    'Leave them',
    'They stay free and dim. The Gloom may come back for them.',
    () => handlers.leave(),
  );
  option(
    'Give them light',
    'They brighten with what you give. They may trust you, a little or a lot, or turn on you.',
    () => handlers.giving(true),
  );
  const give = el('div', 'kl-pc-give', held);
  const giveCnt = el('div', 'kl-pc-acnt', give);
  const gRow = el('div', 'kl-pc-cnt', giveCnt);
  const gSlider = el('input', '', gRow);
  gSlider.type = 'range';
  gSlider.min = '10';
  gSlider.step = '10';
  gSlider.setAttribute('aria-label', 'How much light');
  const gOut = el('output', '', gRow);
  gSlider.addEventListener('input', () => handlers.giveCount(Number(gSlider.value)));
  const gQuick = el('div', 'kl-pc-quick', giveCnt);
  for (const [share, label] of QUICK) button(gQuick, label, () => handlers.giveQuick(share));
  const giveGo = button(giveCnt, '', () => handlers.give());
  giveGo.className = 'kl-pc-go';
  const giveNone = el('p', 'kl-pc-small', give);
  const giveBack = button(give, 'Back', () => handlers.giving(false));
  giveBack.className = 'kl-pc-dark';
  const giveNote = el('p', 'kl-pc-small', give);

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
        b.disabled = !!c.disabled;
        if (c.colour) {
          const dot = document.createElement('i');
          dot.style.background = c.colour;
          b.prepend(dot);
        }
      }
    }
    for (const b of parent.querySelectorAll('button')) {
      b.setAttribute('aria-pressed', String(Number(b.dataset['id']) === chosen && !b.disabled));
    }
  };
  /** A slider's fill, as the game's sliders draw it. */
  const fill = (input: HTMLInputElement, n: number, lo: number, hi: number): void => {
    input.style.setProperty('--p', `${(((n - lo) / Math.max(1, hi - lo)) * 100).toFixed(1)}%`);
  };
  const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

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
      const c = view.crystals;
      crow.hidden = !c;
      stores.hidden = !c?.choosing;
      const a = view.attack;
      const h = view.held;
      sparks.hidden = !!c?.choosing || !!a || !!h;
      attack.hidden = !a;
      if (a) {
        picks(attackFrom, a.from, a.fromId, (id) => handlers.attackFrom(id));
        attackCnt.hidden = a.max < 1;
        const most = Math.max(1, a.max);
        aSlider.max = String(most);
        aSlider.value = String(a.n);
        aSlider.disabled = a.max <= 1;
        fill(aSlider, a.n, 1, most);
        setText(aOut, plural(a.n, 'spark', 'sparks'));
        setText(attackGo, `Attack with ${a.n}`);
        setText(attackNote, a.note);
        const backKey = a.back.map((g) => `${g.id}:${g.label}`).join('|');
        if (backs.dataset['key'] !== backKey) {
          backs.dataset['key'] = backKey;
          backs.replaceChildren();
          for (const g of a.back) {
            const b = button(backs, g.label, () => handlers.pullBack(g.id));
            b.className = 'kl-pc-dark';
          }
        }
      }
      held.hidden = !h;
      if (h) {
        opts.hidden = !!h.giving;
        leaveOption.hidden = !h.leave;
        give.hidden = !h.giving;
        if (h.giving) {
          const { max: most, n } = h.giving;
          const can = most >= 10;
          giveCnt.hidden = !can;
          gSlider.max = String(Math.max(10, most));
          gSlider.value = String(n);
          gSlider.disabled = most <= 10;
          fill(gSlider, n, 10, Math.max(10, most));
          setText(gOut, `${n} light`);
          setText(giveGo, `Give ${n} light`);
          setText(
            giveNone,
            can ? '' : 'Bring a group to orbit them first: light is given from your sparks nearby.',
          );
          setText(
            giveNote,
            can
              ? 'From your sparks orbiting them, the fullest first: they dim by what they give.'
              : '',
          );
        }
      }
      if (c) {
        const gemKey = c.set.join(',');
        if (gems.dataset['key'] !== gemKey) {
          gems.dataset['key'] = gemKey;
          if (c.set.length === 0) gems.textContent = 'none set yet';
          else gems.innerHTML = c.set.map((k) => gemSvg(k, 16)).join('');
          gems.setAttribute(
            'aria-label',
            c.set.length === 0 ? 'none set yet' : c.set.map((k) => crystalLook(k).name).join(', '),
          );
        }
        setText(chooseButton, c.choosing ? 'Back' : `Set one · ${c.stores.length}`);
        chooseButton.disabled = !c.choosing && c.stores.length === 0;
        const listKey = c.stores.map((s) => `${s.kind}:${s.ring}`).join('|');
        if (storeList.dataset['key'] !== listKey) {
          storeList.dataset['key'] = listKey;
          storeList.replaceChildren();
          c.stores.forEach((s, i) => {
            const b = button(storeList, '', () => handlers.pickCrystal(i));
            b.dataset['i'] = String(i);
            b.innerHTML = `${gemSvg(s.kind, 22)}<span>${crystalLook(s.kind).name}<small>${crystalWhere(s.kind, s.ring)}</small></span>`;
          });
        }
        for (const b of storeList.querySelectorAll('button')) {
          b.setAttribute('aria-pressed', String(Number(b.dataset['i']) === c.chosen));
        }
        setText(
          storesEmpty,
          c.stores.length === 0
            ? 'Your stores are empty. Mine glowing rocks to find crystals.'
            : '',
        );
        const picked = c.stores[c.chosen];
        setText(what, picked ? crystalLook(picked.kind).says : '');
        setText(
          warn,
          picked ? 'For good: it can’t be moved again, and it’s lost if Home is taken.' : '',
        );
        setButton.hidden = !picked;
        setText(setButton, picked ? `Set ${crystalLook(picked.kind).name} into Home` : '');
      }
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
