import { Container, Sprite, type Texture } from 'pixi.js';
import {
  hash3,
  nebulaeIn,
  STAR_FIELDS,
  visitFieldStars,
  type Nebula,
  type SkyView,
} from './sky-place';

export interface StarTuning {
  readonly starBright: number;
  readonly starCount: number;
  readonly starSize: number;
  readonly starBack: number;
  readonly skyCover: number;
}

/** By temperature, weighted as real stars are: mostly white and pale yellow, some blue-white and orange. */
const STAR_COLOURS = [0xecf0ff, 0xfff8ec, 0xecf0ff, 0xfff8ec, 0xcddaff, 0xffe2c2] as const;
/** The hot young stars at a nebula's heart: blue-white. */
const HOT_COLOURS = [0xc8dcff, 0xe4ecff, 0xb6ccff] as const;
const GLOW_BLUE = 0x78a5ff;
const SPIKE_WHITE = 0xe1ecff;
/** The spikes' angle, rad. */
const SPIKE_TURN = 0.35;
/** Hearts this far past the screen's edge are still drawn, px. */
const HEART_EDGE = 40;

/**
 * The stars in front of the sky (VIS-04, PH3.2, UI-015 rev 7's Depth stars): three fields of
 * sprites at different depths behind the world, few bright (a soft halo round the brightest, crisp
 * spikes on the brightest few of the nearest field), and the small cluster of young blue-white
 * stars at each nebula's heart, which sit with the sky. Each star sits at a place and moves and
 * zooms by its depth about the screen's middle, so none rides along with the flock or jumps when
 * you zoom (the owner's note on the old stars).
 *
 * How it scales (DEC-0079): stars are hashed from cells by place, a level finer as you zoom in,
 * so a frame draws about the same few hundred sprites anywhere; sprites are pooled.
 */
export class StarLayer {
  readonly layer = new Container({ label: 'depth stars', blendMode: 'add' });
  private readonly sprites: Sprite[] = [];
  private used = 0;
  private readonly hearts: Nebula[] = [];

  constructor(
    private readonly star: Texture,
    private readonly glow: Texture,
    private readonly spike: Texture,
  ) {
    this.layer.visible = false;
  }

  /**
   * Shows the stars (or hides them, `on` false) for a `width` × `height` screen with the camera
   * at world `camX`, `camY` and `zoom`, the sky at `sky`; `hearts` adds the nebulae's clusters.
   */
  update(
    on: boolean,
    camX: number,
    camY: number,
    zoom: number,
    sky: SkyView,
    width: number,
    height: number,
    hearts: boolean,
    fx: StarTuning,
  ): void {
    this.layer.visible = on;
    if (!on) return;
    this.used = 0;
    const bright = fx.starBright;
    const size = fx.starSize;
    if (bright > 0) {
      for (const field of STAR_FIELDS) {
        visitFieldStars(
          field,
          camX,
          camY,
          zoom,
          width,
          height,
          fx.starBack,
          fx.starCount,
          (x, y, b, fade, hue) => {
            // Few bright, many faint.
            const alpha = (0.12 + 0.75 * b * b * b) * fade * field.bright * bright;
            if (alpha < 0.02) return;
            const r = (0.35 + 1.1 * b * b * b) * field.size * size;
            const tint = STAR_COLOURS[Math.floor(hue * STAR_COLOURS.length)] ?? STAR_COLOURS[0];
            this.place(this.star, x, y, Math.max(0.6, r * 2), alpha, tint);
            if (field.spikes && b > 0.97) {
              this.place(this.spike, x, y, r * 16, alpha * 1.2, SPIKE_WHITE, SPIKE_TURN);
            }
            // A bright star's soft glow, in its own colour, round its core.
            if (b > 0.92) this.place(this.glow, x, y, r * 9, alpha * 0.3, tint);
          },
        );
      }
      if (hearts) this.drawHearts(sky, width, height, fx);
    }
    for (let k = this.used; k < this.sprites.length; k++) {
      const s = this.sprites[k];
      if (s) s.visible = false;
    }
  }

  destroy(): void {
    this.layer.destroy({ children: true });
  }

  /**
   * The young hot stars at each nebula's heart, which light it and blew its hollow: five to twelve
   * for a great one, the brightest with spikes; one for a bubble, two or three for a knot.
   */
  private drawHearts(sky: SkyView, width: number, height: number, fx: StarTuning): void {
    const hw = width / 2 / sky.ppu;
    const hh = height / 2 / sky.ppu;
    const list = nebulaeIn(
      sky.x - hw,
      sky.y - hh,
      sky.x + hw,
      sky.y + hh,
      fx.skyCover,
      this.hearts,
    );
    for (const n of list) {
      const count = n.small
        ? n.shell > 0
          ? 1
          : 2 + Math.floor(n.seed * 2)
        : 5 + Math.floor(n.seed * 8);
      const salt = n.small ? 5000 : 3000;
      for (let i = 0; i < count; i++) {
        const h = (k: number): number => hash3(n.i, n.j, salt + i * 7 + k);
        const angle = h(1) * Math.PI * 2;
        const dist = n.r * 0.12 * Math.sqrt(h(2));
        const x = width / 2 + (n.x + Math.cos(angle) * dist - sky.x) * sky.ppu;
        const y = height / 2 + (n.y + Math.sin(angle) * dist - sky.y) * sky.ppu;
        if (x < -HEART_EDGE || y < -HEART_EDGE || x > width + HEART_EDGE || y > height + HEART_EDGE)
          continue;
        const b = i === 0 ? 1 : h(3) ** 2;
        const alpha = (0.35 + 0.65 * b) * Math.min(1, n.power) * fx.starBright;
        const size = (n.small ? 0.9 + 1.4 * b : 1.3 + 2.2 * b) * fx.starSize;
        this.place(this.glow, x, y, size * 7, alpha * 0.3, GLOW_BLUE);
        const tint = HOT_COLOURS[Math.floor(h(4) * HOT_COLOURS.length)] ?? HOT_COLOURS[0];
        this.place(this.star, x, y, size, alpha, tint);
        if (b > 0.8 && !n.small)
          this.place(this.spike, x, y, size * 9, alpha, SPIKE_WHITE, SPIKE_TURN);
      }
    }
  }

  private place(
    texture: Texture,
    x: number,
    y: number,
    size: number,
    alpha: number,
    tint: number,
    rotation = 0,
  ): void {
    let s = this.sprites[this.used];
    if (!s) {
      s = new Sprite({ texture, anchor: 0.5 });
      this.sprites.push(s);
      this.layer.addChild(s);
    }
    this.used++;
    s.texture = texture;
    s.visible = true;
    s.position.set(x, y);
    s.width = s.height = size;
    s.rotation = rotation;
    s.alpha = Math.min(1, alpha);
    s.tint = tint;
  }
}
