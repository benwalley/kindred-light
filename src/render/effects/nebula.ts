import { Sprite, UniformGroup, type Renderer } from 'pixi.js';
import nebulaFrag from '../shaders/nebula.frag?raw';
import { unitOf, type Style } from '../styles';
import { NOISE_PERIOD, noiseOffset, wrapPeriod } from './fx-math';
import { QuadPass, SmallTarget } from './quad';

export interface NebulaTuning {
  readonly nebulaRes: number;
  readonly nebulaLayers: number;
  readonly nebulaStrength: number;
  readonly nebulaScale: number;
  readonly nebulaParallax: number;
  readonly nebulaDrift: number;
}

/** The clouds drift this much slower down than across. */
const DRIFT_Y = 0.6;

/**
 * The nebula (VIS-04, rendering.md pass 1, PH3.1): layered noise drawn into a texture
 * `fx.nebulaRes` times smaller than the screen and scaled up to fill it, behind everything.
 * It moves with the camera at `fx.nebulaParallax` and drifts at `fx.nebulaDrift` (still with
 * reduced motion, VIS-R04). Its cost is fixed by the screen, never by the world (DEC-0079).
 */
export class Nebula {
  readonly sprite = new Sprite({ label: 'nebula' });
  private readonly uniforms = new UniformGroup({
    uSize: { value: new Float32Array(2), type: 'vec2<f32>' },
    uOffset: { value: new Float32Array(2), type: 'vec2<f32>' },
    uDrift: { value: new Float32Array(2), type: 'vec2<f32>' },
    uScale: { value: 600, type: 'f32' },
    uLayers: { value: 3, type: 'f32' },
    uStrength: { value: 1, type: 'f32' },
    uSpace: { value: new Float32Array(3), type: 'vec3<f32>' },
    uColorA: { value: new Float32Array(3), type: 'vec3<f32>' },
    uColorB: { value: new Float32Array(3), type: 'vec3<f32>' },
    uColorC: { value: new Float32Array(3), type: 'vec3<f32>' },
  });
  private readonly pass = new QuadPass(nebulaFrag, { nebulaUniforms: this.uniforms });
  private readonly target = new SmallTarget((texture) => (this.sprite.texture = texture));
  /** How far the clouds have drifted on each axis, noise cells, each wrapped on its own. */
  private driftX = 0;
  private driftY = 0;

  constructor() {
    this.sprite.visible = false;
  }

  update(
    renderer: Renderer,
    on: boolean,
    cameraX: number,
    cameraY: number,
    width: number,
    height: number,
    seconds: number,
    still: boolean,
    fx: NebulaTuning,
    style: Style,
  ): void {
    this.sprite.visible = on;
    if (!on) return;
    const rt = this.target.fit(width, height, fx.nebulaRes);
    const cell = Math.max(1, fx.nebulaScale);
    if (!still) {
      const step = (fx.nebulaDrift * seconds) / cell;
      this.driftX = wrapPeriod(this.driftX + step, NOISE_PERIOD);
      this.driftY = wrapPeriod(this.driftY + step * DRIFT_Y, NOISE_PERIOD);
    }
    const u = this.uniforms.uniforms as Record<string, unknown>;
    const size = u.uSize as Float32Array;
    size[0] = width;
    size[1] = height;
    const offset = u.uOffset as Float32Array;
    offset[0] = noiseOffset(cameraX, fx.nebulaParallax, cell);
    offset[1] = noiseOffset(cameraY, fx.nebulaParallax, cell);
    const drift = u.uDrift as Float32Array;
    drift[0] = this.driftX;
    drift[1] = this.driftY;
    u.uScale = cell;
    u.uLayers = Math.max(1, Math.min(3, Math.round(fx.nebulaLayers)));
    u.uStrength = fx.nebulaStrength;
    unitOf(style.space, u.uSpace as Float32Array);
    unitOf(style.nebula[0], u.uColorA as Float32Array);
    unitOf(style.nebula[1], u.uColorB as Float32Array);
    unitOf(style.nebula[2], u.uColorC as Float32Array);
    this.pass.draw(renderer, rt);
    this.sprite.width = width;
    this.sprite.height = height;
  }

  destroy(): void {
    this.pass.destroy();
    this.target.destroy();
  }
}
