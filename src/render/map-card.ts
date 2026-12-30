/**
 * The map's card and Back to you (PH4.6, INF-07, mockup UI-020 rev 2, DEC-0125): DOM over the
 * canvas, sharing the groups' controls' base styles (group-ui.ts), keeping its touches to itself.
 *
 * - **The card**: tap a mark on the map for it, in one place, bottom centre, like the planet card
 *   (DEC-0121): a dot in its colour, a title, a line in words (no numbers in play, INF-02) and
 *   up to two buttons. Play decides what it says (`MapCardView`) and what the buttons do.
 * - **Back to you**: a pill in the top right while on the map, where the chip is in play; it
 *   flies the camera back to the leader of the group you fly.
 */
export interface MapCardAction {
  readonly id: string;
  readonly label: string;
  /** The main action, in gold; the other is plain. */
  readonly main: boolean;
}

export interface MapCardView {
  readonly title: string;
  readonly line: string;
  /** Its dot's colour, CSS. */
  readonly colour: string;
  readonly actions: readonly MapCardAction[];
}

export interface MapCardHandlers {
  act(id: string): void;
  close(): void;
  back(): void;
}

export interface MapCard {
  readonly open: boolean;
  show(view: MapCardView): void;
  hide(): void;
  /** Shows or hides Back to you. */
  setBack(on: boolean): void;
  destroy(): void;
}

const CSS = `
.kl-mc { position: fixed; left: 50%; transform: translateX(-50%); bottom: max(14px, env(safe-area-inset-bottom)); width: min(320px, calc(100% - 24px)); padding: 10px 12px 10px 14px; border-radius: 16px; background: var(--kl-glass); border: 1px solid var(--kl-edge); -webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px); z-index: 8; }
.kl-mc[hidden] { display: none; }
.kl-mc-hd { display: flex; justify-content: space-between; align-items: center; gap: 8px; font-weight: 600; font-size: 16px; }
.kl-mc-hd span { display: flex; align-items: center; gap: 8px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.kl-mc-hd i { width: 12px; height: 12px; border-radius: 50%; flex: none; }
.kl-gui .kl-mc-hd button { flex: 0 0 40px; min-height: 40px; padding: 0; color: var(--kl-dim); }
.kl-mc p { margin: 2px 0 8px; font-size: 14px; color: var(--kl-dim); }
.kl-mc-acts { display: flex; gap: 6px; }
.kl-mc-acts:empty { display: none; }
.kl-gui .kl-mc-acts button { flex: 1 1 0; background: rgba(255, 255, 255, 0.07); }
.kl-gui .kl-mc-acts button.kl-main { background: rgba(255, 216, 154, 0.14); color: var(--kl-gold); font-weight: 600; }
.kl-gui .kl-back { position: fixed; top: max(12px, env(safe-area-inset-top)); right: max(12px, env(safe-area-inset-right)); padding: 0 16px; border-radius: 22px; font-size: 14px; background: var(--kl-glass); border: 1px solid var(--kl-edge); -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px); z-index: 7; }
.kl-gui .kl-back[hidden] { display: none; }
`;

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

export function createMapCard(host: HTMLElement, handlers: MapCardHandlers): MapCard {
  const style = el('style');
  style.textContent = CSS;
  document.head.append(style);
  const root = el('div', 'kl-gui', host);
  const card = el('div', 'kl-mc', root);
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', 'On the map');
  card.hidden = true;
  const head = el('div', 'kl-mc-hd', card);
  const name = el('span', '', head);
  const dot = el('i', '', name);
  const title = el('b', '', name);
  const close = el('button', '', head);
  close.type = 'button';
  close.textContent = '✕';
  close.setAttribute('aria-label', 'Close');
  close.addEventListener('click', () => handlers.close());
  const line = el('p', '', card);
  const acts = el('div', 'kl-mc-acts', card);
  const back = el('button', 'kl-back', root);
  back.type = 'button';
  back.textContent = 'Back to you';
  back.hidden = true;
  back.addEventListener('click', () => handlers.back());

  // Its touches are its own: using it never steers, pans or sends anyone.
  const keep = (event: Event): void => event.stopPropagation();
  for (const target of [card, back]) {
    for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'wheel']) {
      target.addEventListener(type, keep);
    }
  }

  return {
    get open() {
      return !card.hidden;
    },
    show(view) {
      card.hidden = false;
      title.textContent = view.title;
      line.textContent = view.line;
      dot.style.background = view.colour;
      dot.style.boxShadow = `0 0 8px ${view.colour}`;
      const key = view.actions.map((a) => `${a.id}:${a.label}:${a.main}`).join('|');
      if (acts.dataset['key'] !== key) {
        acts.dataset['key'] = key;
        acts.replaceChildren();
        for (const a of view.actions) {
          const b = el('button', a.main ? 'kl-main' : '', acts);
          b.type = 'button';
          b.textContent = a.label;
          b.dataset['act'] = a.id;
          b.addEventListener('click', () => handlers.act(a.id));
        }
      }
    },
    hide() {
      card.hidden = true;
    },
    setBack(on) {
      if (back.hidden === !on) return;
      back.hidden = !on;
    },
    destroy() {
      root.remove();
      style.remove();
    },
  };
}
