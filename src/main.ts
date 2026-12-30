import { RendererType } from 'pixi.js';
import { createLoop } from './app/loop';
import { startPlay, type Play } from './app/play';
import { openWorld } from './app/world';
import { createQuality } from './app/quality/quality';
import { createTuning } from './config/tuning';
import { findTuningSpec } from './config/tuning-paths';
import type { DebugTools } from './debug/debug-tools';
import { debugSparkCount, isDebugEnabled } from './debug/flags';
import { localDevicePrefs } from './platform/device-prefs';
import { createDisplay } from './render/display';
import { createSim } from './sim';

/**
 * Boot: create the full-screen canvas (PH0.2), the live tuning values, the world (loaded from the
 * save or new, PH4.5), the simulation (PH0.4),
 * the fixed-step game loop (PH0.3) and play (PH1.7: Lead, gestures, commands, the play screen), then
 * start the loop. With `?debug` the developer tools (performance overlay, tuning panel,
 * display check) are loaded too, as a separate download.
 *
 * `data-boot` on <html> tells the smoke tests how boot went: `ok` or `error`. `data-sim` says
 * whether the simulation is `running` or `halted` by a debug check (MOD-09). `data-tier` is the
 * quality tier drawn (PH3.3). `data-save` is how the world began: `new`, `loaded`, `recovered`,
 * `readOnly` or `off` (PH4.5, DEC-0123).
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
  // Saved tuning panel edits apply before anything reads tuning at creation, such as the
  // start zoom (`camera.zoomStart`, DEC-0080) or the world's spark count.
  debugTools?.loadTuningOverrides(tuning);
  const debugEnabled = debugTools !== undefined;
  // ?debug&sparks=N: a world of N sparks, within flock.count's range (smoke tests).
  const asked = debugEnabled ? debugSparkCount(window.location.search) : undefined;
  const sparks =
    asked === undefined ? undefined : Math.min(asked, findTuningSpec('flock.count')?.max ?? asked);
  // The saved world, or a new one (PH4.5); ?debug&sparks=N is a throwaway world, never saved.
  const world = await openWorld(tuning, {
    base: import.meta.env.BASE_URL,
    ...(sparks === undefined ? {} : { sparks }),
  });
  document.documentElement.dataset['save'] = world.status;
  // Debug checks (invariants, contracts) run in the dev server and with ?debug (MOD-09).
  const sim = createSim({
    tuning,
    state: world.state,
    checks: import.meta.env.DEV || debugEnabled,
  });

  const loop = createLoop(
    {
      step: () => {
        if (sim.halted) return;
        try {
          play.step();
        } catch (error) {
          // A broken invariant or contract stops the debug build, naming the system (MOD-09).
          loop.stop();
          document.documentElement.dataset['sim'] = 'halted';
          console.error('Kindred Light: the simulation stopped', error);
        }
      },
      // Frames start only after loop.start(), so `play` and `debug` are set by then.
      render: (alpha) => {
        // Between steps: a save is always a whole step's state (SAV-04).
        world.afterSteps();
        play.render(alpha);
        debug?.beforeRender(alpha);
        display.render();
      },
    },
    tuning,
  );

  // Quality tiers (PH3.3, DEC-0104): the tier drawn, held by `quality.force` or picked from
  // measured frame time, and remembered on this device (SAV-06).
  const prefs = localDevicePrefs(import.meta.env.BASE_URL);
  const quality = createQuality({
    tuning,
    prefs,
    webgl: display.renderer.type === RendererType.WEBGL,
  });
  const play: Play = startPlay(host, display, sim, loop, tuning, () => quality.tier, {
    quality,
    world,
    prefs,
  });
  loop.onFrame((frame) => quality.frame(frame, play.skyDraws.atOnce));
  const showTier = (tier: number): void => {
    document.documentElement.dataset['tier'] = String(tier);
  };
  showTier(quality.tier);
  quality.onChange(showTier);
  const debug: DebugTools | undefined = debugTools?.startDebugTools(
    display,
    tuning,
    loop,
    sim,
    play,
    quality,
    world,
  );
  loop.start();

  document.documentElement.dataset['sim'] = 'running';
  document.documentElement.dataset['renderer'] = display.renderer.name;
  document.documentElement.dataset['boot'] = 'ok';
}

boot().catch((error: unknown) => {
  document.documentElement.dataset['boot'] = 'error';
  console.error('Kindred Light failed to start', error);
});
