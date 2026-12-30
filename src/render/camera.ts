/**
 * The play camera: a world point at the centre of the screen and a zoom. In Lead it sits on
 * the leader of the group you fly, so it stays in the middle while space moves around it (FLK-03); in Send
 * it is free: a drag moves it and a pinch zooms about the fingers (PH1.9). The camera is view
 * state, never a sim command (CTL-08, CTL-17).
 */
export interface Camera {
  /** World point at the centre of the screen, px. */
  x: number;
  y: number;
  /** Screen px per world px: above 1 is closer, below 1 farther out. */
  zoom: number;
}

export interface ZoomRange {
  /** Farthest out (`camera.zoomMin`). */
  readonly zoomMin: number;
  /** Closest in (`camera.zoomMax`). */
  readonly zoomMax: number;
}

/** A camera at the world's origin, at `zoom` (1 unless given; play starts at `camera.zoomStart`). */
export function createCamera(zoom = 1): Camera {
  return { x: 0, y: 0, zoom };
}

/** Multiplies the zoom by `factor`, kept inside the range (CTL-17). */
export function zoomBy(camera: Camera, factor: number, range: ZoomRange): void {
  if (!(factor > 0) || !Number.isFinite(factor)) return;
  camera.zoom = clampZoom(camera.zoom * factor, range);
}

/**
 * Zooms by `factor` about screen point `x`, `y` (CSS px) of a `width` × `height` screen: the
 * world point under it stays under it (Send, CTL-17).
 */
export function zoomAt(
  camera: Camera,
  factor: number,
  x: number,
  y: number,
  width: number,
  height: number,
  range: ZoomRange,
): void {
  if (!(factor > 0) || !Number.isFinite(factor)) return;
  const wx = screenToWorldX(camera, x, width);
  const wy = screenToWorldY(camera, y, height);
  camera.zoom = clampZoom(camera.zoom * factor, range);
  camera.x = wx - (x - width / 2) / camera.zoom;
  camera.y = wy - (y - height / 2) / camera.zoom;
}

/** Moves the camera with a finger that moved `dx`, `dy` screen px (Send). */
export function pan(camera: Camera, dx: number, dy: number): void {
  camera.x -= dx / camera.zoom;
  camera.y -= dy / camera.zoom;
}

/** `zoom` kept inside the range; a range edited upside down keeps the farthest-out end. */
export function clampZoom(zoom: number, range: ZoomRange): number {
  return Math.max(range.zoomMin, Math.min(Math.max(range.zoomMin, range.zoomMax), zoom));
}

/** Screen x (CSS px) of world `x`, for a screen `width` wide. */
export const worldToScreenX = (camera: Camera, x: number, width: number): number =>
  (x - camera.x) * camera.zoom + width / 2;
export const worldToScreenY = (camera: Camera, y: number, height: number): number =>
  (y - camera.y) * camera.zoom + height / 2;
/** World x of screen `x` (CSS px). */
export const screenToWorldX = (camera: Camera, x: number, width: number): number =>
  (x - width / 2) / camera.zoom + camera.x;
export const screenToWorldY = (camera: Camera, y: number, height: number): number =>
  (y - height / 2) / camera.zoom + camera.y;
