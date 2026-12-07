/**
 * The play camera (FLK-03): a point in the world that sits at the centre of the screen and
 * eases toward a little ahead of the flock, in real time, so it keeps moving smoothly while
 * time is slowed. Ported from the approved mockups (UI-001, UI-002).
 *
 * PH1.1 follows the whole flock (one spark); PH1.4 makes it follow the main group.
 */
export interface Camera {
  /** World point at the centre of the screen, px. */
  x: number;
  y: number;
}

export interface CameraFollow {
  /** Seconds of look-ahead along the target's velocity (`camera.lookAhead`). */
  readonly lookAhead: number;
  /** How quickly the camera catches up, per second (`camera.follow`). */
  readonly follow: number;
}

/** Moves `camera` toward `(x, y) + velocity × lookAhead` over `seconds` of real time. */
export function followCamera(
  camera: Camera,
  x: number,
  y: number,
  velX: number,
  velY: number,
  settings: CameraFollow,
  seconds: number,
): void {
  const k = 1 - Math.exp(-settings.follow * Math.max(0, seconds));
  camera.x += (x + velX * settings.lookAhead - camera.x) * k;
  camera.y += (y + velY * settings.lookAhead - camera.y) * k;
}

/** Screen x (CSS px) of world `x`, for a screen `width` wide. */
export const worldToScreenX = (camera: Camera, x: number, width: number): number =>
  x - camera.x + width / 2;
export const worldToScreenY = (camera: Camera, y: number, height: number): number =>
  y - camera.y + height / 2;
/** World x of screen `x` (CSS px). */
export const screenToWorldX = (camera: Camera, x: number, width: number): number =>
  x + camera.x - width / 2;
export const screenToWorldY = (camera: Camera, y: number, height: number): number =>
  y + camera.y - height / 2;
