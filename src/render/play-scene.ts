import { Container, Graphics, Sprite } from 'pixi.js';
import { tuningSpec, type Tuning } from '../config/tuning';
import type { SwipeReading } from '../input/swipe';
import { createFlockSummary, createPreviewPath, type PreviewPath, type SimQueries } from '../sim';
import { followCamera, screenToWorldX, screenToWorldY, type Camera } from './camera';
import type { Display } from './display';
import type { FlockView } from './flock-view';
import {
  dotTexture,
  glowTexture,
  HELD_COOL,
  SPARK_GOLD,
  STAR_TILE,
  STAR_TINT,
  starTile,
} from './textures';

/**
 * The play screen in plain shapes (PH1.1, STD-D07), drawn as approved in mockups UI-001 rev 4
 * (sparks, star field) and UI-002 rev 2 (DEC-0032): while a finger is down the world dims and
 * the held sparks glow, a gold **thread** along the swipe shows its strength with a tick at
 * full, **dots** preview where the held sparks will go (hollow if lifting now would float
 * them), and a chevron shows the flock's current pull. After lifting, the last preview fades
 * as a ghost; a float sends a dashed pulse round what it floated.
 *
 * Layers, back to front: stars, world (sparks, then preview and chevron), swipe mark. The dim
 * fades what lies under it rather than covering the screen. PH1.1 holds every spark, so only
 * the stars dim; from PH1.2b sparks outside the grab dim too.
 */

/** The finger, as the scene needs it (input/gesture.ts). */
export interface AimInput {
  readonly active: boolean;
  readonly startX: number;
  readonly startY: number;
  readonly x: number;
  readonly y: number;
  readonly reading: Readonly<SwipeReading>;
}

export interface PlaySceneOptions {
  readonly display: Display;
  readonly queries: SimQueries;
  readonly tuning: Tuning;
  readonly flock: FlockView;
  readonly aim: AimInput;
  /** The loop's current time scale (eased), for the dim (CTL-04). */
  readonly timeScale: () => number;
  /** prefers-reduced-motion (STD-12). */
  readonly reducedMotion: () => boolean;
}

export interface PlayScene {
  readonly camera: Readonly<Camera>;
  /** World position of a screen point (CSS px), written into `out`. */
  screenToWorld(x: number, y: number, out: { x: number; y: number }): void;
  /** The finger lifted and `reading` was committed: leave a ghost, pulse a float. */
  committed(reading: Readonly<SwipeReading>): void;
  /** Draws a frame. `alpha` is how far past the last sim step; `seconds` is real time since the last frame. */
  draw(alpha: number, seconds: number): void;
  destroy(): void;
}

// Placeholder palette from the mockups, until the style tests (PH3).
const BACKGROUND = 0x05060f;
const INK = 0xe9e6f5;
const GOLD = 0xffd89a;
const COOL = 0xbfe6ff;
const DOT = 0xf4efff;

/** Spark glow size, CSS px (UI-001: 6.5 px half-length). */
const SPARK_SIZE = 13;
/** Held-spark glow: 1.3 × the spark, cool, up to 45% (UI-002). */
const HELD_SIZE = SPARK_SIZE * 1.3;
const HELD_ALPHA = 0.45;
const SPARK_ALPHA = 0.62;
/** How dark the world gets at full slow motion (UI-002, Dim world). */
const DIM_ALPHA = 0.25;
/** Star field moves at half the camera's speed (UI-002). */
const STAR_PARALLAX = 0.5;

/** Preview dots: the path has a point per sim step (120 Hz); a dot every 6th, from the 6th. */
const DOT_FIRST = 5;
const DOT_EVERY = 6;
const DOT_RADIUS = 2.4;
/** The ghost of the last preview fades over this many real seconds. */
const GHOST_SECONDS = 0.4;
/** Float pulse life, real seconds; shorter and without growing for reduced motion. */
const PULSE_SECONDS = 0.6;
const PULSE_SECONDS_REDUCED = 0.4;
/** Swipe mark: ring round the touch point, and the thread starts outside it. */
const TOUCH_RING = 14;

interface Pulse {
  x: number;
  y: number;
  radius: number;
  age: number;
}

