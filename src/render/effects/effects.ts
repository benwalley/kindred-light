import { Container, RendererType, type Renderer, type Texture } from 'pixi.js';
import type { Tuning } from '../../config/tuning';
import {
  applyTier,
  createFxValues,
  sparkGlowAt,
  TOP_TIER,
  type FxValues,
  type Tier,
} from '../quality/tiers';
import { hexOf, styleAt } from '../styles';
import { Bloom } from './bloom';
import { LightMap } from './light-map';
import { Sky } from './sky';
import { skyViewAt, type SkyView } from './sky-place';
import { spikeTexture } from './sky-textures';
import { StarLayer } from './star-layer';
import { Trails } from './trails';

/**
 * The render passes (rendering.md, VIS-01 to VIS-07): the space behind the flock (PH3.2, mockup
 * UI-015 rev 7, DEC-0102: the sky and its depth stars, on by default), and the PH3.1 light map,
 * spark trails and bloom (off unless switched on, DEC-0100). Each is its own switch under
 * `fx.*` on the tuning panel, and each has cheaper settings (smaller textures, fewer samples or
 * passes, fewer trails) that the quality tier caps (PH3.3, REN-04, DEC-0104): every pass reads
 * `drawn`, the fx values as the tier draws them (tiers.ts), never `tuning.fx` itself. Colours come
 * from the style `fx.style` picks.
 *
 * The play scene places its layers between its own (`back` first, `darkness` over the planets,
 * `trails` under the sparks, `glow` over them), shows its own star tile through the sky as
 * `skyShown` falls, and each frame calls `begin`, then `light` and `spark` while it draws, then
 * `end`. Nothing here reads or changes the simulation (TEC-02).
 */
export interface Effects {
  /** Behind everything: the sky, then the depth stars. */
  readonly back: Container;
  /**
   * How much of the sky shows this frame, 0 to 1: 1 with it on, easing to 0 as a tier turns it
   * off (the scene's own star tile shows through the rest).
   */
  readonly skyShown: number;
  /**
   * The sky's nebula cache: caches drawn all at once and a few strips a frame, the most strips any
   * frame drew, frames that drew one at once left out (tests, DEC-0079), and how much of the sky
   * shows. The same object each time.
   */
  readonly skyDraws: SkyDraws;
  /** The fx values as drawn at this frame's quality tier (`tuning.fx`, capped). */
  readonly drawn: Readonly<FxValues>;
  /** Whether followers keep their short glow at this frame's tier (`quality.t0Glow`). */
  readonly sparkGlow: boolean;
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

export interface SkyDraws {
  readonly atOnce: number;
  readonly inStrips: number;
  readonly most: number;
  /** How much of the sky shows, 0 to 1 (`skyShown`). */
  readonly shown: number;
}

export interface EffectsOptions {
  readonly renderer: Renderer;
  readonly tuning: Tuning;
  /** The quality tier to draw at (the quality controller's, PH3.3); T3 if not given. */
  readonly tier?: () => Tier;
  /** The sparks layer, drawn again for bloom. */
  readonly sparks: Container;
  /** A small solid dot (the star texture) and a soft white glow (for lights and star halos). */
  readonly starTexture: Texture;
  readonly glowTexture: Texture;
}

export function createEffects(options: EffectsOptions): Effects {
  const { renderer, tuning, sparks } = options;
  // The passes' shaders are GLSL (DEC-0002): on any other renderer they stay off.
  const gl = renderer.type === RendererType.WEBGL;
  const sky = new Sky();
  const spikes = spikeTexture();
  const stars = new StarLayer(options.starTexture, options.glowTexture, spikes);
  const view: SkyView = { x: 0, y: 0, ppu: 1 };
  const lightMap = new LightMap(options.glowTexture);
  const trails = new Trails();
  const bloom = new Bloom();
  const back = new Container({ label: 'fx back' });
  back.addChild(sky.mesh, stars.layer);
  const darkness = new Container({ label: 'fx darkness' });
  darkness.addChild(lightMap.sprite);
  const trailLayer = new Container({ label: 'fx trails' });
  trailLayer.addChild(trails.layer);
  const glow = new Container({ label: 'fx glow' });
  glow.addChild(bloom.sprite);
  let style = styleAt(tuning.fx.style);
  let lightTint = hexOf(style.light);
  let width = 0;
  let height = 0;
  let zoomNow = 1;
  const tierNow = options.tier ?? ((): Tier => TOP_TIER);
  const drawn = createFxValues(tuning.fx);
  let sparkGlow = true;
  let skyShown = 0;
  const skyDraws = { atOnce: 0, inStrips: 0, most: 0, shown: 0 };
  let lightOn = false;
  let trailsOn = false;
  let bloomOn = false;

  return {
    back,
    get skyShown() {
      return skyShown;
    },
    get skyDraws() {
      skyDraws.atOnce = sky.nebula.drawnAtOnce;
      skyDraws.inStrips = sky.nebula.drawnInStrips;
      skyDraws.most = sky.nebula.mostStrips;
      skyDraws.shown = skyShown;
      return skyDraws;
    },
    drawn,
    get sparkGlow() {
      return sparkGlow;
    },
    darkness,
    trails: trailLayer,
    glow,
    get wantsSparks() {
      return lightOn || trailsOn;
    },
    begin(cameraX, cameraY, zoom, w, h, seconds) {
      const tier = tierNow();
      const fx = applyTier(tuning.fx, tuning.quality, tier, drawn);
      sparkGlow = sparkGlowAt(tier, tuning.quality);
      width = w;
      height = h;
      zoomNow = zoom;
      style = styleAt(fx.style);
      lightTint = hexOf(style.light);
      // The sky holds still, so reduced motion changes nothing in it (VIS-R04).
      const skyOn = gl && fx.sky >= 0.5;
      skyViewAt(cameraX, cameraY, zoom, fx.skyScale, fx.skyBack, view);
      sky.update(renderer, skyOn, view, w, h, seconds, fx, style, tuning.quality.fade);
      skyShown = sky.shown;
      stars.update(skyShown > 0, cameraX, cameraY, zoom, view, w, h, true, fx);
      stars.layer.alpha = skyShown;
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
        const r = Math.max(half * 2, drawn.lightReach * zoomNow);
        lightMap.spark(sx, sy, r, drawn.lightSpark * light, lightTint);
      }
      if (trailsOn) trails.spark(i, wx, wy, sx, sy, half, light);
    },
    end() {
      const fx = drawn;
      lightMap.end(renderer, fx, style);
      trails.end(hexOf(style.trail));
      bloom.update(renderer, bloomOn, sparks, width, height, fx, hexOf(style.bloom));
    },
    destroy() {
      sky.destroy();
      stars.destroy();
      spikes.destroy(true);
      lightMap.destroy();
      trails.destroy();
      bloom.destroy();
      for (const layer of [back, darkness, trailLayer, glow]) layer.destroy({ children: true });
    },
  };
}
