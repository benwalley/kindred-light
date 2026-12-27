import { Container, Geometry, Mesh, RenderTexture, Shader, type Renderer } from 'pixi.js';
import fullscreenVert from '../shaders/fullscreen.vert?raw';
import { targetSize } from './fx-math';

/**
 * A full-screen pass (PH3.1): a quad with a fragment shader, drawn into a small render texture
 * (rendering.md: the nebula and the bloom blur). WebGL only (DEC-0002); effects.ts keeps the
 * passes off on any other renderer.
 */
export class QuadPass {
  readonly shader: Shader;
  private readonly geometry: Geometry;
  private readonly holder = new Container({ label: 'quad pass' });
  private readonly positions = new Float32Array(8);

  constructor(fragment: string, resources: Record<string, unknown>) {
    this.shader = Shader.from({ gl: { vertex: fullscreenVert, fragment }, resources });
    this.geometry = new Geometry({
      attributes: {
        aPosition: this.positions,
        aUV: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
      },
      indexBuffer: new Uint32Array([0, 1, 2, 0, 2, 3]),
    });
    this.holder.addChild(new Mesh({ geometry: this.geometry, shader: this.shader }));
  }

  /** Draws the quad over all of `target`. */
  draw(renderer: Renderer, target: RenderTexture): void {
    const w = target.width;
    const h = target.height;
    const p = this.positions;
    if (p[2] !== w || p[5] !== h) {
      p.set([0, 0, w, 0, w, h, 0, h]);
      this.geometry.getBuffer('aPosition').update();
    }
    renderer.render({ container: this.holder, target, clear: true, clearColor: [0, 0, 0, 0] });
  }

  destroy(): void {
    this.holder.destroy({ children: true });
    this.geometry.destroy();
    this.shader.destroy();
  }
}

/**
 * A render texture `divisor` times smaller than the screen, made again only when that size
 * changes (a resize or a new divisor); `onChange` hears of each new one.
 */
export class SmallTarget {
  private current: RenderTexture | undefined;

  constructor(private readonly onChange: (texture: RenderTexture) => void = () => {}) {}

  get texture(): RenderTexture | undefined {
    return this.current;
  }

  /** The texture for a `cssWidth` × `cssHeight` screen at `divisor`. */
  fit(cssWidth: number, cssHeight: number, divisor: number): RenderTexture {
    const { width, height } = targetSize(cssWidth, cssHeight, divisor);
    const now = this.current;
    if (now && now.width === width && now.height === height) return now;
    now?.destroy(true);
    const next = RenderTexture.create({ width, height, resolution: 1 });
    this.current = next;
    this.onChange(next);
    return next;
  }

  destroy(): void {
    this.current?.destroy(true);
    this.current = undefined;
  }
}
