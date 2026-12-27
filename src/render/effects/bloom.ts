import { Matrix, Sprite, Texture, UniformGroup, type Container, type Renderer } from 'pixi.js';
import blurFrag from '../shaders/blur.frag?raw';
import { QuadPass, SmallTarget } from './quad';

export interface BloomTuning {
  readonly bloomRes: number;
  readonly bloomPasses: number;
  readonly bloomStrength: number;
  readonly bloomSpread: number;
}

/**
 * Bloom (VIS-02, rendering.md pass 8, PH3.1): the sparks layer is drawn again into a texture
 * `fx.bloomRes` times smaller than the screen (the bright pass is the layer itself: only light
 * is in it), blurred by `fx.bloomPasses` Kawase passes there and added back over the scene at
 * `fx.bloomStrength`. The small size keeps it cheap (PERF-05); its cost is fixed by the screen.
 *
 * Drawing the layer on its own makes it a PixiJS render group, whose children no longer take
 * the layer's blend mode, so the play scene gives every sprite in it its own (additive).
 */
export class Bloom {
  readonly sprite = new Sprite({ label: 'bloom', blendMode: 'add' });
  private readonly uniforms = new UniformGroup({
    uTexel: { value: new Float32Array(2), type: 'vec2<f32>' },
    uOffset: { value: 0.5, type: 'f32' },
  });
  private readonly pass: QuadPass;
  private readonly a = new SmallTarget();
  private readonly b = new SmallTarget();
  private readonly transform = new Matrix();

  constructor() {
    this.sprite.visible = false;
    this.pass = new QuadPass(blurFrag, {
      blurUniforms: this.uniforms,
      uTexture: Texture.WHITE.source,
    });
  }

  update(
    renderer: Renderer,
    on: boolean,
    source: Container,
    width: number,
    height: number,
    fx: BloomTuning,
    tint: number,
  ): void {
    this.sprite.visible = on && fx.bloomStrength > 0;
    if (!this.sprite.visible) return;
    let from = this.a.fit(width, height, fx.bloomRes);
    let to = this.b.fit(width, height, fx.bloomRes);
    this.transform.identity().scale(from.width / width, from.height / height);
    renderer.render({
      container: source,
      target: from,
      clear: true,
      clearColor: [0, 0, 0, 0],
      transform: this.transform,
    });
    const passes = Math.max(0, Math.min(6, Math.round(fx.bloomPasses)));
    const u = this.uniforms.uniforms as Record<string, unknown>;
    const texel = u.uTexel as Float32Array;
    texel[0] = 1 / from.width;
    texel[1] = 1 / from.height;
    for (let k = 0; k < passes; k++) {
      u.uOffset = (k + 0.5) * fx.bloomSpread;
      this.pass.shader.resources.uTexture = from.source;
      this.pass.draw(renderer, to);
      const done = to;
      to = from;
      from = done;
    }
    this.sprite.texture = from;
    this.sprite.width = width;
    this.sprite.height = height;
    this.sprite.alpha = Math.min(1, fx.bloomStrength);
    this.sprite.tint = tint;
  }

  destroy(): void {
    this.pass.destroy();
    this.a.destroy();
    this.b.destroy();
  }
}
