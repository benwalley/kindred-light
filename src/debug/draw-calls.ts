import type { Renderer, WebGLRenderer } from 'pixi.js';

/**
 * Counts WebGL draw calls for the performance overlay (STD-07, PERF-04: under 50 per frame).
 * PixiJS has no counter of its own, so this wraps the context's draw functions. Debug only:
 * the wrapper adds a little cost to every draw.
 */
export interface DrawCallCounter {
  /** Whether draw calls can be counted with this renderer (WebGL only). */
  readonly supported: boolean;
  /** Draw calls since the last `take()`, and resets the count. */
  take(): number;
  /** Puts the original draw functions back. */
  restore(): void;
}

const DRAW_FUNCTIONS = [
  'drawArrays',
  'drawElements',
  'drawArraysInstanced',
  'drawElementsInstanced',
  'drawRangeElements',
] as const;

export function countDrawCalls(renderer: Renderer): DrawCallCounter {
  if (renderer.name !== 'webgl') {
    return { supported: false, take: () => 0, restore: () => undefined };
  }

  const gl = (renderer as WebGLRenderer).gl as unknown as Record<string, unknown>;
  const originals = new Map<string, (...args: unknown[]) => unknown>();
  let count = 0;

  for (const name of DRAW_FUNCTIONS) {
    const original = gl[name];
    if (typeof original !== 'function') continue;
    const fn = original as (...args: unknown[]) => unknown;
    originals.set(name, fn);
    gl[name] = function (this: unknown, ...args: unknown[]) {
      count++;
      return fn.apply(this, args);
    };
  }

  return {
    supported: true,
    take() {
      const taken = count;
      count = 0;
      return taken;
    },
    restore() {
      for (const [name, fn] of originals) gl[name] = fn;
      originals.clear();
    },
  };
}
