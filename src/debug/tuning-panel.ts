import type { Loop } from '../app/loop';
import type { Tuning } from '../config/tuning';
import {
  changedTuningValues,
  getTuningValue,
  listTuningEntries,
  setTuningValue,
  type TuningEntry,
} from '../config/tuning-paths';
import { el, ensureDebugStyles } from './dom';
import { saveTuningOverrides } from './tuning-overrides';

/**
 * The hidden debug tuning panel (STD-02, PH0.3). A "Tune" button opens a sheet listing every
 * value in tuning.ts, generated from the spec, with a slider and a number box each. Edits
 * apply live and are kept on this device (tuning-overrides.ts). Values that differ from
 * tuning.ts are highlighted, and "Changes" shows them as JSON to copy into tuning.ts.
 *
 * It also has two loop switches for checking the loop on a phone: Slow time (CTL-19) and
 * Pause (TEC-12), and buttons for trying things that play can't do yet, such as Hit and Heal
 * for light (PH2.1). Developer-only, so it needs no mockup (ui-mockups.md).
 */
/** A button in the panel's top section that does something once (PH2.1). */
export interface DebugAction {
  readonly label: string;
  readonly name: string;
  run(): void;
}

/** An extra on/off switch in the panel's top section. */
export interface DebugSwitch {
  readonly label: string;
  readonly name: string;
  get(): boolean;
  set(on: boolean): void;
}

export function addTuningPanel(
  loop: Loop,
  tuning: Tuning,
  switches: readonly DebugSwitch[] = [],
  actions: readonly DebugAction[] = [],
): () => void {
  ensureDebugStyles();
  const entries = listTuningEntries();
  const rows = new Map<string, EntryRow>();

  const button = el('button', {
    className: 'kl-debug kl-tune-button',
    text: 'Tune',
    attrs: { type: 'button', 'aria-expanded': 'false', 'aria-controls': 'kl-tuning-panel' },
  });

  const exportBox = el('textarea', {
    className: 'kl-export',
    attrs: { readonly: '', rows: '6', 'aria-label': 'Changed tuning values as JSON' },
  });
  exportBox.hidden = true;

  const changesButton = el('button', { text: 'Changes', attrs: { type: 'button' } });
  const resetAllButton = el('button', { text: 'Reset all', attrs: { type: 'button' } });
  const closeButton = el('button', { text: 'Close', attrs: { type: 'button' } });

  const body = el('div', { className: 'kl-panel-body' }, [
    exportBox,
    el('h3', { text: 'Loop' }),
    el('div', { className: 'kl-switches' }, [
      loopSwitch(
        'Slow time',
        'slow-time',
        () => loop.slowTime,
        (on) => (loop.slowTime = on),
      ),
      loopSwitch(
        'Pause',
        'pause',
        () => loop.paused,
        (on) => (loop.paused = on),
      ),
      ...switches.map((s) => loopSwitch(s.label, s.name, s.get, s.set)),
    ]),
    ...(actions.length > 0
      ? [
          el('h3', { text: 'Try' }),
          el(
            'div',
            { className: 'kl-switches' },
            actions.map((a) => {
              const b = el('button', {
                text: a.label,
                attrs: { type: 'button', 'data-action': a.name },
              });
              b.addEventListener('click', () => a.run());
              return b;
            }),
          ),
        ]
      : []),
  ]);

  let group = '';
  for (const entry of entries) {
    const namespace = entry.path.split('.')[0] ?? '';
    if (namespace !== group) {
      group = namespace;
      body.append(el('h3', { text: namespace }));
    }
    const row = entryRow(entry, tuning, onEdit);
    rows.set(entry.path, row);
    body.append(row.element);
  }

  const panel = el(
    'section',
    {
      className: 'kl-debug kl-panel',
      attrs: { id: 'kl-tuning-panel', 'aria-label': 'Tuning panel' },
    },
    [
      el('div', { className: 'kl-panel-head' }, [
        el('span', { className: 'kl-panel-title', text: 'Tuning' }),
        changesButton,
        resetAllButton,
        closeButton,
      ]),
      body,
    ],
  );
  panel.hidden = true;
  document.body.append(button, panel);

  const setOpen = (open: boolean): void => {
    panel.hidden = !open;
    button.hidden = open;
    button.setAttribute('aria-expanded', String(open));
    if (open) refreshAll();
  };

  button.addEventListener('click', () => setOpen(true));
  closeButton.addEventListener('click', () => setOpen(false));
  const onKey = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && !panel.hidden) setOpen(false);
  };
  document.addEventListener('keydown', onKey);

  resetAllButton.addEventListener('click', () => {
    for (const { path, spec } of entries) setTuningValue(tuning, path, spec.value);
    onEdit();
  });

  changesButton.addEventListener('click', () => {
    exportBox.hidden = !exportBox.hidden;
    if (exportBox.hidden) return;
    exportBox.value = JSON.stringify(changedTuningValues(tuning), null, 2);
    exportBox.focus();
    exportBox.select();
    // Needs a secure context (https or localhost); on a phone over the LAN, copy by hand.
    navigator.clipboard?.writeText(exportBox.value).catch(() => undefined);
  });

  function onEdit(): void {
    saveTuningOverrides(tuning);
    refreshAll();
  }

  function refreshAll(): void {
    for (const row of rows.values()) row.refresh();
    const changed = Object.keys(changedTuningValues(tuning)).length;
    button.textContent = changed > 0 ? `Tune · ${changed}` : 'Tune';
    button.dataset['changed'] = String(changed);
    resetAllButton.disabled = changed === 0;
    if (!exportBox.hidden) exportBox.value = JSON.stringify(changedTuningValues(tuning), null, 2);
  }

  refreshAll();

  return () => {
    document.removeEventListener('keydown', onKey);
    button.remove();
    panel.remove();
  };
}