export function createPlayScene(options: PlaySceneOptions): PlayScene {
  const { display, queries, tuning, flock, aim } = options;
  display.renderer.background.color = BACKGROUND;

  const sparkTexture = glowTexture(SPARK_GOLD);
  const heldTexture = glowTexture(HELD_COOL);

  // Stars are small sprites, one tile repeated to cover the screen and moved as a whole: a few
  // thousand pixels to fill per frame instead of the whole screen (phones are fill-bound).
  const starTexture = dotTexture();
  const tileStars = starTile();
  const stars = new Container({ label: 'stars' });
  const world = new Container({ label: 'world' });
  const sparks = new Container({ label: 'sparks', blendMode: 'add' });
  const aimLayer = new Graphics({ label: 'aim' });
  const marks = new Graphics({ label: 'swipe-mark' });
  const fullGlow = new Sprite({ texture: sparkTexture, anchor: 0.5, blendMode: 'add' });
  fullGlow.width = fullGlow.height = 32;
  fullGlow.alpha = 0.5;
  fullGlow.visible = false;
  world.addChild(sparks, aimLayer);
  const root = new Container({ label: 'play' });
  root.addChild(stars, world, marks, fullGlow);
  display.stage.addChildAt(root, 0);

  const sparkSprites: Sprite[] = [];
  const heldSprites: Sprite[] = [];
  const ensureSprites = (count: number): void => {
    while (sparkSprites.length < count) {
      const spark = new Sprite({ texture: sparkTexture, anchor: 0.5 });
      spark.width = spark.height = SPARK_SIZE;
      spark.alpha = SPARK_ALPHA;
      const held = new Sprite({ texture: heldTexture, anchor: 0.5 });
      held.width = held.height = HELD_SIZE;
      sparkSprites.push(spark);
      heldSprites.push(held);
      sparks.addChild(held, spark);
    }
  };

  const layout = (): void => {
    const { cssWidth: w, cssHeight: h } = display.size;
    // Enough tiles to cover the screen at any offset within one tile.
    const across = Math.ceil(w / STAR_TILE) + 1;
    const down = Math.ceil(h / STAR_TILE) + 1;
    for (const child of stars.removeChildren()) child.destroy();
    for (let tx = 0; tx < across; tx++) {
      for (let ty = 0; ty < down; ty++) {
        for (const star of tileStars) {
          const sprite = new Sprite({ texture: starTexture, anchor: 0.5, tint: STAR_TINT });
          sprite.position.set(star.x + tx * STAR_TILE, star.y + ty * STAR_TILE);
          sprite.width = sprite.height = star.radius * 2;
          sprite.alpha = star.alpha;
          stars.addChild(sprite);
        }
      }
    }
  };
  layout();
  const unsubscribeResize = display.onResize(layout);

  const camera: Camera = { x: 0, y: 0 };
  const summary = createFlockSummary();
  const horizonMax = tuningSpec.preview.horizon.max;
  const path = createPreviewPath(horizonMax, tuning.sim.hz);
  const ghost = createPreviewPath(horizonMax, tuning.sim.hz);
  let ghostAge = GHOST_SECONDS;
  let ghostHollow = false;
  const pulses: Pulse[] = [];
  let centreX = 0;
  let centreY = 0;
  // Start centred on the flock.
  queries.getFlockSummary(summary);
  camera.x = summary.x;
  camera.y = summary.y;

  const previewInto = (reading: Readonly<SwipeReading>, target: PreviewPath): void => {
    queries.previewPath(reading.angle, reading.isTap ? 0 : reading.strength, target);
  };

  return {
    camera,
    screenToWorld(x, y, out) {
      const { cssWidth: w, cssHeight: h } = display.size;
      out.x = screenToWorldX(camera, x, w);
      out.y = screenToWorldY(camera, y, h);
    },
    committed(reading) {
      previewInto(reading, ghost);
      ghostAge = 0;
      ghostHollow = reading.isTap;
      if (reading.isTap) {
        queries.getFlockSummary(summary);
        pulses.push({ x: centreX, y: centreY, radius: Math.max(16, summary.radius + 10), age: 0 });
      }
    },
    draw(alpha, seconds) {
      const { cssWidth: w, cssHeight: h } = display.size;
      const reduced = options.reducedMotion();
      const count = flock.count;
      ensureSprites(count);
      queries.getFlockSummary(summary);

      // Sparks, between the last two steps.
      centreX = 0;
      centreY = 0;
      const heldAlpha = aim.active ? HELD_ALPHA : 0;
      for (let i = 0; i < sparkSprites.length; i++) {
        const spark = sparkSprites[i];
        const held = heldSprites[i];
        if (!spark || !held) continue;
        const on = i < count;
        spark.visible = on;
        held.visible = on && heldAlpha > 0;
        if (!on) continue;
        const x = flock.x(i, alpha);
        const y = flock.y(i, alpha);
        spark.position.set(x, y);
        held.position.set(x, y);
        held.alpha = heldAlpha;
        centreX += x;
        centreY += y;
      }
      if (count > 0) {
        centreX /= count;
        centreY /= count;
      }

      // Camera, in real time so it glides while time is slowed (FLK-03).
      followCamera(camera, centreX, centreY, summary.velX, summary.velY, tuning.camera, seconds);
      world.position.set(w / 2 - camera.x, h / 2 - camera.y);
      // Wrapped to one tile, so the stars always cover the screen and precision holds.
      stars.position.set(
        wrapTile(-(camera.x - w / 2) * STAR_PARALLAX),
        wrapTile(-(camera.y - h / 2) * STAR_PARALLAX),
      );

      // Dim the world with slow motion (CTL-04, UI-002 Dim world).
      const slowFactor = tuning.time.slowFactor;
      const slow =
        slowFactor < 1 ? Math.min(1, Math.max(0, (1 - options.timeScale()) / (1 - slowFactor))) : 0;
      // Fading what lies under the dim matches a dark wash over a flat background, without
      // filling the whole screen again (phones are fill-bound). PH1.1: only the stars are under
      // it; from PH1.2b sparks outside the grab fade the same way.
      stars.alpha = 1 - DIM_ALPHA * slow;

      // Preview, ghost, chevron and pulses, in world space.
      aimLayer.clear();
      if (aim.active) {
        previewInto(aim.reading, path);
        drawDots(aimLayer, path, 1, aim.reading.isTap);
        drawChevron(aimLayer, centreX, centreY, summary.pullX, summary.pullY, tuning.gravity.full);
      }
      if (ghostAge < GHOST_SECONDS) {
        drawDots(aimLayer, ghost, 0.7 * (1 - ghostAge / GHOST_SECONDS), ghostHollow);
        ghostAge += seconds;
      }
      const pulseLife = reduced ? PULSE_SECONDS_REDUCED : PULSE_SECONDS;
      for (let k = pulses.length - 1; k >= 0; k--) {
        const pulse = pulses[k];
        if (!pulse) continue;
        pulse.age += seconds;
        if (pulse.age >= pulseLife) {
          pulses.splice(k, 1);
          continue;
        }
        const f = pulse.age / pulseLife;
        const radius = pulse.radius * (reduced ? 1 : 1 + 0.25 * f);
        dashedCircle(aimLayer, pulse.x, pulse.y, radius, 4, 5);
        aimLayer.stroke({ width: 1.5, color: COOL, alpha: 0.55 * (1 - f) });
      }

      // The swipe mark under the finger, in screen space (UI-002 Thread).
      marks.clear();
      fullGlow.visible = false;
      if (aim.active) drawThread(marks, fullGlow, aim, tuning.input.swipeFullLength);
    },
    destroy() {
      unsubscribeResize();
      root.destroy({ children: true });
      sparkTexture.destroy(true);
      heldTexture.destroy(true);
      starTexture.destroy(true);
    },
  };
}

