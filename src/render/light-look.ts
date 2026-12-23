/**
 * How a spark's light shows, as plain numbers the play scene draws with (pulled out of it for
 * the PH2 gate, so the look's rules have unit tests).
 *
 * - **Shrink** (LGT-09, UI-011, DEC-0083): a spark with less light is drawn smaller, down to
 *   `shrinkTo` of its size with none, and dimmer, down to `dimTo`.
 * - **Seen as it happens** (LGT-06): the drawn light eases to the sim's at `showEase` a second,
 *   so a loss shows as a quick shrink instead of a jump.
 * - **Glimmer** (LGT-12, UI-013, DEC-0094): while a spark's drawn light is still rising to the
 *   sim's by more than `GLIMMER_RISE`, it is healing and its glimmer eases in at `GLIMMER_IN` a
 *   second; once it stops rising the glimmer eases out at `GLIMMER_OUT`.
 * - **Halo** (LGT-14, UI-014, DEC-0097): how full the pool's halo is drawn, 0 to 1.
 * - **Rush** (FLK-84, LGT-07, UI-003): how far past the safe speed a spark is, 0 to 1 at top speed.
 */

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/** The drawn light must rise this much in a frame (of 0 to 1) for the spark to be healing. */
export const GLIMMER_RISE = 0.0005;
/** The glimmer eases in and out at these rates a second. */
export const GLIMMER_IN = 2;
export const GLIMMER_OUT = 1.2;

/** How big a spark with `lit` of its light (0 to 1) is drawn, of its full size (LGT-09). */
export function lightSize(lit: number, shrinkTo: number): number {
  return shrinkTo + (1 - shrinkTo) * clamp01(lit);
}

/** How bright a spark with `lit` of its light (0 to 1) is drawn, of its full brightness (LGT-09). */
export function lightDim(lit: number, dimTo: number): number {
  return dimTo + (1 - dimTo) * clamp01(lit);
}

/**
 * One frame of `seconds`: each spark's drawn light (`shown`, 0 to 1) eases to its sim light
 * (`light`, 0 to `max`) at `showEase` a second (LGT-06), and its glimmer (`glim`, 0 to 1) eases
 * in while the drawn light is rising, out once it isn't (LGT-12). Allocation-free.
 */
export function easeShownLight(
  shown: Float32Array,
  glim: Float32Array,
  light: ArrayLike<number>,
  count: number,
  seconds: number,
  showEase: number,
  max: number,
): void {
  const ease = Math.min(1, seconds * showEase);
  const glimIn = Math.min(1, seconds * GLIMMER_IN);
  const glimOut = Math.min(1, seconds * GLIMMER_OUT);
  for (let i = 0; i < count; i++) {
    const was = shown[i] ?? 1;
    const target = (light[i] ?? max) / max;
    shown[i] = was + (target - was) * ease;
    const g = glim[i] ?? 0;
    glim[i] = target - was > GLIMMER_RISE ? g + (1 - g) * glimIn : g - g * glimOut;
  }
}

/** How full the pool's halo is drawn (LGT-14): 0 empty, 1 at `fullLook` light and above. */
export function poolFill(pool: number, fullLook: number): number {
  return Math.sqrt(clamp01(pool / Math.max(1, fullLook)));
}

/** How much a spark at `speed` is rushing (FLK-84, LGT-07): 0 to the safe speed, 1 at top speed. */
export function rushOf(speed: number, safe: number, top: number): number {
  return clamp01((speed - safe) / Math.max(1, top - safe));
}
