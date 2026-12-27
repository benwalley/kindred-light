import { Container, Sprite, type Texture } from 'pixi.js';
import { STAR_TILE, starTile } from '../textures';

/**
 * One extra layer of parallax stars (VIS-04, rendering.md pass 2, PH3.1), built as the play
 * scene's own star layer is: one tile of small sprites repeated to cover the screen and moved
 * as a whole, a few thousand pixels to fill a frame rather than the whole screen.
 */
export class StarLayer {
  readonly layer: Container;
  private width = -1;
  private height = -1;

  constructor(
    label: string,
    private readonly texture: Texture,
    private readonly seed: number,
    private readonly count: number,
    /** Star sizes and brightness, times the base tile's. */
    private readonly size: number,
    private readonly brightness: number,
  ) {
    this.layer = new Container({ label });
    this.layer.visible = false;
  }

  /**
   * Shows the layer (or hides it, `on` false) for a `width` × `height` screen, moved by the
   * camera at `parallax` of its speed (and zoom, as the scene's stars are), tinted `tint`.
   */
  update(
    on: boolean,
    cameraX: number,
    cameraY: number,
    zoom: number,
    parallax: number,
    width: number,
    height: number,
    tint: number,
  ): void {
    this.layer.visible = on;
    if (!on) return;
    if (width !== this.width || height !== this.height) this.layout(width, height);
    this.layer.tint = tint;
    this.layer.position.set(
      wrapTile(-cameraX * parallax * zoom),
      wrapTile(-cameraY * parallax * zoom),
    );
  }

  private layout(width: number, height: number): void {
    this.width = width;
    this.height = height;
    const across = Math.ceil(width / STAR_TILE) + 1;
    const down = Math.ceil(height / STAR_TILE) + 1;
    for (const child of this.layer.removeChildren()) child.destroy();
    const stars = starTile(this.seed, this.count);
    for (let tx = 0; tx < across; tx++) {
      for (let ty = 0; ty < down; ty++) {
        for (const star of stars) {
          const sprite = new Sprite({ texture: this.texture, anchor: 0.5 });
          sprite.position.set(star.x + tx * STAR_TILE, star.y + ty * STAR_TILE);
          sprite.width = sprite.height = star.radius * 2 * this.size;
          sprite.alpha = Math.min(1, star.alpha * this.brightness);
          this.layer.addChild(sprite);
        }
      }
    }
  }

  destroy(): void {
    this.layer.destroy({ children: true });
  }
}

/** An offset wrapped into (-STAR_TILE, 0], so the tiles always cover the screen. */
function wrapTile(offset: number): number {
  const r = offset % STAR_TILE;
  return r > 0 ? r - STAR_TILE : r;
}
