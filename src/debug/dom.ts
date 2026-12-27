/** Small DOM helpers for the developer-only debug views. */

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: { className?: string; text?: string; attrs?: Record<string, string> } = {},
  children: (Node | string)[] = [],
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (props.className) node.className = props.className;
  if (props.text !== undefined) node.textContent = props.text;
  for (const [name, value] of Object.entries(props.attrs ?? {})) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

const STYLE_ID = 'kl-debug-styles';

/** Adds the debug views' stylesheet once. */
export function ensureDebugStyles(): void {
  if (document.getElementById(STYLE_ID)) return;
  const style = el('style', { attrs: { id: STYLE_ID } });
  style.textContent = DEBUG_CSS;
  document.head.append(style);
}

const DEBUG_CSS = `
.kl-debug {
  --kl-bg: rgba(6, 10, 18, 0.82);
  --kl-line: #23324a;
  --kl-text: #cfe8ff;
  --kl-dim: #7f93ad;
  --kl-accent: #ffd36b;
  --kl-bad: #ff7a6b;
  --kl-warn: #ffc46b;
  position: fixed;
  z-index: 10;
  color: var(--kl-text);
  font: 12px/1.45 ui-monospace, Menlo, Consolas, monospace;
  -webkit-text-size-adjust: 100%;
  box-sizing: border-box;
}
.kl-debug *, .kl-debug *::before, .kl-debug *::after { box-sizing: inherit; }

/* The play HUD's mode chip moves below the overlay and Tune button (render/hud.ts). */
html .kl-hud,
html .kl-gui { --kl-hud-top: calc(env(safe-area-inset-top) + 118px); }

.kl-overlay {
  top: calc(env(safe-area-inset-top) + 6px);
  left: calc(env(safe-area-inset-left) + 6px);
  padding: 6px 8px;
  background: var(--kl-bg);
  border: 1px solid var(--kl-line);
  border-radius: 6px;
  pointer-events: none;
  white-space: pre;
  font-variant-numeric: tabular-nums;
}
.kl-overlay .kl-dim { color: var(--kl-dim); }
.kl-overlay .kl-warn { color: var(--kl-warn); }
.kl-overlay .kl-bad { color: var(--kl-bad); }

.kl-tune-button {
  top: calc(env(safe-area-inset-top) + 6px);
  right: calc(env(safe-area-inset-right) + 6px);
  min-width: 44px;
  min-height: 44px;
  padding: 0 12px;
  background: var(--kl-bg);
  border: 1px solid var(--kl-line);
  border-radius: 22px;
  font-weight: 600;
  cursor: pointer;
}
.kl-tune-button[data-changed]:not([data-changed="0"]) { color: var(--kl-accent); border-color: var(--kl-accent); }

.kl-panel {
  left: 0;
  right: 0;
  bottom: 0;
  max-height: 68vh;
  max-height: 68dvh;
  display: flex;
  flex-direction: column;
  background: rgba(6, 10, 18, 0.94);
  border-top: 1px solid var(--kl-line);
  border-radius: 14px 14px 0 0;
  padding-bottom: env(safe-area-inset-bottom);
  touch-action: pan-y;
  font-size: 13px;
}
.kl-panel[hidden] { display: none; }
.kl-panel-head {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  border-bottom: 1px solid var(--kl-line);
}
.kl-panel-title { font-weight: 700; flex: 1; }
.kl-panel-search {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  border-bottom: 1px solid var(--kl-line);
}
.kl-search {
  flex: 1;
  min-width: 0;
  height: 36px;
  padding: 0 10px;
  color: var(--kl-text);
  background: #0b1424;
  border: 1px solid var(--kl-line);
  border-radius: 8px;
  font: inherit;
  font-size: 16px; /* 16 px stops iOS zooming in on focus */
}
.kl-search-count { color: var(--kl-dim); font-size: 11px; white-space: nowrap; }
.kl-search-none { color: var(--kl-dim); margin: 14px 0; }
.kl-panel [hidden] { display: none; }
.kl-panel-body { overflow-y: auto; overscroll-behavior: contain; padding: 4px 12px 12px; }
.kl-panel button {
  min-height: 44px;
  min-width: 44px;
  padding: 0 12px;
  color: var(--kl-text);
  background: #142033;
  border: 1px solid var(--kl-line);
  border-radius: 8px;
  font: inherit;
  cursor: pointer;
}
.kl-panel button:disabled { opacity: 0.4; }
.kl-panel h3 {
  margin: 14px 0 4px;
  color: var(--kl-dim);
  font-size: 11px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.kl-switches { display: flex; gap: 8px; flex-wrap: wrap; }
.kl-switch {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  padding: 0 12px;
  background: #142033;
  border: 1px solid var(--kl-line);
  border-radius: 8px;
}
.kl-switch input { width: 20px; height: 20px; margin: 0; accent-color: var(--kl-accent); }
.kl-entry { padding: 8px 0; border-bottom: 1px solid #16223a; }
.kl-entry-head { display: flex; align-items: baseline; gap: 8px; }
.kl-entry-path { flex: 1; font-weight: 600; overflow-wrap: anywhere; }
.kl-entry[data-changed] .kl-entry-path { color: var(--kl-accent); }
.kl-entry-note { color: var(--kl-dim); font-size: 11px; }
.kl-entry-controls { display: flex; align-items: center; gap: 8px; }
.kl-entry-controls input[type="range"] { flex: 1; min-width: 0; height: 44px; margin: 0; accent-color: var(--kl-accent); }
.kl-entry-controls input[type="number"] {
  width: 84px;
  height: 36px;
  padding: 0 6px;
  color: var(--kl-text);
  background: #0b1424;
  border: 1px solid var(--kl-line);
  border-radius: 6px;
  font: inherit;
  font-size: 16px; /* 16 px stops iOS zooming in on focus */
}
.kl-entry-controls input:disabled { opacity: 0.5; }
.kl-entry-unit { color: var(--kl-dim); min-width: 3ch; }
.kl-export { width: 100%; min-height: 6em; margin-top: 8px; color: var(--kl-text); background: #0b1424; border: 1px solid var(--kl-line); border-radius: 6px; font: inherit; }
.kl-export[hidden] { display: none; }
`;
