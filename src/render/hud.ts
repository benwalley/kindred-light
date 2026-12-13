import type { PlayMode } from '../sim';

/**
 * The few words on the play screen (CTL-18), as approved in mockup UI-003 rev 2, in the DOM
 * over the canvas: crisp text at no cost to the renderer. Nothing here takes touches.
 *
 * - The **mode chip**, top right: `Lead · 123 px/s · safe` (or `rushing`, warm) in Lead,
 *   `Send · you + 99` in Send, or `Send · group of 40` with a group you sent selected, and how
 *   many groups are out (PH1.12).
 * - **Corner marks** in cool blue while in Send.
 * - A brief **Lead** or **Send** label when you switch (the ripple is drawn on the canvas).
 * - The **count** over each group you sent (UI-006).
 *
 * Placeholder look from the mockups until the style tests (PH3).
 */
export interface Hud {
  /** Shows `mode`; with `announce`, flashes its label (a switch, not the start). */
  setMode(mode: PlayMode, announce: boolean): void;
  /**
   * Updates the chip: the leader's speed (Lead: `Lead · 160 px/s`), or in Send the selected
   * group (`you + 99`, or `group of 40` when it is one you sent, `selectedSize` its sparks) and
   * how many groups are `out`. The speed it is headed for went with DEC-0065.
   */
  update(speed: number, safeSpeed: number, yours: boolean, selectedSize: number, out: number): void;
  /** Shows label `k` reading `text` centred at screen `x`, `y` (a sent group's count). */
  label(k: number, x: number, y: number, text: string): void;
  /** Hides labels from `k` on. */
  hideLabelsFrom(k: number): void;
  destroy(): void;
}

const CSS = `
.kl-hud {
  --kl-hud-top: max(14px, env(safe-area-inset-top));
  --kl-gold: #ffd89a;
  --kl-cool: #bfe6ff;
  --kl-warm: #ffb070;
  position: fixed;
  inset: 0;
  z-index: 5;
  pointer-events: none;
  font: 13px/1.4 Figtree, system-ui, sans-serif;
  color: #8f8ca8;
  -webkit-user-select: none;
  user-select: none;
  -webkit-text-size-adjust: 100%;
}
.kl-chip {
  position: absolute;
  top: var(--kl-hud-top);
  right: max(16px, env(safe-area-inset-right));
  padding: 6px 10px;
  border-radius: 999px;
  background: rgba(20, 22, 44, 0.78);
  border: 1px solid rgba(255, 255, 255, 0.12);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  transition: border-color 0.4s;
}
.kl-chip b { color: var(--kl-gold); font-weight: 600; }
.kl-chip i { font-style: normal; color: var(--kl-warm); }
.kl-hud[data-mode='send'] .kl-chip { border-color: rgba(191, 230, 255, 0.45); }
.kl-hud[data-mode='send'] .kl-chip b { color: var(--kl-cool); }
.kl-corner {
  position: absolute;
  width: 26px;
  height: 26px;
  border: 0 solid rgba(191, 230, 255, 0.55);
  display: none;
}
.kl-hud[data-mode='send'] .kl-corner { display: block; }
.kl-corner.t { top: calc(var(--kl-hud-top) + 42px); }
.kl-corner.b { bottom: max(12px, env(safe-area-inset-bottom)); }
.kl-corner.l { left: max(12px, env(safe-area-inset-left)); border-left-width: 2px; }
.kl-corner.r { right: max(12px, env(safe-area-inset-right)); border-right-width: 2px; }
.kl-corner.t { border-top-width: 2px; }
.kl-corner.b { border-bottom-width: 2px; }
.kl-label {
  position: absolute;
  left: 0;
  right: 0;
  top: 30%;
  text-align: center;
  font-size: 22px;
  font-weight: 600;
  opacity: 0;
  transform: translateY(-50%);
}
.kl-count {
  position: absolute;
  left: 0;
  top: 0;
  font-weight: 600;
  color: rgba(233, 230, 245, 0.7);
  font-variant-numeric: tabular-nums;
  text-shadow: 0 0 4px #05060f, 0 0 2px #05060f;
  white-space: nowrap;
}
@media (prefers-reduced-motion: reduce) { .kl-chip { transition: none; } }
`;

/** How long the label shows on a switch, ms (UI-003: 0.9 s). */
const LABEL_MS = 900;

export function createHud(host: HTMLElement): Hud {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);

  const root = document.createElement('div');
  root.className = 'kl-hud';
  root.setAttribute('aria-hidden', 'true');
  const chip = document.createElement('div');
  chip.className = 'kl-chip';
  const name = document.createElement('b');
  const rest = document.createElement('span');
  const warn = document.createElement('i');
  chip.append(name, rest, warn);
  const label = document.createElement('div');
  label.className = 'kl-label';
  root.append(chip, label);
  for (const corner of ['t l', 't r', 'b l', 'b r']) {
    const mark = document.createElement('div');
    mark.className = `kl-corner ${corner}`;
    root.append(mark);
  }
  host.append(root);

  const counts: HTMLDivElement[] = [];
  let mode: PlayMode = 'lead';
  let restText = '';
  let warnText = '';
  let flash: Animation | undefined;
  const setText = (el: HTMLElement, text: string): void => {
    if (el.textContent !== text) el.textContent = text;
  };

  return {
    setMode(next, announce) {
      mode = next;
      root.dataset['mode'] = next;
      const title = next === 'lead' ? 'Lead' : 'Send';
      setText(name, title);
      if (!announce) return;
      label.textContent = title;
      label.style.color = next === 'lead' ? 'var(--kl-gold)' : 'var(--kl-cool)';
      flash?.cancel();
      // Fades in and out like the mockup's sin(πt) over 0.9 s.
      flash = label.animate([{ opacity: 0 }, { opacity: 0.9 }, { opacity: 0 }], {
        duration: LABEL_MS,
        easing: 'ease-in-out',
      });
    },
    update(speed, safeSpeed, yours, selectedSize, out) {
      if (mode === 'lead') {
        const rushing = speed > safeSpeed + 1;
        restText = ` · ${Math.round(speed)} px/s · ${rushing ? '' : 'safe'}`;
        warnText = rushing ? 'rushing' : '';
      } else {
        const who = yours ? `you + ${Math.max(0, selectedSize - 1)}` : `group of ${selectedSize}`;
        restText = ` · ${who}${out > 0 ? ` · ${out} out` : ''}`;
        warnText = '';
      }
      setText(rest, restText);
      setText(warn, warnText);
    },
    label(k, x, y, text) {
      let el = counts[k];
      if (!el) {
        el = document.createElement('div');
        el.className = 'kl-count';
        counts[k] = el;
        root.append(el);
      }
      el.hidden = false;
      setText(el, text);
      el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -100%)`;
    },
    hideLabelsFrom(k) {
      for (let i = k; i < counts.length; i++) {
        const el = counts[i];
        if (el && !el.hidden) el.hidden = true;
      }
    },
    destroy() {
      flash?.cancel();
      root.remove();
      style.remove();
    },
  };
}
