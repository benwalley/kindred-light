/**
 * Debug switches read from the page URL. Developer-only: nothing here is part of the game's UI
 * (ui-mockups.md lists the debug overlay and tuning panel as not needing a mockup).
 *
 * `?debug` turns on the debug views: the display check (PH0.2), the performance overlay and the
 * tuning panel (PH0.3, STD-07).
 */
export function isDebugEnabled(search: string): boolean {
  const value = new URLSearchParams(search).get('debug');
  return value !== null && value !== '0' && value !== 'false';
}

/**
 * `?debug&sparks=N` starts the world with N sparks instead of `flock.count` (which the tuning
 * panel can't change: it is read only when the world is made). Debug builds only. The smoke
 * tests of the loop's pace and of controls use it: CI's software WebGL can't draw the default
 * thousand sparks at 120 steps a second, which says nothing about the loop (PERF-01 is the
 * benchmark's). Undefined when absent or not a whole number of at least 1.
 */
export function debugSparkCount(search: string): number | undefined {
  const raw = new URLSearchParams(search).get('sparks');
  if (raw === null || raw.trim() === '') return undefined;
  const count = Number(raw);
  return Number.isInteger(count) && count >= 1 ? count : undefined;
}
