/**
 * The glowing rocks' card (PH4.7, CTL-23, DEC-0127, DEC-0128), as approved in mockup UI-021 rev 2:
 * DOM over the canvas in the planet card's place, bottom centre, sharing the groups' controls' base
 * styles, keeping its touches to itself. Play decides what it says (`RockCardView`) and what its
 * buttons do.
 *
 * - "Glowing rocks" and a line under it: "5 rocks · what’s inside shows once they’re mined",
 *   "Your sparks are mining these", "Mined out".
 * - Who goes: one chip per group, in its colour, with how many it would send.
 * - The plan: "All five at once, about 12 to a rock", "Two at a time, about 10 to a rock".
 * - The button: "Mine with 34 sparks", or "Send them too" once some are mining.
 *
 * Also the notice (`createNotice`): a short line, top centre, that fades by itself, as a crystal
 * goes into your stores or is set.
 */
export interface RockCardChoice {
  readonly id: number;
  readonly label: string;
  /** The group's colour, CSS. */
  readonly colour: string;
  readonly pressed: boolean;
  readonly disabled: boolean;
}

export interface RockCardView {
  readonly sub: string;
  /** No rocks left: no choices, no button. */
  readonly done: boolean;
  readonly groups: readonly RockCardChoice[];
  readonly plan: string;
  readonly go: string;
  readonly goDisabled: boolean;
}

export interface RockCardHandlers {
  pick(id: number): void;
  go(): void;
  close(): void;
}

export interface RockCard {
  readonly open: boolean;
  show(view: RockCardView): void;
  hide(): void;
  destroy(): void;
}

const CSS = `
.kl-rc { position: fixed; left: 50%; transform: translateX(-50%); bottom: max(14px, env(safe-area-inset-bottom)); width: min(300px, calc(100% - 24px)); padding: 10px 12px 10px; border-radius: 16px; background: var(--kl-glass); border: 1px solid var(--kl-edge); -webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px); z-index: 8; }
.kl-rc[hidden] { display: none; }
.kl-rc-hd { display: flex; justify-content: space-between; align-items: center; font-weight: 600; font-size: 16px; }
.kl-gui .kl-rc-hd button { flex: 0 0 44px; padding: 0; color: var(--kl-dim); }
.kl-rc-sub { font-size: 13px; color: var(--kl-dim); margin: 0 0 8px; }
.kl-rc-pick { display: flex; flex-wrap: wrap; gap: 4px; }
.kl-rc-pick[hidden] { display: none; }
.kl-gui .kl-rc-pick button { flex: 1 1 40%; min-height: 40px; font-size: 13px; background: rgba(255, 255, 255, 0.06); overflow: hidden; text-overflow: ellipsis; display: flex; align-items: center; justify-content: center; gap: 6px; }
.kl-gui .kl-rc-pick button[aria-pressed='true'] { background: rgba(255, 216, 154, 0.16); color: var(--kl-gold); font-weight: 600; }
.kl-gui .kl-rc-pick button:disabled { opacity: 0.4; cursor: default; }
.kl-rc-pick i { flex: none; width: 9px; height: 9px; border-radius: 50%; }
.kl-rc-plan { margin: 8px 0 0; font-size: 13px; color: var(--kl-dim); text-align: center; }
.kl-rc-plan[hidden] { display: none; }
.kl-gui .kl-rc-go { width: 100%; margin-top: 6px; min-height: 46px; background: rgba(255, 216, 154, 0.2); color: var(--kl-gold); font-weight: 600; }
.kl-gui .kl-rc-go[hidden] { display: none; }
.kl-gui .kl-rc-go:disabled { opacity: 0.45; cursor: default; }
.kl-notice { position: fixed; left: 50%; top: calc(var(--kl-hud-top, max(14px, env(safe-area-inset-top))) + 62px); transform: translateX(-50%); width: max-content; max-width: calc(100vw - 40px); padding: 8px 14px; border-radius: 14px; background: rgba(20, 22, 44, 0.86); border: 1px solid rgba(255, 255, 255, 0.12); font: 14px/1.4 Figtree, system-ui, sans-serif; color: #e9e6f5; text-align: center; pointer-events: none; z-index: 9; opacity: 0; transition: opacity 0.3s; }
.kl-notice.kl-on { opacity: 1; }
@media (prefers-reduced-motion: reduce) { .kl-notice { transition: none; } }
:root[data-motion='less'] .kl-notice { transition: none; }
`;

