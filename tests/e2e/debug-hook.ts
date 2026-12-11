import type { Page } from '@playwright/test';

/** What `window.klDebug` offers with `?debug` (src/debug/debug-tools.ts). */
export interface LeaderReading {
  x: number;
  y: number;
  velX: number;
  velY: number;
  speed: number;
}

export interface OrderReading {
  kind: 'lead' | 'hold' | 'goto';
  x: number;
  y: number;
  arrived: boolean;
}

declare global {
  interface Window {
    klDebug?: {
      leader(): LeaderReading;
      timeScale(): number;
      tick(): number;
      zoom(): number;
      mode(): 'lead' | 'send';
      order(): OrderReading;
    };
  }
}

/**
 * Sim steps per real second, measured in the page: the step count and the page clock are
 * read together right after a frame, `seconds` apart. Unlike counting the overlay's
 * half-second summaries, this stays accurate when frames are slow (software WebGL in CI).
 */
export function stepsPerSecond(page: Page, seconds = 2): Promise<number> {
  return page.evaluate(async (ms) => {
    const hook = window.klDebug;
    if (!hook) throw new Error('window.klDebug is missing: open the page with ?debug');
    const afterFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    await afterFrame();
    const t0 = performance.now();
    const k0 = hook.tick();
    await new Promise((resolve) => setTimeout(resolve, ms));
    await afterFrame();
    return (hook.tick() - k0) / ((performance.now() - t0) / 1000);
  }, seconds * 1000);
}
