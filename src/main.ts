import { addDisplayCheck } from './debug/display-check';
import { isDebugEnabled } from './debug/flags';
import { createDisplay } from './render/display';

/**
 * Boot (PH0.2): create the full-screen canvas. The fixed-step loop, performance overlay and
 * tuning panel arrive in PH0.3; until then the screen is drawn only when it changes size.
 *
 * `data-boot` on <html> tells the smoke tests how boot went: `ok` or `error`.
 */
async function boot(): Promise<void> {
  const host = document.getElementById('game');
  if (!host) throw new Error('Missing #game element');

  const display = await createDisplay(host);
  if (isDebugEnabled(window.location.search)) addDisplayCheck(display);
  display.render();

  document.documentElement.dataset['renderer'] = display.renderer.name;
  document.documentElement.dataset['boot'] = 'ok';
}

boot().catch((error: unknown) => {
  document.documentElement.dataset['boot'] = 'error';
  console.error('Kindred Light failed to start', error);
});