let styled = 0;
let style: HTMLStyleElement | undefined;
/** Adds the styles once, while anything here is in use. */
function addStyle(): () => void {
  if (styled++ === 0) {
    style = document.createElement('style');
    style.textContent = CSS;
    document.head.append(style);
  }
  return () => {
    if (--styled === 0) style?.remove();
  };
}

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

export function createRockCard(host: HTMLElement, handlers: RockCardHandlers): RockCard {
  const unstyle = addStyle();
  const root = el('div', 'kl-gui', host);
  const card = el('div', 'kl-rc', root);
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', 'Glowing rocks');
  card.hidden = true;
  const head = el('div', 'kl-rc-hd', card);
  el('span', '', head).textContent = 'Glowing rocks';
  const close = el('button', '', head);
  close.type = 'button';
  close.textContent = '✕';
  close.setAttribute('aria-label', 'Close');
  close.addEventListener('click', () => handlers.close());
  const sub = el('p', 'kl-rc-sub', card);
  const pick = el('div', 'kl-rc-pick', card);
  pick.setAttribute('role', 'group');
  pick.setAttribute('aria-label', 'Who goes');
  const plan = el('p', 'kl-rc-plan', card);
  const go = el('button', 'kl-rc-go', card);
  go.type = 'button';
  go.addEventListener('click', () => handlers.go());

  const keep = (event: Event): void => event.stopPropagation();
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'wheel']) {
    card.addEventListener(type, keep);
  }

  return {
    get open() {
      return !card.hidden;
    },
    show(view) {
      card.hidden = false;
      setText(sub, view.sub);
      pick.hidden = view.done;
      plan.hidden = view.done;
      go.hidden = view.done;
      const key = view.groups.map((g) => `${g.id}:${g.label}:${g.colour}`).join('|');
      if (pick.dataset['key'] !== key) {
        pick.dataset['key'] = key;
        pick.replaceChildren();
        for (const g of view.groups) {
          const b = el('button', '', pick);
          b.type = 'button';
          b.dataset['id'] = String(g.id);
          const dot = el('i', '', b);
          dot.style.background = g.colour;
          el('span', '', b).textContent = g.label;
          b.addEventListener('click', () => handlers.pick(g.id));
        }
      }
      for (const b of pick.querySelectorAll('button')) {
        const g = view.groups.find((c) => c.id === Number(b.dataset['id']));
        b.setAttribute('aria-pressed', String(!!g?.pressed));
        b.disabled = !!g?.disabled;
      }
      setText(plan, view.plan);
      setText(go, view.go);
      go.disabled = view.goDisabled;
    },
    hide() {
      card.hidden = true;
    },
    destroy() {
      root.remove();
      unstyle();
    },
  };
}

export interface Notice {
  show(text: string): void;
  destroy(): void;
}

/** A short line, top centre, that fades by itself after `ms`. */
export function createNotice(host: HTMLElement, ms = 2400): Notice {
  const unstyle = addStyle();
  // Inside the controls' root, so it sits under the HUD wherever that is (debug moves it down).
  const root = el('div', 'kl-gui', host);
  const box = el('div', 'kl-notice', root);
  box.setAttribute('role', 'status');
  let timer = 0;
  return {
    show(text) {
      box.textContent = text;
      box.classList.add('kl-on');
      window.clearTimeout(timer);
      timer = window.setTimeout(() => box.classList.remove('kl-on'), ms);
    },
    destroy() {
      window.clearTimeout(timer);
      root.remove();
      unstyle();
    },
  };
}
