import { createLoop } from './app/loop';
import { createTuning } from './config/tuning';
import type { DebugTools } from './debug/debug-tools';
import { isDebugEnabled } from './debug/flags';
import { createDisplay } from './render/display';

/**
 * Boot: create the full-screen canvas (PH0.2), the live tuning values and the fixed-step game
 * loop (PH0.3), then start the loop. With `?debug` the developer tools (performance overlay,
 * tuning panel, display check) are loaded too, as a separate download.
 *
 * `data-boot` on <html> tells the smoke tests how boot went: `ok` or `error`.
 */
async function boot(): Promise<void> {
  const host = document.getElementById('game');
  if (!host) throw new Error('Missing #game element');

  // Load the debug tools before creating the renderer: PixiJS registers how to draw a kind of
  // object (Text, for example) when its module is imported, and a renderer only knows the
  // kinds registered when it was created (REN-09, DEC-0025).
  const debugTools = isDebugEnabled(window.location.search)
    ? await import('./debug/debug-tools')
    : undefined;

  const display = await createDisplay(host);
  const tuning = createTuning();

  const loop = createLoop(
    {
      // The simulation pipeline arrives in PH0.4; until then a step does nothing.
      step: () => undefined,
      // Frames start only after loop.start(), so `debug` is set by then.
      render: (alpha) => {
        debug?.beforeRender(alpha);
        display.render();
      },
    },
    tuning,
  );

  const debug: DebugTools | undefined = debugTools?.startDebugTools(display, tuning, loop);
  loop.start();

  document.documentElement.dataset['renderer'] = display.renderer.name;
  document.documentElement.dataset['boot'] = 'ok';
}

boot().catch((error: unknown) => {
  document.documentElement.dataset['boot'] = 'error';
  console.error('Kindred Light failed to start', error);
});
