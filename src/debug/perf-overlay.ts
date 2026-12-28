import type { Loop } from '../app/loop';
import type { DrawCallCounter } from './draw-calls';
import { el, ensureDebugStyles } from './dom';
import { FrameStatsWindow, type FrameSummary, type Spread } from './frame-stats';

/**
 * The on-screen performance overlay (STD-07, PH0.3): frame time and fps, sim time, render
 * time, steps per frame, draw calls, spark count, quality tier, tick, time scale and dropped
 * sim time. Numbers over budget turn red (performance-budget.md). Updates twice a second
 * with the average and peak (▲) of that half second. Developer-only; never blocks touches.
 *
 * The tier is the quality tier drawn (PH3.3, DEC-0104): `T3`, or `T2 set` when the tuning panel
 * holds it (`quality.force`); below T3 it shows amber.
 */

/** Budgets from performance-budget.md, in ms per frame or calls per frame. */
const BUDGET = {
  /** 60 fps, allowing 1 ms of frame-to-frame jitter so a steady 60 fps never reads as over. */
  frameMs: 1000 / 60 + 1,
  /** PERF-01. */
  simMs: 4,
  /** PERF-02. */
  renderMs: 8,
  /** PERF-04. */
  drawCalls: 50,
};

type StatName =
  | 'fps'
  | 'frame'
  | 'frameMax'
  | 'sim'
  | 'simMax'
  | 'steps'
  | 'render'
  | 'renderMax'
  | 'draws'
  | 'sparks'
  | 'tier'
  | 'tick'
  | 'time'
  | 'dropped';

export function addPerfOverlay(
  loop: Loop,
  drawCalls: DrawCallCounter,
  /** Sparks in the simulation (PH1.8). */
  sparkCount: () => number,
  /** The quality tier drawn, and whether the panel holds it (PH3.3). */
  quality?: () => { readonly tier: number; readonly auto: boolean },
): () => void {
  ensureDebugStyles();
  const stats = new Map<StatName, HTMLElement>();
  const stat = (name: StatName, width = 0): HTMLElement => {
    const span = el('span', { text: '–'.padStart(width), attrs: { 'data-stat': name } });
    stats.set(name, span);
    return span;
  };
  const dim = (text: string): HTMLElement => el('span', { className: 'kl-dim', text });

  // prettier-ignore
  const overlay = el('div', { className: 'kl-debug kl-overlay', attrs: { 'aria-hidden': 'true' } }, [
    stat('fps', 3), dim(' fps  frame '), stat('frame', 5), dim(' ▲'), stat('frameMax', 5), dim(' ms\n'),
    dim('sim    '), stat('sim', 5), dim(' ▲'), stat('simMax', 5), dim(' ms  '), stat('steps'), dim(' steps\n'),
    dim('render '), stat('render', 5), dim(' ▲'), stat('renderMax', 5), dim(' ms\n'),
    dim('draws '), stat('draws'), dim('  sparks '), stat('sparks'), dim('  tier '), stat('tier'), dim('\n'),
    dim('tick '), stat('tick'), dim('  time ×'), stat('time'), dim('  dropped '), stat('dropped'), dim(' ms'),
  ]);
  document.body.append(overlay);

  const summaries = new FrameStatsWindow(500);
  const unsubscribe = loop.onFrame((frame) => {
    if (summaries.add(frame, drawCalls.take())) show(summaries.summary);
  });

  // prettier-ignore
  function show(s: FrameSummary): void {
    set('fps', s.fps.toFixed(0).padStart(3));
    setTimed('frame', 'frameMax', s.frameMs, BUDGET.frameMs);
    setTimed('sim', 'simMax', s.simMs, BUDGET.simMs);
    setTimed('render', 'renderMax', s.renderMs, BUDGET.renderMs);
    set('steps', s.steps.avg.toFixed(1));
    set('draws', drawCalls.supported ? s.drawCalls.max.toFixed(0) : 'n/a', s.drawCalls.max > BUDGET.drawCalls ? 'kl-bad' : '');
    set('sparks', sparkCount().toFixed(0));
    const q = quality?.();
    if (q) set('tier', `T${q.tier}${q.auto ? '' : ' set'}`, q.tier < 3 ? 'kl-warn' : '');
    set('tick', s.tick.toLocaleString('en-US'));
    set('time', s.timeScale.toFixed(2));
    set('dropped', s.droppedMs.toFixed(0), s.droppedMs > 0 ? 'kl-warn' : '');
  }

  function setTimed(avg: StatName, max: StatName, value: Spread, budget: number): void {
    set(avg, ms(value.avg), value.avg > budget ? 'kl-bad' : '');
    set(max, ms(value.max), value.max > budget ? 'kl-warn' : '');
  }

  function set(name: StatName, text: string, className = ''): void {
    const span = stats.get(name);
    if (!span) return;
    span.textContent = text;
    span.className = className;
  }

  return () => {
    unsubscribe();
    overlay.remove();
  };
}

function ms(value: number): string {
  return (value < 10 ? value.toFixed(2) : value.toFixed(1)).padStart(5);
}
