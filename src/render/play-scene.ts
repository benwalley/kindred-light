import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import { tuningSpec, type Tuning } from '../config/tuning';
import type { SwipeReading } from '../input/swipe';
import { createHeadingPath, createLeaderSummary, type SimQueries } from '../sim';
import {
  clampZoom,
  createCamera,
  worldToScreenX,
  worldToScreenY,
  zoomBy,
  type Camera,
} from './camera';
import type { Display } from './display';
import type { FlockView } from './flock-view';
import {
  CORE_WHITE,
  dotTexture,
  glowTexture,
  LEADER_GOLD,
  RUSH_AMBER,
  SPARK_GOLD,
  STAR_TILE,
  STAR_TINT,
  starTile,
} from './textures';

/**
 * The play screen in Lead, in plain shapes (PH1.7, STD-D07), drawn as approved in mockup
 * UI-003 rev 2 (DEC-0038) on the UI-001 rev 4 look:
 *
 * - Your **leader** glows warm gold in the middle of the screen, the camera on it (FLK-03),
 *   and turns amber as it goes past the safe speed (FLK-84).
 * - Its **followers** (PH1.8, FLK-80) are softer gold sparks, drawn under it.
 * - The **heading line**: faint dots where you coast in the next 1.6 s (sim/heading.ts).
 * - The **speed ring** round you fills with speed, cool up to the safe-speed tick and amber
 *   past it.
 * - While swiping: a **gold arrow** from you shows the push, a faint dashed line your new
 *   heading, and the **thread** under the finger shows the swipe's strength with a tick at full
 *   length. Each push leaves a gold ring where it happened.
 *
 * Layers, back to front: stars (half the camera's speed), the heading line, sparks, then the
 * ring and marks. Everything is placed in screen px, so zoom changes spacing, not line widths.
 * Nothing fills the whole screen each frame (phones are fill-bound, PERF-02).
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
  /** prefers-reduced-motion (STD-12). */
  readonly reducedMotion: () => boolean;
}

export interface PlayScene {
  readonly camera: Readonly<Camera>;
  /** Zooms by `factor` (above 1 is closer), within `camera.zoomMin` to `camera.zoomMax`. */
  zoomBy(factor: number): void;
  /** The leader was just pushed with this strength: leave a ring where it is. */
  pushed(strength: number): void;
  /** Draws a frame. `alpha` is how far past the last sim step; `seconds` is real time since the last frame. */
  draw(alpha: number, seconds: number): void;
  destroy(): void;
}

// Placeholder palette from the mockups, until the style tests (PH3).
const BACKGROUND = 0x05060f;
const INK = 0xe9e6f5;
const GOLD = 0xffd89a;
const COOL = 0xbfe6ff;
const AMBER = 0xffb070;

/** Follower glow, half-size in screen px at zoom 1, never under the floor (UI-001, UI-003). */
const SPARK_HALF = 6.5;
const SPARK_HALF_FLOOR = 2.6;
const SPARK_ALPHA = 0.62;
/** The leader: glow and core half-sizes at zoom 1, shrinking no further than 0.8 × (UI-003). */
const LEADER_HALF = 22;
const LEADER_ALPHA = 0.55;
const CORE_HALF = 8;
const CORE_ALPHA = 0.95;
const RUSH_HALF = 26;
const RUSH_ALPHA = 0.5;
const LEADER_MIN_SCALE = 0.8;
/** Star field moves at half the camera's speed (UI-001). */
const STAR_PARALLAX = 0.5;

/** Heading line: only above this speed; a dot every 12 steps (0.1 s), fading (UI-003). */
const HEADING_MIN_SPEED = 8;
const HEADING_DOT_EVERY = 12;
const HEADING_DOT_RADIUS = 1.8;
const HEADING_DOT_ALPHA = 0.5 * 0.55;
/** Speed ring radius and width, screen px; the safe-speed tick reaches 6 px either side. */
const RING_RADIUS = 24;
const RING_WIDTH = 3;
const RING_TICK = 6;
/** Push arrow: starts this far from you, grows with strength (UI-003). */
const ARROW_GAP = 12;
const ARROW_BASE = 18;
const ARROW_GROWTH = 60;
/** The dashed new-heading line is this many seconds of the new velocity long. */
const NEW_HEADING_SECONDS = 0.45;
/** Thread: ring round the touch point; the gauge starts outside it (UI-002, UI-003). */
const TOUCH_RING = 12;
/** Push ring life, real seconds; drawn 80% as large with reduced motion. */
const PUSH_RING_SECONDS = 0.6;

