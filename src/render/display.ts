import { autoDetectRenderer, Container, type Renderer } from 'pixi.js';
import { computeDisplaySize, displaySizeChanged, type DisplaySize } from './display-size';

/**
 * The full-screen game canvas (PH0.2). Owns the PixiJS renderer and the root stage, keeps the
 * canvas the size of its host element, and re-renders whenever the size or device pixel ratio
 * changes.
 *
 * There is no PixiJS ticker: rendering happens on demand through `render()`. From PH0.3 the
 * game's own fixed-step loop calls it every frame (TEC-10).
 */
export interface Display {
  readonly renderer: Renderer;
  /** Root of everything drawn. Laid out in CSS pixels, origin at the top left. */
  readonly stage: Container;
  /** The current canvas size. */
  readonly size: DisplaySize;
  /** Calls `listener` after every resize, before the frame is drawn. Returns an unsubscribe. */
  onResize(listener: (size: DisplaySize) => void): () => void;
  /** Draws the stage now. */
  render(): void;
  destroy(): void;
}

/**
 * Creates the renderer and puts its canvas in `host`, which should fill the screen.
 * Follows PixiJS's advice for slower mobiles: antialiasing off and an opaque background
 * (REN-01). Device pixel ratio is capped (REN-02). WebGL is preferred (DEC-0002).
 */
export async function createDisplay(host: HTMLElement): Promise<Display> {
  let size = measure(host);

  const renderer = await autoDetectRenderer({
    preference: 'webgl',
    width: size.cssWidth,
    height: size.cssHeight,
    resolution: size.resolution,
    autoDensity: true,
    antialias: false,
    background: 0x000000,
    backgroundAlpha: 1,
  });
  const stage = new Container();
  const canvas = renderer.canvas;
  canvas.setAttribute('aria-hidden', 'true');
  host.append(canvas);

  const listeners = new Set<(size: DisplaySize) => void>();
  const render = (): void => renderer.render(stage);

  const resizeIfNeeded = (): void => {
    const next = measure(host);
    if (!displaySizeChanged(size, next)) return;
    size = next;
    renderer.resize(size.cssWidth, size.cssHeight, size.resolution);
    for (const listener of listeners) listener(size);
    // Resizing clears the canvas, so draw again in the same frame to avoid a black flash.
    render();
  };

  // The host's size covers window resizes, rotation and mobile toolbars showing or hiding.
  const resizeObserver = new ResizeObserver(resizeIfNeeded);
  resizeObserver.observe(host);

  // The device pixel ratio can change without a resize: browser zoom, or moving the window
  // to another screen. A resolution media query fires once per change, so re-arm it each time.
  let ratioQuery: MediaQueryList | undefined;
  const watchPixelRatio = (): void => {
    ratioQuery?.removeEventListener('change', onRatioChange);
    ratioQuery = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    ratioQuery.addEventListener('change', onRatioChange);
  };
  function onRatioChange(): void {
    watchPixelRatio();
    resizeIfNeeded();
  }
  watchPixelRatio();

  return {
    renderer,
    stage,
    get size() {
      return size;
    },
    onResize(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    render,
    destroy() {
      resizeObserver.disconnect();
      ratioQuery?.removeEventListener('change', onRatioChange);
      listeners.clear();
      stage.destroy({ children: true });
      renderer.destroy({ removeView: true });
    },
  };
}

function measure(host: HTMLElement): DisplaySize {
  return computeDisplaySize(host.clientWidth, host.clientHeight, window.devicePixelRatio);
}
