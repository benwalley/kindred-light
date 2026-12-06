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
