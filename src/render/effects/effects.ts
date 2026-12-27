import { Container, RendererType, type Renderer, type Texture } from 'pixi.js';
import type { Tuning } from '../../config/tuning';
import { hexOf, type Style } from '../styles';
import { Bloom } from './bloom';
import { LightMap } from './light-map';
import { Nebula } from './nebula';
import { StarLayer } from './star-layer';
import { Trails } from './trails';

/**
 * The PH3.1 render passes (rendering.md, VIS-01 to VIS-07): the nebula, extra parallax star
 * layers, the light map, spark trails and bloom. Each is its own switch under `fx.*` on the
 * tuning panel and every one is off unless switched on, so the game looks as approved until a
 * style is picked in PH3.2 (STD-17, DEC-0100). Each pass has cheaper settings (smaller
 * textures, fewer layers or passes, fewer trails) for the quality tiers of PH3.3 (REN-04).
 *
 * The play scene places its layers between the scene's own (`back` first, `nearStars` after its
 * stars, `darkness` over the planets, `trails` under the sparks, `glow` over them) and each
 * frame calls `begin`, then `light` and `spark` while it draws, then `end`. Nothing here reads
 * or changes the simulation (TEC-02).
 */
export interface Effects {
  /** Behind everything: the nebula, then the far stars. */
  readonly back: Container;
  /** Just over the scene's own stars. */
  readonly nearStars: Container;
  /** Over space and the planets, under the sparks and lines: the light map's darkness. */
  readonly darkness: Container;
  /** Under the sparks. */
  readonly trails: Container;
  /** Over the sparks: bloom. */
  readonly glow: Container;
  /** Whether any pass that wants `light` or `spark` calls is on this frame. */
  readonly wantsSparks: boolean;
  begin(
    cameraX: number,
    cameraY: number,
    zoom: number,
    width: number,
    height: number,
    seconds: number,
  ): void;
  /** A light (not a spark) on the light map: screen `x`, `y`, `radius` px, `strength` 0 to 1. */
  light(x: number, y: number, radius: number, strength: number): void;
  /**
   * Spark `i`, drawn at world `wx`, `wy` and screen `sx`, `sy`, its dot `half` screen px across
   * and `light` 0 to 1 bright, for its light and its trail.
   */
  spark(
    i: number,
    wx: number,
    wy: number,
    sx: number,
    sy: number,
    half: number,
    light: number,
  ): void;
  end(): void;
  destroy(): void;
}

export interface EffectsOptions {
  readonly renderer: Renderer;
  readonly tuning: Tuning;
  readonly style: Style;
  /** The sparks layer, drawn again for bloom. */
  readonly sparks: Container;
  /** A small solid dot (the star texture) and a soft white glow (for lights). */
  readonly starTexture: Texture;
  readonly glowTexture: Texture;
  readonly reducedMotion: () => boolean;
}

/** Far and near star layers: seed, stars per tile, size and brightness times the base tile's. */
const FAR_STARS = { seed: 4243, count: 160, size: 0.7, brightness: 0.6 } as const;
const NEAR_STARS = { seed: 9157, count: 28, size: 1.5, brightness: 1.2 } as const;

export function createEffects(options: EffectsOptions): Effects {
  const { renderer, tuning, style, sparks } = options;
  // The passes' shaders are GLSL (DEC-0002): on any other renderer they stay off.
  const gl = renderer.type === RendererType.WEBGL;
  const nebula = new Nebula();
  const far = new StarLayer(
    'far stars',
    options.starTexture,
    FAR_STARS.seed,
    FAR_STARS.count,
    FAR_STARS.size,
    FAR_STARS.brightness,
  );
  const near = new StarLayer(
    'near stars',
    options.starTexture,
    NEAR_STARS.seed,
    NEAR_STARS.count,
    NEAR_STARS.size,
    NEAR_STARS.brightness,
  );
  const lightMap = new LightMap(options.glowTexture);
  const trails = new Trails();
  const bloom = new Bloom();
  const back = new Container({ label: 'fx back' });
  back.addChild(nebula.sprite, far.layer);
  const nearStars = new Container({ label: 'fx near stars' });
  nearStars.addChild(near.layer);
  const darkness = new Container({ label: 'fx darkness' });
  darkness.addChild(lightMap.sprite);
  const trailLayer = new Container({ label: 'fx trails' });
  trailLayer.addChild(trails.layer);
  const glow = new Container({ label: 'fx glow' });
  glow.addChild(bloom.sprite);
  const lightTint = hexOf(style.light);
  const starTint = hexOf(style.stars);
  const trailTint = hexOf(style.trail);
  const bloomTint = hexOf(style.bloom);

  let width = 0;
  let height = 0;
  let zoomNow = 1;
  let lightOn = false;
  let trailsOn = false;
  let bloomOn = false;

  return {
    back,
    nearStars,
    darkness,
    trails: trailLayer,
    glow,
    get wantsSparks() {
      return lightOn || trailsOn;
    },
    begin(cameraX, cameraY, zoom, w, h, seconds) {
      const fx = tuning.fx;
      width = w;
      height = h;
      zoomNow = zoom;
      const still = options.reducedMotion();
      nebula.update(
        renderer,
        gl && fx.nebula >= 0.5,
        cameraX,
        cameraY,
        w,
        h,
        seconds,
        still,
        fx,
        style,
      );
      const starsOn = fx.stars >= 0.5;
      far.update(starsOn, cameraX, cameraY, zoom, fx.starsFar, w, h, starTint);
      near.update(starsOn, cameraX, cameraY, zoom, fx.starsNear, w, h, starTint);
      lightOn = gl && fx.lightMap >= 0.5;
      lightMap.begin(lightOn, w, h, fx);
      trailsOn = gl && fx.trails >= 0.5;
      trails.begin(trailsOn, cameraX, cameraY, zoom, w, h, seconds, fx);
      bloomOn = gl && fx.bloom >= 0.5;
    },
    light(x, y, radius, strength) {
      if (lightOn) lightMap.light(x, y, radius, strength, lightTint);
    },
    spark(i, wx, wy, sx, sy, half, light) {
      if (lightOn) {
        const r = Math.max(half * 2, tuning.fx.lightReach * zoomNow);
        lightMap.spark(sx, sy, r, tuning.fx.lightSpark * light, lightTint);
      }
      if (trailsOn) trails.spark(i, wx, wy, sx, sy, half, light);
    },
    end() {
      const fx = tuning.fx;
      lightMap.end(renderer, fx, style);
      trails.end(trailTint);
      bloom.update(renderer, bloomOn, sparks, width, height, fx, bloomTint);
    },
    destroy() {
      nebula.destroy();
      far.destroy();
      near.destroy();
      lightMap.destroy();
      trails.destroy();
      bloom.destroy();
      for (const layer of [back, nearStars, darkness, trailLayer, glow])
        layer.destroy({ children: true });
    },
  };
}
