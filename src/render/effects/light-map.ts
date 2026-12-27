import { Container, Sprite, type Renderer, type Texture } from 'pixi.js';
import { hexOf, type Style } from '../styles';
import { SmallTarget } from './quad';
import { strideFor } from './fx-math';

export interface LightMapTuning {
  readonly lightRes: number;
  readonly ambient: number;
  readonly lightReach: number;
  readonly lightSpark: number;
  readonly lightMax: number;
}

/**
 * The light map (VIS-03, rendering.md pass 5, PH3.1): every light, drawn as a soft glow into a
 * texture `fx.lightRes` times smaller than the screen that starts each frame at the ambient
 * level, then multiplied over space and the planets, so unlit places sink towards black and
 * the flock carves the world out of the dark. Sparks give a light each up to `fx.lightMax`;
 * past that every second, third... one does, brighter, so the cost stays fixed however big
 * the flock or the world (DEC-0079).
 */
export class LightMap {
  /** Multiplied over what is under it. */
  readonly sprite = new Sprite({ label: 'darkness', blendMode: 'multiply' });
  private readonly holder = new Container({ label: 'light map' });
  private readonly lights = new Container({ label: 'lights', blendMode: 'add' });
  private readonly pool: Sprite[] = [];
  private readonly target = new SmallTarget((texture) => (this.sprite.texture = texture));
  private used = 0;
  private on = false;
  private scale = 1;
  private width = 0;
  private height = 0;
  /** Sparks on screen this frame and last (for the stride), and which spark this is. */
  private seen = 0;
  private seenBefore = 0;
  private stride = 1;
  private max = 0;

  constructor(private readonly texture: Texture) {
    this.sprite.visible = false;
    this.holder.addChild(this.lights);
  }

  begin(on: boolean, width: number, height: number, fx: LightMapTuning): void {
    this.on = on;
    this.sprite.visible = on;
    this.used = 0;
    this.seenBefore = this.seen;
    this.seen = 0;
    if (!on) return;
    this.width = width;
    this.height = height;
    const rt = this.target.fit(width, height, fx.lightRes);
    this.scale = rt.width / Math.max(1, width);
    this.lights.scale.set(this.scale);
    this.max = Math.max(1, Math.round(fx.lightMax));
    this.stride = strideFor(this.seenBefore, this.max);
  }

  /** A light at screen `x`, `y` reaching `radius` px, `strength` 0 to 1 (and more, to saturate). */
  light(x: number, y: number, radius: number, strength: number, tint: number): void {
    if (!this.on || strength <= 0 || radius <= 0) return;
    if (x + radius < 0 || y + radius < 0 || x - radius > this.width || y - radius > this.height) {
      return;
    }
    let sprite = this.pool[this.used];
    if (!sprite) {
      sprite = new Sprite({ texture: this.texture, anchor: 0.5 });
      this.pool.push(sprite);
      this.lights.addChild(sprite);
    }
    this.used++;
    sprite.visible = true;
    sprite.position.set(x, y);
    sprite.width = sprite.height = radius * 2;
    sprite.alpha = Math.min(1, strength);
    sprite.tint = tint;
  }

  /**
   * Spark light: screen `x`, `y`, `radius` px, `strength` 0 to 1. Counted for the stride; only
   * every `stride`th one on screen is drawn, that much stronger.
   */
  spark(x: number, y: number, radius: number, strength: number, tint: number): void {
    if (!this.on) return;
    if (x + radius < 0 || y + radius < 0 || x - radius > this.width || y - radius > this.height) {
      return;
    }
    const k = this.seen++;
    if (k % this.stride !== 0 || this.used >= this.max + EXTRA_LIGHTS) return;
    this.light(x, y, radius, strength * this.stride, tint);
  }

  end(renderer: Renderer, fx: LightMapTuning, style: Style): void {
    if (!this.on) return;
    for (let i = this.used; i < this.pool.length; i++) {
      const sprite = this.pool[i];
      if (sprite) sprite.visible = false;
    }
    const rt = this.target.texture;
    if (!rt) return;
    const a = Math.max(0, Math.min(1, fx.ambient));
    const [r, g, b] = style.ambient;
    renderer.render({
      container: this.holder,
      target: rt,
      clear: true,
      clearColor: [(r / 255) * a, (g / 255) * a, (b / 255) * a, 1],
    });
    this.sprite.width = this.width;
    this.sprite.height = this.height;
  }

  /** The tint lights take from the style. */
  static tintOf(style: Style): number {
    return hexOf(style.light);
  }

  destroy(): void {
    this.holder.destroy({ children: true });
    this.target.destroy();
  }
}

/** Room for the lights that aren't sparks (your spark, planets, the lit zone) past the cap. */
const EXTRA_LIGHTS = 16;
