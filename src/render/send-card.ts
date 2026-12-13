/**
 * The how-many card (PH1.12, DEC-0067), as approved in mockup UI-006 rev 2: a small glass card
 * just above the bottom edge, opened by tapping a group in Send. It shows how many of the group
 * would go, a slider and None, ¼, ½, ¾, All. While it is open a tap on space sends that many;
 * without it a tap sends everyone. It remembers the share last set (it starts at
 * `group.cardStart`).
 *
 * It lives in the DOM over the canvas, like the HUD, and keeps its touches to itself, so using
 * it never pans the camera or sends anyone. Placeholder look from the mockups until the style
 * tests (PH3).
 */
export interface SendCard {
  readonly open: boolean;
  /** The share of the group it would send, 0 to 1. */
  readonly share: number;
  /** Opens the card for a group of `size` sparks it can send. */
  show(size: number): void;
  hide(): void;
  /** Keeps the count right as the group changes size. */
  update(size: number): void;
  /** How many of `size` the card would send. */
  count(size: number): number;
  destroy(): void;
}

const CSS = `
.kl-card {
  position: fixed;
  left: 50%;
  bottom: calc(max(14px, env(safe-area-inset-bottom)) + 10px);
  transform: translateX(-50%);
  width: min(340px, calc(100% - 24px));
  box-sizing: border-box;
  padding: 10px 14px 8px;
  border-radius: 16px;
  background: rgba(20, 22, 44, 0.8);
  border: 1px solid rgba(255, 255, 255, 0.12);
  -webkit-backdrop-filter: blur(14px);
  backdrop-filter: blur(14px);
  color: #e9e6f5;
  font: 15px/1.4 Figtree, system-ui, sans-serif;
  z-index: 6;
  touch-action: manipulation;
  -webkit-user-select: none;
  user-select: none;
}
.kl-card[hidden] { display: none; }
.kl-card .kl-head { display: flex; align-items: baseline; gap: 8px; }
.kl-card strong {
  font-size: 26px;
  font-weight: 600;
  color: #bfe6ff;
  font-variant-numeric: tabular-nums;
}
.kl-card .kl-of { color: #8f8ca8; font-size: 14px; }
.kl-card input[type='range'] {
  -webkit-appearance: none;
  appearance: none;
  display: block;
  width: 100%;
  height: 40px;
  margin: 0;
  background: transparent;
}
.kl-card input[type='range']::-webkit-slider-runnable-track {
  height: 4px;
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.16);
}
.kl-card input[type='range']::-moz-range-track {
  height: 4px;
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.16);
}
.kl-card input[type='range']::-webkit-slider-thumb {
  -webkit-appearance: none;
  width: 22px;
  height: 22px;
  margin-top: -9px;
  border-radius: 50%;
  background: #bfe6ff;
  box-shadow: 0 0 12px #bfe6ff;
}
.kl-card input[type='range']::-moz-range-thumb {
  width: 22px;
  height: 22px;
  border: 0;
  border-radius: 50%;
  background: #bfe6ff;
}
.kl-card .kl-chips { display: flex; gap: 2px; }
.kl-card button {
  flex: 1 1 0;
  min-height: 44px;
  padding: 0 4px;
  border: 0;
  border-radius: 9px;
  background: rgba(255, 255, 255, 0.06);
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.kl-card button:active { transform: scale(0.97); }
.kl-card button:focus-visible, .kl-card input:focus-visible {
  outline: 2px solid #bfe6ff;
  outline-offset: 2px;
}
`;

const CHIPS: readonly (readonly [number, string])[] = [
  [0, 'None'],
  [0.25, '¼'],
  [0.5, '½'],
  [0.75, '¾'],
  [1, 'All'],
];

export function createSendCard(host: HTMLElement, startShare: number): SendCard {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);

  const card = document.createElement('div');
  card.className = 'kl-card';
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', 'How many to send');
  card.hidden = true;
  const head = document.createElement('div');
  head.className = 'kl-head';
  const count = document.createElement('strong');
  const of = document.createElement('span');
  of.className = 'kl-of';
  head.append(count, of);
  const slider = document.createElement('input');
  slider.type = 'range';
  slider.min = '0';
  slider.max = '100';
  slider.step = '5';
  slider.setAttribute('aria-label', 'Share of the group to send');
  const chips = document.createElement('div');
  chips.className = 'kl-chips';
  for (const [value, label] of CHIPS) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.textContent = label;
    chip.addEventListener('click', () => {
      share = value;
      render();
    });
    chips.append(chip);
  }
  card.append(head, slider, chips);
  host.append(card);

  // Its touches are its own: the play gestures on the host never see them.
  const keep = (event: Event): void => event.stopPropagation();
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'wheel']) {
    card.addEventListener(type, keep);
  }

  let share = Math.min(1, Math.max(0, startShare));
  let size = 0;
  const setText = (el: HTMLElement, text: string): void => {
    if (el.textContent !== text) el.textContent = text;
  };
  const render = (): void => {
    slider.value = String(Math.round(share * 100));
    setText(count, String(Math.round(share * size)));
    setText(of, `of ${size} · tap space to send`);
  };
  slider.addEventListener('input', () => {
    share = Number(slider.value) / 100;
    render();
  });

  return {
    get open() {
      return !card.hidden;
    },
    get share() {
      return share;
    },
    show(n) {
      size = n;
      card.hidden = false;
      render();
    },
    hide() {
      card.hidden = true;
    },
    update(n) {
      if (n === size || card.hidden) return;
      size = n;
      render();
    },
    count: (n) => Math.round(share * n),
    destroy() {
      card.remove();
      style.remove();
    },
  };
}