interface EntryRow {
  readonly element: HTMLElement;
  refresh(): void;
}

function entryRow(entry: TuningEntry, tuning: Tuning, onEdit: () => void): EntryRow {
  const { path, spec } = entry;
  const id = `kl-tune-${path.replaceAll('.', '-')}`;
  const common = {
    min: String(spec.min),
    max: String(spec.max),
    step: String(spec.step),
    'data-path': path,
  };
  const slider = el('input', {
    attrs: { ...common, type: 'range', 'aria-label': path },
  });
  const box = el('input', {
    attrs: { ...common, id, type: 'number', inputmode: 'decimal' },
  });
  const reset = el('button', {
    text: '↺',
    attrs: { type: 'button', 'aria-label': `Reset ${path} to ${spec.value}` },
  });
  const fixed = !spec.live || spec.min === spec.max;
  slider.disabled = fixed;
  box.disabled = fixed;

  const element = el('div', { className: 'kl-entry', attrs: { 'data-entry': path } }, [
    el('div', { className: 'kl-entry-head' }, [
      el('label', { className: 'kl-entry-path', text: path, attrs: { for: id } }),
      reset,
    ]),
    el('div', {
      className: 'kl-entry-note',
      text: `${spec.note} · ${spec.ref}${fixed ? ' · fixed' : ''} · start ${spec.value}`,
    }),
    el('div', { className: 'kl-entry-controls' }, [
      slider,
      box,
      el('span', { className: 'kl-entry-unit', text: spec.unit }),
    ]),
  ]);

  const commit = (raw: string): void => {
    if (raw.trim() === '') return refresh();
    setTuningValue(tuning, path, Number(raw));
    onEdit();
  };
  // Sliders apply while dragging; the number box applies when the edit is finished.
  slider.addEventListener('input', () => commit(slider.value));
  box.addEventListener('change', () => commit(box.value));
  reset.addEventListener('click', () => commit(String(spec.value)));

  function refresh(): void {
    const value = getTuningValue(tuning, path) ?? spec.value;
    slider.value = String(value);
    box.value = String(value);
    const changed = value !== spec.value;
    element.toggleAttribute('data-changed', changed);
    reset.disabled = !changed;
  }

  return { element, refresh };
}

function loopSwitch(
  label: string,
  name: string,
  get: () => boolean,
  set: (on: boolean) => void,
): HTMLElement {
  const input = el('input', { attrs: { type: 'checkbox', 'data-switch': name } });
  input.checked = get();
  input.addEventListener('change', () => set(input.checked));
  return el('label', { className: 'kl-switch' }, [input, label]);
}
