/**
 * Debug switches read from the page URL. Developer-only: nothing here is part of the game's UI
 * (ui-mockups.md lists the debug overlay and tuning panel as not needing a mockup).
 *
 * `?debug` turns on the debug views. PH0.3 adds the performance overlay and tuning panel
 * behind the same switch (STD-07).
 */
export function isDebugEnabled(search: string): boolean {
  const value = new URLSearchParams(search).get('debug');
  return value !== null && value !== '0' && value !== 'false';
}