/** An offset wrapped into (-STAR_TILE, 0]. */
function wrapTile(offset: number): number {
  const r = offset % STAR_TILE;
  return r > 0 ? r - STAR_TILE : r;
}

/** Preview dots, fading along the path; hollow for a float (UI-002 Dots). */
function drawDots(g: Graphics, path: PreviewPath, alpha: number, hollow: boolean): void {
  const n = path.count;
  for (let k = DOT_FIRST; k < n; k += DOT_EVERY) {
    const a = alpha * 0.9 * (1 - (k / n) * 0.75);
    g.circle(path.x[k] ?? 0, path.y[k] ?? 0, DOT_RADIUS);
    if (hollow) g.stroke({ width: 1.3, color: DOT, alpha: a });
    else g.fill({ color: DOT, alpha: a });
  }
}

/**
 * The flock's current pull while aiming: a double chevron pointing along it, bigger for a
 * stronger pull, or a dashed ring when it is floating (UI-002).
 */
function drawChevron(
  g: Graphics,
  x: number,
  y: number,
  pullX: number,
  pullY: number,
  full: number,
): void {
  const s = Math.hypot(pullX, pullY) / full;
  if (s < 0.05) {
    dashedCircle(g, x, y, 9, 3, 4);
    g.stroke({ width: 2, color: COOL, alpha: 0.55 });
    return;
  }
  const a = Math.atan2(pullY, pullX);
  const z = 9 + 7 * Math.min(1, s);
  chevronPath(g, x, y, a, z);
  g.stroke({ width: 5, color: BACKGROUND, alpha: 0.7, cap: 'round', join: 'round' });
  chevronPath(g, x, y, a, z);
  g.stroke({ width: 2, color: COOL, alpha: 0.9, cap: 'round', join: 'round' });
}