interface PushRing {
  x: number;
  y: number;
  strength: number;
  age: number;
}

export function createPlayScene(options: PlaySceneOptions): PlayScene {
  const { display, queries, tuning, flock, aim } = options;
  display.renderer.background.color = BACKGROUND;

  const sparkTexture = glowTexture(SPARK_GOLD);
  const leaderTexture = glowTexture(LEADER_GOLD);
  const coreTexture = glowTexture(CORE_WHITE);
  const rushTexture = glowTexture(RUSH_AMBER);
  const glow = (texture: Texture, alpha: number): Sprite =>
    new Sprite({ texture, anchor: 0.5, alpha });

  // Stars are small sprites, one tile repeated to cover the screen and moved as a whole: a few
  // thousand pixels to fill per frame instead of the whole screen (phones are fill-bound).
  const starTexture = dotTexture();
  const tileStars = starTile();
  const stars = new Container({ label: 'stars' });
  const under = new Graphics({ label: 'heading' });
  const sparks = new Container({ label: 'sparks', blendMode: 'add' });
  const leaderGlow = glow(leaderTexture, LEADER_ALPHA);
  const leaderCore = glow(coreTexture, CORE_ALPHA);
  const leaderRush = glow(rushTexture, 0);
  const marks = new Graphics({ label: 'marks' });
  const root = new Container({ label: 'play' });
  root.addChild(stars, under, sparks, marks);
  display.stage.addChildAt(root, 0);

  const followers: Sprite[] = [];
  sparks.addChild(leaderGlow, leaderRush, leaderCore);
  const ensureFollowers = (count: number): void => {
    if (followers.length >= count) return;
    while (followers.length < count) {
      const spark = glow(sparkTexture, SPARK_ALPHA);
      followers.push(spark);
      sparks.addChild(spark);
    }
    // The leader is drawn over its followers.
    sparks.addChild(leaderGlow, leaderRush, leaderCore);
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

  const camera = createCamera();
  const leader = createLeaderSummary();
  const heading = createHeadingPath(tuningSpec.lead.headingHorizon.max, tuning.sim.hz);
  const rings: PushRing[] = [];
  // Start on the leader.
  queries.getLeader(leader);
  camera.x = leader.x;
  camera.y = leader.y;

  return {
    camera,
    zoomBy(factor) {
      zoomBy(camera, factor, tuning.camera);
    },
    pushed(strength) {
      queries.getLeader(leader);
      rings.push({ x: leader.x, y: leader.y, strength, age: 0 });
    },
    draw(alpha, seconds) {
      const { cssWidth: w, cssHeight: h } = display.size;
      const reduced = options.reducedMotion();
      camera.zoom = clampZoom(camera.zoom, tuning.camera);
      const zoom = camera.zoom;
      queries.getLeader(leader);
      const li = leader.index;

      // The camera sits on the leader, drawn between the last two steps (FLK-03).
      const lx = li >= 0 ? flock.x(li, alpha) : leader.x;
      const ly = li >= 0 ? flock.y(li, alpha) : leader.y;
      camera.x = lx;
      camera.y = ly;
      const sx = (x: number): number => worldToScreenX(camera, x, w);
      const sy = (y: number): number => worldToScreenY(camera, y, h);
      const lsx = sx(lx);
      const lsy = sy(ly);

      // Wrapped to one tile, so the stars always cover the screen and precision holds.
      stars.position.set(
        wrapTile(-camera.x * STAR_PARALLAX * zoom),
        wrapTile(-camera.y * STAR_PARALLAX * zoom),
      );

      // Followers, then the leader.
      const count = flock.count;
      ensureFollowers(count);
      const half = Math.max(SPARK_HALF * zoom, SPARK_HALF_FLOOR);
      for (let i = 0; i < followers.length; i++) {
        const spark = followers[i];
        if (!spark) continue;
        spark.visible = i < count && i !== li;
        if (!spark.visible) continue;
        spark.position.set(sx(flock.x(i, alpha)), sy(flock.y(i, alpha)));
        spark.width = spark.height = half * 2;
      }
      const scale = Math.max(zoom, LEADER_MIN_SCALE);
      const top = tuning.lead.topSpeed;
      const safe = tuning.send.safeSpeed;
      const rush = clamp01((leader.speed - safe) / Math.max(1, top - safe));
      leaderGlow.visible = leaderCore.visible = li >= 0;
      leaderRush.visible = li >= 0 && rush > 0;
      leaderGlow.position.set(lsx, lsy);
      leaderGlow.width = leaderGlow.height = LEADER_HALF * 2 * scale;
      leaderCore.position.set(lsx, lsy);
      leaderCore.width = leaderCore.height = CORE_HALF * 2 * scale;
      leaderRush.position.set(lsx, lsy);
      leaderRush.width = leaderRush.height = RUSH_HALF * 2 * scale;
      leaderRush.alpha = rush * RUSH_ALPHA;

      // The heading line, moved by how far the drawn leader is from its last step, so the dots
      // stay steady between steps.
      under.clear();
      if (li >= 0 && leader.speed > HEADING_MIN_SPEED) {
        queries.headingPath(heading);
        const shiftX = lx - leader.x;
        const shiftY = ly - leader.y;
        const radius = (HEADING_DOT_RADIUS * zoom) / Math.max(zoom, 0.6);
        const dots = heading.count / 4;
        for (let k = HEADING_DOT_EVERY - 1; k < heading.count; k += HEADING_DOT_EVERY) {
          const fade = 1 - (k + 1) / 4 / (dots + 4);
          under
            .circle(sx((heading.x[k] ?? 0) + shiftX), sy((heading.y[k] ?? 0) + shiftY), radius)
            .fill({ color: INK, alpha: HEADING_DOT_ALPHA * fade });
        }
      }

      marks.clear();
      if (li >= 0) drawSpeedRing(marks, lsx, lsy, leader.speed / top, safe / top);
      if (li >= 0 && aim.active && !aim.reading.isTap) {
        drawPush(marks, lsx, lsy, leader, aim.reading, tuning.lead, zoom);
      }
      if (aim.active && !aim.reading.isTap) drawThread(marks, aim, tuning.input.swipeFullLength);

      for (let k = rings.length - 1; k >= 0; k--) {
        const ring = rings[k];
        if (!ring) continue;
        ring.age += seconds;
        if (ring.age >= PUSH_RING_SECONDS) {
          rings.splice(k, 1);
          continue;
        }
        const f = ring.age / PUSH_RING_SECONDS;
        const radius = (14 + 22 * f * (0.5 + ring.strength)) * (reduced ? 0.8 : 1);
        marks
          .circle(sx(ring.x), sy(ring.y), radius)
          .stroke({ width: 1.5, color: GOLD, alpha: 0.7 * (1 - f) });
      }
    },
    destroy() {
      unsubscribeResize();
      root.destroy({ children: true });
      for (const texture of [sparkTexture, leaderTexture, coreTexture, rushTexture, starTexture]) {
        texture.destroy(true);
      }
    },
  };
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/** An offset wrapped into (-STAR_TILE, 0]. */
function wrapTile(offset: number): number {
  const r = offset % STAR_TILE;
  return r > 0 ? r - STAR_TILE : r;
}

/**
 * The speed ring round the leader (UI-003): a faint track, filled clockwise from the top with
 * speed (`f`, share of top speed), cool up to the safe speed (`fs`) and amber past it, with a
 * tick at the safe speed.
 */
function drawSpeedRing(g: Graphics, x: number, y: number, f: number, fs: number): void {
  const R = RING_RADIUS;
  const a0 = -Math.PI / 2;
  const full = Math.PI * 2;
  const speed = clamp01(f);
  const safe = clamp01(fs);
  g.circle(x, y, R).stroke({ width: RING_WIDTH, color: 0xffffff, alpha: 0.1 });
  if (speed > 0.01) {
    const coolEnd = a0 + full * Math.min(speed, safe);
    g.moveTo(x + Math.cos(a0) * R, y + Math.sin(a0) * R)
      .arc(x, y, R, a0, coolEnd)
      .stroke({ width: RING_WIDTH, color: COOL, alpha: 0.7, cap: 'round' });
    if (speed > safe) {
      g.moveTo(x + Math.cos(coolEnd) * R, y + Math.sin(coolEnd) * R)
        .arc(x, y, R, coolEnd, a0 + full * speed)
        .stroke({ width: RING_WIDTH, color: AMBER, alpha: 0.95, cap: 'round' });
    }
  }
  const ta = a0 + full * safe;
  g.moveTo(x + Math.cos(ta) * (R - RING_TICK), y + Math.sin(ta) * (R - RING_TICK))
    .lineTo(x + Math.cos(ta) * (R + RING_TICK), y + Math.sin(ta) * (R + RING_TICK))
    .stroke({ width: 1.5, color: INK, alpha: 0.8, cap: 'round' });
}

/**
 * While swiping (UI-003): a gold arrow from the leader along the push, longer and thicker for
 * a stronger one, and a faint dashed line along the heading the push would give.
 */
function drawPush(
  g: Graphics,
  x: number,
  y: number,
  leader: { velX: number; velY: number },
  reading: Readonly<SwipeReading>,
  lead: Tuning['lead'],
  zoom: number,
): void {
  const s = reading.strength;
  const ux = Math.cos(reading.angle);
  const uy = Math.sin(reading.angle);
  const length = ARROW_BASE + ARROW_GROWTH * s;
  const x1 = x + ux * length;
  const y1 = y + uy * length;
  g.moveTo(x + ux * ARROW_GAP, y + uy * ARROW_GAP)
    .lineTo(x1, y1)
    .stroke({ width: 2 + 3 * s, color: GOLD, alpha: 0.9, cap: 'round' });
  const a = reading.angle;
  const head = 7 + 5 * s;
  g.poly([
    x1 + Math.cos(a) * head,
    y1 + Math.sin(a) * head,
    x1 + Math.cos(a + 2.5) * head,
    y1 + Math.sin(a + 2.5) * head,
    x1 + Math.cos(a - 2.5) * head,
    y1 + Math.sin(a - 2.5) * head,
  ]).fill({ color: GOLD, alpha: 0.9 });

  let nx = leader.velX + ux * s * lead.thrust;
  let ny = leader.velY + uy * s * lead.thrust;
  const speed = Math.hypot(nx, ny);
  if (speed > lead.topSpeed) {
    nx *= lead.topSpeed / speed;
    ny *= lead.topSpeed / speed;
  }
  dashedLine(
    g,
    x,
    y,
    x + nx * NEW_HEADING_SECONDS * zoom,
    y + ny * NEW_HEADING_SECONDS * zoom,
    3,
    5,
  );
  g.stroke({ width: 1.5, color: GOLD, alpha: 0.35, cap: 'round' });
}

/** The thread: a gold gauge along the swipe, with a tick at full length (UI-002, UI-003). */
function drawThread(g: Graphics, aim: AimInput, fullLength: number): void {
  const { startX: sx, startY: sy } = aim;
  const s = aim.reading.strength;
  const l = aim.reading.length;
  g.circle(sx, sy, TOUCH_RING).stroke({ width: 1.5, color: INK, alpha: 0.3 });
  if (s <= 0 || l === 0) return;
  const ux = Math.cos(aim.reading.angle);
  const uy = Math.sin(aim.reading.angle);
  const gauge = Math.min(l, fullLength);
  g.moveTo(sx + ux * TOUCH_RING, sy + uy * TOUCH_RING)
    .lineTo(sx + ux * gauge, sy + uy * gauge)
    .stroke({ width: 1.5 + 3 * s, color: GOLD, alpha: 0.85, cap: 'round' });
  const tx = sx + ux * fullLength;
  const ty = sy + uy * fullLength;
  g.moveTo(tx - uy * 8, ty + ux * 8)
    .lineTo(tx + uy * 8, ty - ux * 8)
    .stroke({ width: 2, color: GOLD, alpha: s >= 1 ? 0.95 : 0.35, cap: 'round' });
}

/** Adds a dashed line to `g`'s current path; stroke it afterwards. */
function dashedLine(
  g: Graphics,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  dash: number,
  gap: number,
): void {
  const length = Math.hypot(x1 - x0, y1 - y0);
  if (length === 0) return;
  const ux = (x1 - x0) / length;
  const uy = (y1 - y0) / length;
  for (let d = 0; d < length; d += dash + gap) {
    const e = Math.min(length, d + dash);
    g.moveTo(x0 + ux * d, y0 + uy * d).lineTo(x0 + ux * e, y0 + uy * e);
  }
}