/** Two chevrons of size `z` pointing along angle `a`, centred near `(x, y)`. */
function chevronPath(g: Graphics, x: number, y: number, a: number, z: number): void {
  for (let n = 0; n < 2; n++) {
    const offset = n === 0 ? -z * 0.5 : z * 0.25;
    const tx = x + Math.cos(a) * offset;
    const ty = y + Math.sin(a) * offset;
    g.moveTo(tx + Math.cos(a + 2.4) * z * 0.7, ty + Math.sin(a + 2.4) * z * 0.7)
      .lineTo(tx, ty)
      .lineTo(tx + Math.cos(a - 2.4) * z * 0.7, ty + Math.sin(a - 2.4) * z * 0.7);
  }
}

/** The thread: a gold gauge along the swipe, with a tick at full strength (UI-002 Thread). */
function drawThread(g: Graphics, glow: Sprite, aim: AimInput, fullLength: number): void {
  const { startX: sx, startY: sy } = aim;
  const dx = aim.x - sx;
  const dy = aim.y - sy;
  const l = Math.hypot(dx, dy);
  const s = aim.reading.strength;
  g.circle(sx, sy, TOUCH_RING).stroke({ width: 1.5, color: INK, alpha: 0.35 });
  if (l > TOUCH_RING) {
    g.moveTo(sx + (dx / l) * TOUCH_RING, sy + (dy / l) * TOUCH_RING)
      .lineTo(aim.x, aim.y)
      .stroke({ width: 1.5, color: INK, alpha: 0.22 });
  }
  if (s <= 0 || l === 0) return;
  const ux = dx / l;
  const uy = dy / l;
  const gauge = Math.min(l, fullLength);
  const full = s >= 1;
  g.moveTo(sx + ux * TOUCH_RING, sy + uy * TOUCH_RING)
    .lineTo(sx + ux * gauge, sy + uy * gauge)
    .stroke({ width: 1.5 + 3 * s, color: GOLD, alpha: 0.85, cap: 'round' });
  const tx = sx + ux * fullLength;
  const ty = sy + uy * fullLength;
  g.moveTo(tx - uy * 8, ty + ux * 8)
    .lineTo(tx + uy * 8, ty - ux * 8)
    .stroke({ width: 2, color: GOLD, alpha: full ? 0.95 : 0.35, cap: 'round' });
  if (full) {
    glow.position.set(tx, ty);
    glow.visible = true;
  }
}

/** Adds a dashed circle to `g`'s current path; stroke it afterwards. */
function dashedCircle(
  g: Graphics,
  x: number,
  y: number,
  radius: number,
  dash: number,
  gap: number,
): void {
  const circumference = Math.PI * 2 * radius;
  const pieces = Math.max(4, Math.floor(circumference / (dash + gap)));
  const step = (Math.PI * 2) / pieces;
  const on = step * (dash / (dash + gap));
  for (let p = 0; p < pieces; p++) {
    const a = p * step;
    g.moveTo(x + Math.cos(a) * radius, y + Math.sin(a) * radius);
    g.arc(x, y, radius, a, a + on);
  }
}
