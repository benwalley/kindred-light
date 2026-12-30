import { Container, Graphics, RendererType, Sprite, type Texture } from 'pixi.js';
import { tuningSpec, type Tuning } from '../config/tuning';
import type { SwipeReading } from '../input/swipe';
import { slowFling, type FlingVelocity } from '../input/fling';
import {
  createGroupList,
  createHeadingPath,
  createLeaderSummary,
  createMoteList,
  createOrderSummary,
  createRockList,
  LIGHT_MAX,
  MAX_GROUPS,
  outOfPlay,
  sightRadius,
  START_PLANET_LOOK,
  type GroupList,
  type PlayMode,
  type SimQueries,
} from '../sim';
import {
  clampZoom,
  createCamera,
  pan,
  screenToWorldX,
  screenToWorldY,
  worldToScreenX,
  worldToScreenY,
  zoomAt,
  zoomBy,
  type Camera,
} from './camera';
import type { Display } from './display';
import type { FlockView } from './flock-view';
import { groupColour } from './group-colours';
import { easeShownLight, lightDim, lightSize, poolFill, rushOf } from './light-look';
import { createHud } from './hud';
import { createBeaconMoment, createBeaconsLayer } from './beacons-layer';
import { createDarkness } from './effects/darkness';
import { createSmokeWaves } from './effects/smoke-wave';
import { createHomeLayer } from './home-layer';
import { createRocksLayer } from './rocks-layer';
import { createMapMarks, type MapMark } from './map/map-marks';
import { mapness, zoomRange } from './map/map-view';
import { createEffects, type SkyDraws } from './effects/effects';
import type { Tier } from './quality/tiers';
import {
  CORE_WHITE,
  dotTexture,
  glowTexture,
  HALO_LILAC,
  HALO_RADII,
  haloTexture,
  HEARTH_HUE,
  LEADER_GOLD,
  PLANET_HUES,
  RING_PLANET_HUES,
  RING_PLANET_LIGHT,
  ROCK_HUE,
  planetTexture,
  RUSH_AMBER,
  softGlowTexture,
  SPARK_GOLD,
  sparkDotTexture,
  WAVE_COOL,
  START_PLANET_HUE,
  STAR_TILE,
  STAR_TINT,
  starTile,
} from './textures';

/**
 * The play screen in plain shapes (PH1.7 to PH1.10, STD-D07), drawn as approved in mockup
 * UI-003 rev 2 (DEC-0038) on the UI-001 rev 4 look:
 *
 * - **Planets** (PH1.10): dark discs lit faintly in one of three hues from the upper left,
 *   with a thin outline, and a faint lilac **halo** out to 2.6 radii showing their pull
 *   (WLD-43), fainter with less pull. The planet near the start is warm, with a soft glow (home
 *   goes there in PH4.4). Zoomed far out, outlines strengthen and halos fade (the map).
 * - Your **leader** glows warm gold, and turns amber as it goes past the safe speed (FLK-84).
 * - Its **followers** (PH1.8, FLK-80) are softer gold sparks, drawn under it. Each warms to
 *   amber past the safe speed too, so rushing reads on the whole flock (FLK-84).
 * - **Hits** (PH1.10): a spark that hits a planet faster than `impact.soft` flashes amber and
 *   leaves a ring where it hit, red and larger above `impact.hard`. Slower touches show nothing.
 *   Since PH2.2 such a hit knocks the spark loose and a red one costs light (DEC-0089).
 * - **Going out** (PH2.2, UI-003, DEC-0089): a spark that went out swells to twice its size in
 *   amber and fades over a second where it was, then is gone; it is never drawn again.
 * - The **heading line** ends where you would hit a planet, with a cross: pale if the hit
 *   would be gentle, amber past `impact.soft`, red past `impact.hard` (FLK-84).
 * - **Lead:** the camera stays on the leader (FLK-03). The **heading line**: faint dots where you
 *   coast in the next 1.6 s (sim/heading.ts). The **speed ring** round you fills with speed,
 *   cool up to the safe-speed tick and amber past it. While swiping: a **gold arrow** from you
 *   shows the push, a faint dashed line your new heading, and the **thread** under the finger
 *   shows the swipe's strength with a tick at full length. Each push leaves a gold ring.
 * - **Send** (PH1.9): the camera is free (drag, pinch). The selected group glows cool, with a
 *   cool ring round you. A tap leaves a cool ring where it sent the group; until it arrives, a
 *   dashed gold line runs from you to a pulsing gold ring there. When you are off screen, a
 *   gold arrow at the edge points to you; tap it to glide back.
 * - **The map** (PH4.6, CTL-17, UI-020 rev 2, DEC-0125): past `map.from` the pinch goes on out to
 *   `map.zoomMin`; your sparks, beacons and marks fade and the map's marks take over
 *   (map/map-marks.ts), planets stay as dots, the dark shows only where you have been (drawn
 *   coarser, effects/darkness.ts) and the ground you have seen is faintly lifted. On the map a
 *   drag moves the camera in Lead too; pinching back in, or Back to you, returns it to your leader.
 * - **Switching** (CTL-18): a ripple where you double tapped, plus the HUD's label, chip and
 *   corner marks (render/hud.ts).
 * - **Light** (PH2.1, UI-011 Shrink, DEC-0083): a spark losing light shrinks to `light.shrinkTo`
 *   of its size and dims to `light.dimTo`, its short glow and whiteness going out with it, so a
 *   nearly spent spark is a small bare dot. Your spark shows its own light the same way. The
 *   drawn light eases to the sim's at `light.showEase`, so a loss is seen as it happens (LGT-06).
 *
 * Layers, back to front: the space behind the flock (PH3.2, UI-015 rev 7: one full-screen pass
 * and its depth stars, effects.ts) or, with it off, the star tile (half the camera's speed), the
 * heading and destination lines, selection glows, sparks, then the rings and marks. Everything is
 * placed in screen px, so zoom changes spacing, not line widths. Apart from the sky, nothing
 * fills the whole screen each frame (phones are fill-bound, PERF-02).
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
  /** Where the HUD's DOM goes (the game's element). */
  readonly host: HTMLElement;
  readonly queries: SimQueries;
  readonly tuning: Tuning;
  readonly flock: FlockView;
  readonly aim: AimInput;
  /** prefers-reduced-motion (STD-12). */
  readonly reducedMotion: () => boolean;
  /** The quality tier to draw at (PH3.3, DEC-0104); T3 if not given. */
  readonly tier?: () => Tier;
  /** The Journal glyph's middle on screen, which found crystals fly to (PH4.7); if any. */
  readonly glyphAt?: () => { x: number; y: number } | undefined;
}

/** The split card's preview (UI-007). */
export interface SplitPreview {
  readonly group: number;
  /** 1 for each spark that would split off. */
  readonly chosen: Uint8Array;
  readonly newColour: number;
  /** Where the new group would go, world px, and how wide it would be. */
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

/** A hold that would send, or the open chooser (UI-007). */
export interface HoldPreview {
  /** The point: screen px for a hold, world px for the chooser. */
  readonly x: number;
  readonly y: number;
  readonly world: boolean;
  /** The groups that would go. */
  readonly groups: readonly number[];
}

/** Where a group's marker is, and the group, screen px. */
export interface MarkerPlace {
  x: number;
  y: number;
  gx: number;
  gy: number;
  r: number;
}

/** The sky's draws (effects.ts) and the star tile under it, for checking (PH3.2, PH3.3). */
export interface SceneSkyDraws extends SkyDraws {
  /** How much the star tile shows, 0 to 1: all of it with the sky off, none under a full sky. */
  readonly starTile: number;
}

export interface PlayScene {
  readonly camera: Readonly<Camera>;
  readonly mode: PlayMode;
  /** The sky's nebula cache draws (PH3.2, PH3.3), for the quality controller, debug tools and tests. */
  readonly skyDraws: SceneSkyDraws;
  /**
   * Shows `mode`. A switch by double tap at screen `x`, `y` ripples there and flashes the
   * mode's name; switching to Lead glides the camera back to your leader.
   */
  setMode(mode: PlayMode, x?: number, y?: number): void;
  /**
   * Zooms by `factor` (above 1 is closer), within `camera.zoomMin` to `camera.zoomMax`: about
   * screen point `x`, `y` in Send, about the leader in Lead.
   */
  zoomBy(factor: number, x: number, y: number): void;
  /** Moves the free camera with a finger that moved `dx`, `dy` screen px (Send). */
  pan(dx: number, dy: number): void;
  /**
   * A pan lifted while moving at `vx`, `vy` screen px/s: the camera slides on that way and slows
   * to a stop (Send, CTL-22). Zero, a new touch or anything else that moves the camera stops it.
   */
  fling(vx: number, vy: number): void;
  /** The world point under screen point `x`, `y`, written into `out`. */
  toWorld(x: number, y: number, out: { x: number; y: number }): void;
  /** The screen point over world point `x`, `y`, written into `out`. */
  toScreen(x: number, y: number, out: { x: number; y: number }): void;
  /** The leader was just pushed with this strength: leave a ring where it is. */
  pushed(strength: number): void;
  /** Groups were just sent to world point `x`, `y`: leave a gold ring there. */
  sent(x: number, y: number): void;
  /** Group `group` was just tapped (a cool ring) or stopped (a pale one) (UI-007). */
  touched(group: number, stopped: boolean): void;
  /** Spark `spark` just touched a planet going `speed` px/s into it (a `Contact` event). */
  hit(spark: number, speed: number): void;
  /** Spark `spark` just went out (a `SparkOut` event): it swells amber and fades (UI-003). */
  wentOut(spark: number): void;
  /** Spark `spark` was waiting on its own and a group just took it back: a glint (UI-012). */
  found(spark: number): void;
  /** Spark `spark` just gathered loose light mote `mote` (a `MoteTaken` event): Absorb (UI-014). */
  gathered(spark: number, mote: number): void;
  /** Beacon `id` was just lit (a `BeaconLit` event): it flares, and the moment begins (WLD-13). */
  beaconLit(id: number): void;
  /** Light just left the pool for beacon `id` (a `BeaconFed` event): it flies from you to it. */
  beaconFed(id: number): void;
  /**
   * Home was just settled (a `HomeSettled` event, PH4.4): it flares, its light spreads as the
   * wave and the moment begins (DEC-0120).
   */
  homeSettled(): void;
  /** Spark `spark` just joined home's ring (a `Landed` event): it glints. */
  homeLanded(spark: number): void;
  /** Glowing rock `rockId` was just mined (a `RockMined` event, PH4.7): Rise, with `kind` or nothing. */
  rockMined(rockId: number, kind: number): void;
  /** A crystal of kind `kind` was just set into home (a `CrystalSet` event, PH4.7). */
  crystalSet(kind: number): void;
  /** Whether screen point `x`, `y` is on home, your first planet, or just round it (CTL-23). */
  onHome(x: number, y: number): boolean;
  /** A finger touched the screen: a moment's zoom out eases back at once. */
  interrupt(): void;
  /** Whether screen point `x`, `y` is on the edge arrow pointing to your leader (Send). */
  onArrow(x: number, y: number): boolean;
  /** Glides the camera to your leader (a tap on the edge arrow). */
  recentre(): void;
  /** How far into the map the camera is: 0 in play, 1 all map (PH4.6). */
  readonly mapness: number;
  /** The map's mark under screen point `x`, `y`, if the map shows marks (PH4.6, INF-07). */
  mapMarkAt(x: number, y: number): MapMark | undefined;
  /** Flies the camera to world `x`, `y` at `zoom` over `map.fly` (a map card's Show). */
  flyTo(x: number, y: number, zoom: number): void;
  /** Flies the camera back to your leader at `map.backZoom` (Back to you, PH4.6). */
  backToYou(): void;
  /** Shows the groups in `selected` as selected in Send (PH1.12, DEC-0072). */
  setSelection(selected: ReadonlySet<number>): void;
  /** While the split card is open: what it would do (UI-007), else undefined. */
  setSplit(split: SplitPreview | undefined): void;
  /**
   * While a hold would send (`groups` from screen point `x`, `y`), or the chooser is open over
   * world point `x`, `y`, the groups' lines to it (UI-007); undefined for neither.
   */
  setHold(hold: HoldPreview | undefined): void;
  /** The group under screen point `x`, `y` (the smallest, if several), or -1. */
  groupAt(x: number, y: number): number;
  /** The group whose marker is under screen point `x`, `y`, or -1 (UI-007). */
  markerAt(x: number, y: number): number;
  /**
   * Group `group`'s marker and the group itself on screen this frame, written into `out`;
   * false if it has none (off screen).
   */
  markerOf(group: number, out: MarkerPlace): boolean;
  /** Whether screen point `x`, `y` is on your leader (a hold there calls groups back). */
  onLeader(x: number, y: number): boolean;
  /** Draws a frame. `alpha` is how far past the last sim step; `seconds` is real time since the last frame. */
  draw(alpha: number, seconds: number): void;
  destroy(): void;
}

// Placeholder palette from the mockups, until the style tests (PH3).
const BACKGROUND = 0x05060f;
const WHITE = [255, 255, 255] as const;
const INK = 0xe9e6f5;
const GOLD = 0xffd89a;
const COOL = 0xbfe6ff;
/** A waiting spark found again glints pale gold, between the sparks' gold and white (UI-012). */
const FOUND = 0xffebc8;
const AMBER = 0xffb070;
/** A hit past the hard limit (UI-003). */
const RED = 0xff785a;

/** Follower glow, half-size in screen px at zoom 1, never under the floor (UI-001, UI-003). */
const SPARK_HALF = 6.5;
const SPARK_HALF_FLOOR = 2.6;
const SPARK_ALPHA = 0.62;
/**
 * Light waves (FLK-32, FLK-63, FLK-64; UI-001 rev 4): a turning spark stretches along its
 * heading and dims its gold a little while a cool glow brightens; a full wave is a turn of
 * `WAVE_TURN` rad/s. Packed sparks and streaming ones dim so a stream never blows out to white.
 */
const WAVE_TURN = 4;
const WAVE_STRETCH = 1.4;
const WAVE_SQUEEZE = 0.4;
const SPARK_BASE_ALPHA = 0.42;
const WAVE_GOLD_ALPHA = SPARK_ALPHA - SPARK_BASE_ALPHA;
const WAVE_ALPHA = 1.1;
const WAVE_MIN = 0.04;
/** How fast a spark's light follows its turning, and its glow its crowding, per real s (UI-001). */
const WAVE_EASE = 10;
const DENSITY_EASE = 6;
const STREAM_DIM = 0.3;
const DENSITY_DIM = 0.3;
/**
 * The `orbits` look (DEC-0055, DEC-0056; UI-004 rev 8): depth as size and brightness (DEC-0048),
 * denser patches brighter and whiter, each spark drawn along its velocity, longer the faster it
 * moves against the flock. Sizes are world px; brightness as in the mockup's light.
 */
const ORBIT_HALF = 4.4;
const ORBIT_HALF_MIN = 2.2;
/** Every spark this much bigger than UI-004 rev 8's (rev 9, DEC-0058). */
const ORBIT_DOT_SCALE = 1.25;
/** Sparks get a little smaller as there are more of them: × (1000 / count)^this. */
const ORBIT_HALF_POWER = 0.2;
const ORBIT_NEAR_SIZE = 0.6;
const ORBIT_FAR_SIZE = 0.6;
const ORBIT_FAR_LIGHT = 0.3;
const ORBIT_NEAR_LIGHT = 0.55;
/** Crowded glow dims by 1 / (1 + this × density × size²), so the core never blows out. */
const ORBIT_CROWD = 1.3;
/** Brighter with the patch's density over the flock's mean: × (base + per × min(cap, ratio)). */
const ORBIT_DENSE_BASE = 0.45;
const ORBIT_DENSE_PER = 0.5;
const ORBIT_DENSE_CAP = 2;
/** Whiter when nearer and in dense patches. */
const ORBIT_WHITE_NEAR = 0.35;
const ORBIT_WHITE_DENSE = 0.25;
const ORBIT_WHITE_CAP = 1.5;
/** Drawn along its velocity: 1 + min(cap, (own × speed + against × speed against the flock) / per). */
const ORBIT_STREAK_CAP = 2.2;
const ORBIT_STREAK_OWN = 0.25;
const ORBIT_STREAK_AGAINST = 0.75;
const ORBIT_STREAK_PER = 130;
/** Warm white for the `orbits` look's dense patches (the mockup's white, not the waves' cool). */
const ORBIT_WHITE = [255, 247, 230] as const;
/**
 * The Sharp look (UI-009 rev 4, DEC-0075), drawing the `orbits` flock: each follower is a small
 * solid dot, gold turning warm white as it nears and crowds, with a short faint glow, so each
 * spark reads on its own. The dot's radius is this share of the spark's size (never under this
 * many screen px), nearer ones a little bigger; it fades over this share of its rim and is drawn
 * at this opacity. The glow is this share of the spark's size, this bright × the spark's light.
 * It stretches along its path this share of the `orbits` stretch. Past the safe speed the
 * colour warms towards amber, by this much at full rush (FLK-84), instead of an amber glow.
 */
const SHARP_CORE = 0.3;
const SHARP_CORE_MIN = 0.9;
const SHARP_NEAR_BIG = 0.3;
const SHARP_EDGE = 0.6;
const SHARP_OPACITY = 0.6;
const SHARP_GLOW = 0.9;
const SHARP_GLOW_ALPHA = 0.32;
const SHARP_STREAK = 0.5;
const SHARP_RUSH_WARM = 0.6;

/** A colour as 0xRRGGBB. */
function rgbHex([r, g, b]: readonly [number, number, number]): number {
  return (r << 16) | (g << 8) | b;
}

/** A Sharp spark's colour: gold mixed `white` of the way to warm white, then `warm` to amber. */
function sparkTint(white: number, warm: number): number {
  let r = SPARK_GOLD[0] + (ORBIT_WHITE[0] - SPARK_GOLD[0]) * white;
  let g = SPARK_GOLD[1] + (ORBIT_WHITE[1] - SPARK_GOLD[1]) * white;
  let b = SPARK_GOLD[2] + (ORBIT_WHITE[2] - SPARK_GOLD[2]) * white;
  r += (RUSH_AMBER[0] - r) * warm;
  g += (RUSH_AMBER[1] - g) * warm;
  b += (RUSH_AMBER[2] - b) * warm;
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b);
}
/** With reduced motion, waves are this much fainter (STD-12, UI-001). */
const REDUCED_WAVES = 0.4;
/** Selection glow in Send: this many times a spark's size, faint (UI-003). */
const SELECT_SCALE = 2.2;
const SELECT_ALPHA = 0.22;
/** The selection glow was set for this many sparks; with more, each is fainter so the group doesn't blow out (DEC-0056). */
const SELECT_COUNT = 100;
/**
 * With the split card open (UI-007): the sparks that would split off glow in the new group's
 * colour, this much more, and the rest of the group dims to this share of its light.
 */
const CHOSEN_GLOW = 1.8;
const UNCHOSEN_LIGHT = 0.8;
/** Your spark's glow at no light, as a share of its full glow (UI-011): it never quite goes. */
const LEADER_GLOW_FLOOR = 0.15;
/** A selected group: a dashed cool ring this much wider than the group, plus this many px (UI-007). */
const GROUP_RING_SCALE = 1.12;
const GROUP_RING_PAD = 8;
/**
 * Markers (UI-007): a circle in the group's colour with its count, this many px across (more
 * when selected), on a line this far beyond the group's edge, at the first of these angles
 * (× π) that keeps it this far from the others. Kept inside the screen, clear of the chip at
 * the top and the buttons at the bottom.
 */
const MARKER_R = 13;
const MARKER_R_ON = 15;
const MARKER_OUT = 30;
const MARKER_ANGLES = [-0.3, -0.12, -0.48, 0.06, -0.66, 0.24, -0.84, 0.42, -1, 0.6].map(
  (k) => k * Math.PI,
);
const MARKER_APART = 34;
const MARKER_SIDE = 22;
const MARKER_TOP = 70;
const MARKER_BOTTOM = 84;
/** A tap this close to a marker is on it, screen px. */
const MARKER_HIT = 24;
/** Inside a marker, under its colour. */
const MARKER_GROUND = 0x080916;
/** A group joining another: a dotted line, 2 px dots 6 px apart (UI-007). */
const JOIN_DOT = 2;
const JOIN_GAP = 6;
/** An off-screen group's tiny arrow, half-size, screen px (bigger when selected). */
const TINY_ARROW = 7;
const TINY_ARROW_ON = 9;
/** Tapping a group: within its radius × this, plus this many screen px (UI-006). */
const GROUP_HIT_SCALE = 0.95;
const GROUP_HIT_PAD = 14;
/** Tapping your leader to call a group back: within this many screen px (UI-003). */
const LEADER_HIT = 26;
/** A group's ring and hit circle reach its usual radius, or this many rms spreads while it is
 * still gathering after a split (PH1.12). */
const SPREAD_REACH = 1.4;
/** The leader: glow and core half-sizes at zoom 1, shrinking no further than 0.8 × (UI-003). */
const LEADER_HALF = 22;
const LEADER_ALPHA = 0.55;
const CORE_HALF = 8;
const CORE_ALPHA = 0.95;
const RUSH_HALF = 26;
const RUSH_ALPHA = 0.5;
const LEADER_MIN_SCALE = 0.8;
/** The star tile (shown with the sky off) moves at half the camera's speed (UI-001). */
const STAR_PARALLAX = 0.5;
/** A follower's rush glow: this many times its size, this bright at full rush (UI-003). */
const FOLLOWER_RUSH_SCALE = 1.3;
const FOLLOWER_RUSH_ALPHA = 0.8;
/** A spark going out (UI-003, DEC-0089): its glow's strength as it starts, and smallest size, px. */
const OUT_ALPHA = 0.5;
const OUT_MIN_SIZE = 6;
/** A hit spark flashes amber this long, real s, this many times its size (UI-003). */
const FLASH_SECONDS = 0.6;
const FLASH_SCALE = 2.4;
const FLASH_ALPHA = 1.3;
const LEADER_FLASH_HALF = 30;
const LEADER_FLASH_ALPHA = 1.4;
/** Halo brightness at full pull (`rock.pull` 1 or more), UI-003. */
const HALO_ALPHA = 0.08;
/** Planet outline: width, screen px, and brightness; both grow towards the map (UI-003). */
const OUTLINE_WIDTH = 1.2;
const OUTLINE_ALPHA = 0.35;
const OUTLINE_MAP_ALPHA = 0.4;
/** On the map, planets stay at least this big, px, so the ones you have seen show (UI-020). */
const PLANET_MAP_DOT = 1.6;
/** The map look fades in from this zoom over this much more zoom out (UI-003). */
const MAP_ZOOM = 0.5;
const MAP_SPAN = 0.18;
/** The start planet's warm glow: half-size in radii, brightness (UI-003's home). */
const START_GLOW_RADII = 1.4;
const START_GLOW_ALPHA = 0.3;
/** A tap this far past home's edge, screen px, still counts as on it (CTL-23). */
const HOME_HIT = 26;
/**
 * Glimmer (PH2.4, UI-013, DEC-0094): while a spark heals (its drawn light still rising to the
 * sim's, as light-look.ts decides, LGT-12), it twinkles up to this much whiter, its dot this
 * much and its glow this much brighter, at this pace (twinkles a second), each spark at its own
 * phase; steady at `GLIMMER_STEADY` with reduced motion.
 */
const GLIMMER_WHITE = 0.45;
const GLIMMER_DOT = 0.35;
const GLIMMER_GLOW = 0.8;
const GLIMMER_PACE = 1.2;
const GLIMMER_STEADY = 0.6;
/** Your spark's glow brightens this much more at a full glimmer. */
const LEADER_GLIMMER = 0.3;
/** Spreads sparks' glimmer phases evenly (the golden ratio). */
const PHASE_STEP = 0.618034;
/**
 * Loose light motes as Ember (PH2.5, UI-014 rev 1, DEC-0097): a small bright heart (a crisp dot,
 * `MOTE_HEART` of the mote's size across) in a soft warm orb (`MOTE_ORB` across) that breathes
 * by `MOTE_BREATHE` at `MOTE_BREATHE_PACE` rad/s, each at its own phase (still with reduced
 * motion). A mote is `MOTE_HALF` world px, never drawn smaller than at zoom `MOTE_ZOOM_FLOOR`,
 * at `MOTE_ALPHA`, in the mockup's colours at Warmth 35%; it fades out zoomed out to the map.
 */
const MOTE_HALF = 3.2;
const MOTE_ZOOM_FLOOR = 0.6;
const MOTE_ALPHA = 0.85;
const MOTE_HEART = 1.3;
const MOTE_HEART_ALPHA = 0.95;
const MOTE_ORB = 10;
const MOTE_ORB_ALPHA = 0.55;
const MOTE_BREATHE = 0.16;
const MOTE_BREATHE_PACE = 1.1;
const MOTE_HEART_EDGE = 0.8;
const MOTE_TINT = [248, 243, 226] as const;
const MOTE_ORB_TINT = [251, 230, 188] as const;
/** Motes are looked up this far past the screen's edge, screen px, so none pops in. */
const MOTE_MARGIN = 40;
/**
 * Absorb (UI-014): a gathered mote is drawn into the spark that touched it over `ABSORB_TIME` s,
 * shrinking to half, and the spark flashes whiter (`GLEAM_WHITE`, its dot and glow this much
 * bigger and brighter), fading at `GLEAM_FADE` a second. At most `ABSORB_MAX` at once.
 */
const ABSORB_TIME = 0.3;
const ABSORB_MAX = 64;
const GLEAM_WHITE = 0.7;
const GLEAM_SIZE = 0.5;
const GLEAM_DOT = 0.6;
const GLEAM_GLOW = 0.5;
const GLEAM_FADE = 3.5;
/**
 * Halo (PH2.5, UI-014, DEC-0097, LGT-14): the pool shows as a faint warm halo round your spark,
 * from `POOL_HALO_MIN` to `POOL_HALO_MIN + POOL_HALO_GROW` of your glow's size across and from
 * `POOL_HALO_ALPHA` to that plus `POOL_HALO_MORE`, by the square root of how full it is
 * (`motes.fullLook`). The drawn pool eases to the sim's at `POOL_EASE` a second.
 */
const POOL_HALO_MIN = 1.4;
const POOL_HALO_GROW = 2.2;
const POOL_HALO_ALPHA = 0.1;
const POOL_HALO_MORE = 0.35;
const POOL_HALO_TINT = [251, 228, 184] as const;
const POOL_EASE = 3;
/**
 * Light on the light map (PH3.1, VIS-03; off unless `fx.lightMap`): home's reach in its radii
 * and strength, your spark's reach in `fx.lightReach` and strength (times your light), and your
 * trail's half-width in your core's.
 */
const START_LIGHT_RADII = 4;
const START_LIGHT = 0.8;
const LEADER_LIGHT_REACH = 2.5;
const LEADER_LIGHT = 0.9;
const LEADER_TRAIL_HALF = 0.5;
/** Heading line's cross where it hits: half-size, screen px at zoom 1, never under 0.6 × (UI-003). */
const CROSS_HALF = 6;

/** Heading line: only above this speed; a dot every 12 steps (0.1 s), fading (UI-003). */
const HEADING_MIN_SPEED = 8;
const HEADING_DOT_EVERY = 12;
const HEADING_DOT_RADIUS = 1.8;
const HEADING_DOT_ALPHA = 0.5 * 0.55;
/** Speed ring radius and width, screen px; the safe-speed tick reaches 6 px either side. */
const RING_RADIUS = 24;
const RING_WIDTH = 3;
const RING_TICK = 6;
/** Braking chevrons (UI-010): gap past the ring, spacing, half-width and depth, screen px. */
const BRAKE_GAP = 9;
const BRAKE_STEP = 7;
const BRAKE_HALF = 7;
const BRAKE_DEPTH = 4;
/** They pulse this fast, rad/s, and show above this speed, px/s. */
const BRAKE_PULSE_RATE = 14;
const BRAKE_MIN_SPEED = 0.2;
/** A dark band under the ring so it reads over the bright flock (UI-004 rev 9, DEC-0058). */
const RING_UNDER = 0x05060f;
const RING_UNDER_ALPHA = 0.55;
const RING_UNDER_WIDTH = RING_WIDTH + 4;
/** Push arrow: starts this far from you, grows with strength (UI-003). */
const ARROW_GAP = 12;
const ARROW_BASE = 18;
const ARROW_GROWTH = 60;
/** Thread: ring round the touch point; the gauge starts outside it (UI-002, UI-003). */
const TOUCH_RING = 12;
/**
 * Destination (UI-003): a dashed line, 5 px dashes 6 px apart, to a ring of 7 world px that
 * pulses 2 px either way at 4 rad/s, never drawn smaller than at zoom 0.5.
 */
const DEST_DASH = 5;
const DEST_GAP = 6;
const DEST_RING = 7;
const DEST_PULSE = 2;
const DEST_PULSE_RATE = 4;
/** Edge arrow (UI-003): kept this far inside the sides, and clear of the top and bottom. */
const EDGE_MARGIN = 30;
const EDGE_TOP = 90;
const EDGE_BOTTOM = 100;
/** A tap this close to the edge arrow glides back to you; the glide ends this close. */
const EDGE_HIT = 30;
const GLIDE_DONE = 2;

/** Rings that grow and fade: a push, a send, a mode switch (UI-003). Real seconds, px. */
const BURSTS = {
  push: { seconds: 0.6, color: GOLD, width: 1.5 },
  sent: { seconds: 0.7, color: GOLD, width: 1.5 },
  touch: { seconds: 0.5, color: COOL, width: 1.5 },
  stop: { seconds: 0.5, color: INK, width: 1.5 },
  hit: { seconds: 0.6, color: AMBER, width: 1.5 },
  crash: { seconds: 0.9, color: RED, width: 1.5 },
  out: { seconds: 1, color: AMBER, width: 0 },
  lead: { seconds: 0.7, color: GOLD, width: 2 },
  send: { seconds: 0.7, color: COOL, width: 2 },
  found: { seconds: 0.6, color: FOUND, width: 1.2 },
} as const;
type BurstKind = keyof typeof BURSTS;

interface Burst {
  kind: BurstKind;
  /** World px, except a mode switch's, which is screen px. */
  x: number;
  y: number;
  strength: number;
  age: number;
  /** A group's radius, world px, for a ring round it. */
  radius?: number;
}

/** Radius of a burst `f` of the way through its life, screen px (UI-003). */
function burstRadius(burst: Burst, f: number): number {
  switch (burst.kind) {
    case 'push':
      return 14 + 22 * f * (0.5 + burst.strength);
    case 'sent':
      return 8 + 26 * f;
    case 'hit':
      return 6 + 14 * f;
    case 'crash':
      return 6 + 22 * f;
    case 'touch':
    case 'stop':
      return 6 + 18 * f;
    case 'found':
      // UI-012: quick out, then slowing, as the mockup's glint.
      return 4 + 14 * (1 - (1 - f) * (1 - f));
    default:
      return 20 + 60 * f;
  }
}

export function createPlayScene(options: PlaySceneOptions): PlayScene {
  const { display, queries, tuning, flock, aim } = options;
  display.renderer.background.color = BACKGROUND;

  const sparkTexture = glowTexture(SPARK_GOLD);
  const leaderTexture = glowTexture(LEADER_GOLD);
  const coreTexture = glowTexture(CORE_WHITE);
  const rushTexture = glowTexture(RUSH_AMBER);
  // White, tinted per spark: cool for the selection, a group's colour while splitting (UI-007).
  const selectTexture = glowTexture(WHITE);
  const waveTexture = glowTexture(WAVE_COOL);
  const sharpDot = sparkDotTexture(SHARP_EDGE);
  const sharpGlow = softGlowTexture();
  const startGlowTexture = glowTexture(LEADER_GOLD);
  // By look: the test field's three hues, the start planet, the hearth (PH2.4), then the rings'
  // hues and the rocks of rock fields (PH4.2, UI-016).
  const planetTextures = [
    ...[...PLANET_HUES, START_PLANET_HUE, HEARTH_HUE].map((hue) => planetTexture(hue)),
    ...RING_PLANET_HUES.map((hue) => planetTexture(hue, RING_PLANET_LIGHT)),
    planetTexture(ROCK_HUE),
  ];
  const halo = haloTexture(HALO_LILAC);
  /** Outline colour of each look, in the same order. */
  const planetColors = [
    ...PLANET_HUES,
    START_PLANET_HUE,
    HEARTH_HUE,
    ...RING_PLANET_HUES,
    ROCK_HUE,
  ].map(([r, g, b]) => (r << 16) | (g << 8) | b);
  // Additive on their own, not only through their layer: bloom draws the sparks layer as a
  // render group, whose children don't take its blend mode (PH3.1, DEC-0100).
  const glow = (texture: Texture, alpha: number): Sprite =>
    new Sprite({ texture, anchor: 0.5, alpha, blendMode: 'add' });

  // Stars are small sprites, one tile repeated to cover the screen and moved as a whole: a few
  // thousand pixels to fill per frame instead of the whole screen (phones are fill-bound).
  const starTexture = dotTexture();
  const tileStars = starTile();
  const stars = new Container({ label: 'stars' });
  const skyReport = { atOnce: 0, inStrips: 0, most: 0, shown: 0, starTile: 0 };
  const halos = new Container({ label: 'halos' });
  const bodies = new Container({ label: 'planets' });
  const startGlows = new Container({ label: 'start glow', blendMode: 'add' });
  /** Seconds drawn so far, for the glimmer (UI-013). */
  let clock = 0;
  const outlines = new Graphics({ label: 'outlines' });
  const under = new Graphics({ label: 'lines' });
  const selection = new Container({ label: 'selection', blendMode: 'add' });
  const sparks = new Container({ label: 'sparks', blendMode: 'add' });
  const leaderGlow = glow(leaderTexture, LEADER_ALPHA);
  const leaderCore = glow(coreTexture, CORE_ALPHA);
  const leaderRush = glow(rushTexture, 0);
  const leaderFlash = glow(rushTexture, 0);
  const marks = new Graphics({ label: 'marks' });
  // Loose light motes (PH2.5, UI-014 Ember): orbs, then hearts over them, under the sparks.
  const moteOrbs = new Container({ label: 'mote orbs', blendMode: 'add' });
  const moteHearts = new Container({ label: 'motes', blendMode: 'add' });
  const moteHeartTexture = sparkDotTexture(MOTE_HEART_EDGE);
  const moteOrbTexture = softGlowTexture();
  const orbSprites: Sprite[] = [];
  const heartSprites: Sprite[] = [];
  const motes = createMoteList();
  /** The motes drawn last frame, so a gathered one is drawn from where it was (Absorb). */
  let seenId = new Uint32Array(64);
  let seenX = new Float64Array(64);
  let seenY = new Float64Array(64);
  let seenCount = 0;
  /** Motes being drawn into the spark that gathered them (Absorb, UI-014). */
  const absorbs: { x: number; y: number; spark: number; age: number; phase: number }[] = [];
  // The pool's Halo round your spark (LGT-14), under your glow.
  const poolHalo = glow(coreTexture, 0);
  poolHalo.tint = rgbHex(POOL_HALO_TINT);
  /** The pool as drawn, eased to the sim's. */
  let poolShown = 0;
  // The render passes: the space behind the flock (PH3.2, UI-015 rev 7, on), and the PH3.1
  // light map, trails and bloom (off unless switched on).
  const fx = createEffects({
    renderer: display.renderer,
    tuning,
    sparks,
    starTexture,
    glowTexture: sharpGlow,
    ...(options.tier ? { tier: options.tier } : {}),
  });
  // Beacons and the dark (PH4.3, UI-017 rev 3): the dark covers everything you have never seen,
  // beacons included; your lines, sparks and marks, and the light flowing into a beacon, show over it.
  const darkness = createDarkness({
    queries,
    tuning,
    webgl: display.renderer.type === RendererType.WEBGL,
  });
  // The waves of energy as a beacon lights or home is settled (DEC-0120), and home (PH4.4).
  const smokeWaves = createSmokeWaves({
    tuning,
    webgl: display.renderer.type === RendererType.WEBGL,
    glow: coreTexture,
  });
  const beacons = createBeaconsLayer({ queries, tuning, waves: smokeWaves });
  const home = createHomeLayer({ queries, tuning, waves: smokeWaves, glow: coreTexture });
  // Glowing rocks (PH4.7, UI-021 rev 2): under the dark like the planets; the reveal over it.
  const glowRocks = createRocksLayer({
    queries,
    tuning,
    glow: coreTexture,
    host: options.host,
    ...(options.glyphAt ? { glyphAt: options.glyphAt } : {}),
  });
  const moment = createBeaconMoment(tuning);
  const sightGroups = createGroupList();
  const root = new Container({ label: 'play' });
  root.addChild(
    fx.back,
    stars,
    halos,
    bodies,
    startGlows,
    outlines,
    home.under,
    fx.darkness,
    moteOrbs,
    moteHearts,
    beacons.under,
    glowRocks.under,
    darkness.mesh,
    home.over,
    smokeWaves.layer,
    beacons.over,
    glowRocks.over,
    under,
    fx.trails,
    selection,
    sparks,
    fx.glow,
    marks,
  );
  display.stage.addChildAt(root, 0);
  const hud = createHud(options.host);
  // The map's marks (PH4.6, UI-020), over everything.
  const mapMarks = createMapMarks({ queries, tuning, host: options.host });
  root.addChild(mapMarks.layer);
  /** How far into the map the camera is this frame (0 play, 1 map). */
  let mapM = 0;
  /** In Lead on the map, the camera has been moved off your leader (a drag or a Show). */
  let mapFree = false;
  /** A camera flight (Show, Back to you): from, to, how far through, and whether to your leader. */
  const flight = { on: false, x0: 0, y0: 0, z0: 1, x: 0, y: 0, z: 1, t: 0, toYou: false };

  const followers: Sprite[] = [];
  const glows: Sprite[] = [];
  const rushes: Sprite[] = [];
  const flashes: Sprite[] = [];
  const waves: Sprite[] = [];
  /** Real seconds of flash left on each spark that hit a planet hard. */
  let flash = new Float32Array(0);
  /** Each spark's light-wave brightness and crowding, eased per frame (FLK-32, FLK-64). */
  let bright = new Float32Array(0);
  let crowd = new Float32Array(0);
  /** Each spark's light as drawn, 0 to 1, eased towards the sim's (PH2.1, UI-011). */
  let shown = new Float32Array(0);
  /** How much each spark glimmers as it heals, 0 to 1, eased (PH2.4, UI-013). */
  let glim = new Float32Array(0);
  /** Each spark's flash as it gathers a mote, 0 to 1 (Absorb, UI-014). */
  let gleam = new Float32Array(0);
  /** Sparks going out (PH2.2, UI-003): amber glows, reused; as many as are fading at once. */
  const puffs: Sprite[] = [];
  const puffLayer = new Container({ label: 'going out', blendMode: 'add' });
  sparks.addChild(poolHalo, leaderGlow, leaderRush, leaderCore, leaderFlash, puffLayer);
  const ensureFollowers = (count: number): void => {
    if (flash.length < count) {
      const longer = new Float32Array(count);
      longer.set(flash);
      flash = longer;
      const brighter = new Float32Array(count);
      brighter.set(bright);
      bright = brighter;
      const crowded = new Float32Array(count);
      crowded.set(crowd);
      crowd = crowded;
      const lit = new Float32Array(count).fill(1);
      lit.set(shown);
      shown = lit;
      const glimmers = new Float32Array(count);
      glimmers.set(glim);
      glim = glimmers;
      const gleams = new Float32Array(count);
      gleams.set(gleam);
      gleam = gleams;
    }
    if (followers.length >= count) return;
    while (followers.length < count) {
      const spark = glow(sparkTexture, SPARK_ALPHA);
      followers.push(spark);
      const wave = glow(waveTexture, 0);
      waves.push(wave);
      const rush = glow(rushTexture, 0);
      rushes.push(rush);
      const hitFlash = glow(rushTexture, 0);
      flashes.push(hitFlash);
      sparks.addChild(spark, wave, rush, hitFlash);
      const halo = glow(selectTexture, SELECT_ALPHA);
      halo.tint = COOL;
      glows.push(halo);
      selection.addChild(halo);
    }
    // The leader is drawn over its followers; sparks going out over both.
    sparks.addChild(poolHalo, leaderGlow, leaderRush, leaderCore, leaderFlash, puffLayer);
  };

  // Planets in view (PH1.10): sprites reused frame to frame, outlines redrawn.
  const rocks = createRockList();
  const bodySprites: Sprite[] = [];
  const haloSprites: Sprite[] = [];
  const startSprites: Sprite[] = [];
  const pooled = (pool: Sprite[], layer: Container, i: number, texture: Texture): Sprite => {
    let sprite = pool[i];
    if (!sprite) {
      sprite = new Sprite({ texture, anchor: 0.5 });
      pool.push(sprite);
      layer.addChild(sprite);
    }
    sprite.texture = texture;
    sprite.visible = true;
    return sprite;
  };
  const hideFrom = (pool: Sprite[], from: number): void => {
    for (let i = from; i < pool.length; i++) {
      const sprite = pool[i];
      if (sprite) sprite.visible = false;
    }
  };

  /** One mote as Ember (UI-014) in slot `k`, at screen (`x`, `y`), `half` px, `fade` 0 to 1. */
  const drawMote = (
    k: number,
    x: number,
    y: number,
    half: number,
    fade: number,
    breathe: number,
  ) => {
    const orb = pooled(orbSprites, moteOrbs, k, moteOrbTexture);
    orb.tint = rgbHex(MOTE_ORB_TINT);
    orb.position.set(x, y);
    orb.width = orb.height = half * MOTE_ORB * breathe;
    orb.alpha = Math.min(1, MOTE_ALPHA * MOTE_ORB_ALPHA * breathe) * fade;
    const heart = pooled(heartSprites, moteHearts, k, moteHeartTexture);
    heart.tint = rgbHex(MOTE_TINT);
    heart.position.set(x, y);
    heart.width = heart.height = half * MOTE_HEART;
    heart.alpha = Math.min(1, MOTE_ALPHA * MOTE_HEART_ALPHA) * fade;
  };

  /**
   * Loose light motes in view (PH2.5, LGT-13, UI-014): each as Ember, where the sim says it is
   * between the last two steps; they fade out zoomed out to the map. Then the gathered ones
   * being drawn into their sparks (Absorb), which flash as each arrives.
   */
  /**
   * Beacons, then the dark over everything you have never seen (PH4.3, WLD-14 to WLD-16): bright
   * round your planet, round each of your groups as far as it sees (`sightRadius`, the reach the
   * sim remembers) and round each lit beacon as far as its light has grown.
   */
  const drawDark = (
    w: number,
    h: number,
    zoom: number,
    sx: (x: number) => number,
    sy: (y: number) => number,
    youX: number,
    youY: number,
    seconds: number,
    reduced: boolean,
    alpha: number,
  ): void => {
    const { field } = tuning;
    // Sight crystals reach farther (PH4.7, DEC-0127).
    const { sight } = queries.getTuning();
    darkness.clearSources();
    // Home's light (PH4.4): none until it is settled, then spreading as the wave (DEC-0120).
    const homeReach = home.light(alpha);
    if (homeReach > 0) darkness.source(field.startPlanetX, field.startPlanetY, homeReach);
    queries.getGroups(sightGroups);
    for (let k = 0; k < sightGroups.count; k++) {
      darkness.source(
        sightGroups.cx[k] ?? 0,
        sightGroups.cy[k] ?? 0,
        sightRadius(sight, sightGroups.spread[k] ?? 0),
      );
    }
    const view = {
      camX: camera.x,
      camY: camera.y,
      zoom,
      w,
      h,
      seconds,
      reduced,
    };
    beacons.draw(view, sx, sy, youX, youY, (x, y, r) => darkness.source(x, y, r));
    darkness.frame(camera.x, camera.y, zoom, w, h, seconds, reduced, mapM * tuning.map.lift);
  };

  const drawMotes = (
    w: number,
    h: number,
    zoom: number,
    sx: (x: number) => number,
    sy: (y: number) => number,
    alpha: number,
    seconds: number,
    reduced: boolean,
  ): void => {
    const fade = 1 - clamp01((MAP_ZOOM - zoom) / MAP_SPAN);
    const half = MOTE_HALF * Math.max(zoom, MOTE_ZOOM_FLOOR);
    let used = 0;
    seenCount = 0;
    if (fade > 0) {
      const halfW = (w / 2 + MOTE_MARGIN) / zoom;
      const halfH = (h / 2 + MOTE_MARGIN) / zoom;
      const t = queries.getSimSeconds() + alpha / tuning.sim.hz;
      queries.getMotes(
        camera.x - halfW,
        camera.y - halfH,
        camera.x + halfW,
        camera.y + halfH,
        t,
        motes,
      );
      if (seenId.length < motes.count) {
        seenId = new Uint32Array(motes.count * 2);
        seenX = new Float64Array(motes.count * 2);
        seenY = new Float64Array(motes.count * 2);
      }
      for (let k = 0; k < motes.count; k++) {
        const x = motes.x[k] ?? 0;
        const y = motes.y[k] ?? 0;
        seenId[k] = motes.id[k] ?? 0;
        seenX[k] = x;
        seenY[k] = y;
        const phase = (motes.phase[k] ?? 0) * Math.PI * 2;
        const breathe = reduced
          ? 1
          : 1 + MOTE_BREATHE * Math.sin(clock * MOTE_BREATHE_PACE + phase);
        drawMote(used++, sx(x), sy(y), half, fade, breathe);
      }
      seenCount = motes.count;
    }
    for (let k = absorbs.length - 1; k >= 0; k--) {
      const a = absorbs[k];
      if (!a) continue;
      a.age += seconds;
      const f = a.age / ABSORB_TIME;
      const live = a.spark < flock.count && !queries.isOut(a.spark);
      if (f >= 1 || !live) {
        if (live) gleam[a.spark] = 1;
        absorbs.splice(k, 1);
        continue;
      }
      const e = 1 - (1 - f) * (1 - f);
      const x = a.x + (flock.x(a.spark, alpha) - a.x) * e;
      const y = a.y + (flock.y(a.spark, alpha) - a.y) * e;
      drawMote(used++, sx(x), sy(y), half * (1 - 0.5 * e), Math.max(fade, 0.6), 1);
    }
    hideFrom(orbSprites, used);
    hideFrom(heartSprites, used);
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

  const camera = createCamera(clampZoom(tuning.camera.zoomStart, tuning.camera));
  const groupList = createGroupList();
  let selectedGroups: ReadonlySet<number> = new Set([0]);
  let split: SplitPreview | undefined;
  let hold: HoldPreview | undefined;
  /** Each group's marker this frame (UI-007), by slot: on screen, or an arrow off it. */
  const marker = {
    shown: new Uint8Array(MAX_GROUPS),
    x: new Float32Array(MAX_GROUPS),
    y: new Float32Array(MAX_GROUPS),
    gx: new Float32Array(MAX_GROUPS),
    gy: new Float32Array(MAX_GROUPS),
    r: new Float32Array(MAX_GROUPS),
  };
  /** Group list entries by size, biggest first, for placing markers. */
  const bySize: number[] = [];
  const bySizeOrder = (a: number, b: number): number =>
    (groupList.size[b] ?? 0) - (groupList.size[a] ?? 0) || a - b;
  /** Markers placed so far this frame, screen px. */
  const placedX = new Float32Array(MAX_GROUPS);
  const placedY = new Float32Array(MAX_GROUPS);
  /** 1 for each selected group's slot, this frame. */
  const isSelected = new Uint8Array(MAX_GROUPS);

  /**
   * Each group's marker, in Lead and Send (DEC-0072, DEC-0074, UI-007): a circle in its colour with its count, on a
   * line from the group; biggest groups first, each at the first angle that keeps it clear of
   * the markers already placed, so overlapping groups fan out. A group off screen is a tiny
   * arrow in its colour at the edge, pointing to it (yours has the gold edge arrow instead).
   * Returns how many HUD labels it used.
   */
  const drawMarkers = (
    w: number,
    h: number,
    zoom: number,
    glow: number,
    lead: boolean,
    sx: (x: number) => number,
    sy: (y: number) => number,
  ): number => {
    const top = MARKER_TOP;
    const bot = h - MARKER_BOTTOM;
    bySize.length = 0;
    for (let k = 0; k < groupList.count; k++) bySize.push(k);
    bySize.sort(bySizeOrder);
    let labels = 0;
    let placed = 0;
    for (const k of bySize) {
      const g = groupList.id[k] ?? 0;
      const X = sx(groupList.cx[k] ?? 0);
      const Y = sy(groupList.cy[k] ?? 0);
      const r = groupReach(groupList, k) * zoom;
      const colour = groupColour(groupList.colour[k] ?? 0);
      const on = !lead && isSelected[g] === 1;
      if (X < 0 || X > w || Y < top - 20 || Y > bot + 20) {
        if (g === 0) continue;
        const ax = clampTo(X, 14, w - 14);
        const ay = clampTo(Y, top - 6, bot + 6);
        const a = Math.atan2(Y - ay, X - ax);
        const size = on ? TINY_ARROW_ON : TINY_ARROW;
        marks
          .poly([
            ax + Math.cos(a) * size,
            ay + Math.sin(a) * size,
            ax + Math.cos(a + 2.4) * size,
            ay + Math.sin(a + 2.4) * size,
            ax + Math.cos(a - 2.4) * size,
            ay + Math.sin(a - 2.4) * size,
          ])
          .fill({ color: colour, alpha: on ? 1 : 0.85 });
        placedX[placed] = ax;
        placedY[placed++] = ay;
        continue;
      }
      const out = r + MARKER_OUT;
      let bx = X + Math.cos(MARKER_ANGLES[0] ?? 0) * out;
      let by = Y + Math.sin(MARKER_ANGLES[0] ?? 0) * out;
      for (const a of MARKER_ANGLES) {
        const x = X + Math.cos(a) * out;
        const y = Y + Math.sin(a) * out;
        let clear = true;
        for (let p = 0; p < placed && clear; p++) {
          clear = Math.hypot((placedX[p] ?? 0) - x, (placedY[p] ?? 0) - y) > MARKER_APART;
        }
        if (clear) {
          bx = x;
          by = y;
          break;
        }
      }
      bx = clampTo(bx, MARKER_SIDE, w - MARKER_SIDE);
      by = clampTo(by, top, bot);
      placedX[placed] = bx;
      placedY[placed++] = by;
      marker.shown[g] = 1;
      marker.x[g] = bx;
      marker.y[g] = by;
      marker.gx[g] = X;
      marker.gy[g] = Y;
      marker.r[g] = r;
      const br = on ? MARKER_R_ON : MARKER_R;
      const a = Math.atan2(by - Y, bx - X);
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      marks
        .moveTo(X + ca * (r + 4), Y + sa * (r + 4))
        .lineTo(bx - ca * br, by - sa * br)
        .stroke({ width: 1.2, color: colour, alpha: 0.55 });
      if (on) marks.circle(bx, by, br + 5).stroke({ width: 2, color: COOL, alpha: 0.7 * glow });
      marks.circle(bx, by, br).fill({ color: MARKER_GROUND, alpha: 0.85 });
      marks
        .circle(bx, by, br)
        .fill({ color: colour, alpha: 0.28 })
        .stroke({ width: 2, color: colour, alpha: 1 });
      hud.label(labels++, bx, by, shortCount(groupList.size[k] ?? 0));
    }
    return labels;
  };
  const leader = createLeaderSummary();
  const order = createOrderSummary();
  const heading = createHeadingPath(tuningSpec.lead.headingHorizon.max, tuning.sim.hz);
  const spark = { x: 0, y: 0 };
  const bursts: Burst[] = [];
  let mode: PlayMode = 'lead';
  hud.setMode(mode, false);
  /** Real seconds left until the camera, gliding back after a switch to Lead, locks on. */
  let lockLeft = 0;
  /** Where the camera glides to in Send after a tap on the edge arrow. */
  const glide = { on: false, x: 0, y: 0 };
  /** A flung pan's slide in Send, screen px/s (CTL-22); 0 when still. */
  const slide: FlingVelocity = { x: 0, y: 0 };
  /** The edge arrow's screen position this frame, if shown. */
  const arrow = { on: false, x: 0, y: 0 };
  // Start on the leader.
  queries.getLeader(leader);
  camera.x = leader.x;
  camera.y = leader.y;

  /**
   * The planets in view (PH1.10, UI-003): halo, body, home's warm glow, then outlines. Your
   * first planet is drawn empty (rose) until it is home (`home.look`, PH4.4). Placed in screen px
   * like everything else.
   */
  const drawPlanets = (
    w: number,
    h: number,
    zoom: number,
    sx: (x: number) => number,
    sy: (y: number) => number,
  ): void => {
    const halfW = w / 2 / zoom;
    const halfH = h / 2 / zoom;
    queries.getRocks(
      camera.x - halfW,
      camera.y - halfH,
      camera.x + halfW,
      camera.y + halfH,
      HALO_RADII - 1,
      rocks,
    );
    const map = clamp01((MAP_ZOOM - zoom) / MAP_SPAN);
    const haloAlpha = HALO_ALPHA * Math.min(1, tuning.rock.pull) * (1 - map);
    outlines.clear();
    let starts = 0;
    let haloCount = 0;
    for (let k = 0; k < rocks.count; k++) {
      const x = sx(rocks.x[k] ?? 0);
      const y = sy(rocks.y[k] ?? 0);
      const r = Math.max((rocks.r[k] ?? 0) * zoom, PLANET_MAP_DOT * mapM);
      const look = home.look(rocks.look[k] ?? 0);
      if (haloAlpha > 0) {
        const ring = pooled(haloSprites, halos, haloCount++, halo);
        ring.position.set(x, y);
        ring.width = ring.height = r * 2 * HALO_RADII;
        ring.alpha = haloAlpha;
      }
      const body = pooled(bodySprites, bodies, k, planetTextures[look] ?? halo);
      body.position.set(x, y);
      body.width = body.height = r * 2;
      if (look === START_PLANET_LOOK) {
        const warm = pooled(startSprites, startGlows, starts++, startGlowTexture);
        warm.position.set(x, y);
        warm.width = warm.height = r * 2 * START_GLOW_RADII;
        warm.alpha = START_GLOW_ALPHA;
        fx.light(x, y, r * START_LIGHT_RADII, START_LIGHT);
      }
      outlines.circle(x, y, r).stroke({
        width: OUTLINE_WIDTH + map,
        color: planetColors[look] ?? INK,
        alpha: OUTLINE_ALPHA + map * OUTLINE_MAP_ALPHA,
      });
    }
    hideFrom(haloSprites, haloCount);
    hideFrom(bodySprites, rocks.count);
    hideFrom(startSprites, starts);
  };

  return {
    camera,
    get mode() {
      return mode;
    },
    get skyDraws() {
      const d = fx.skyDraws;
      skyReport.atOnce = d.atOnce;
      skyReport.inStrips = d.inStrips;
      skyReport.most = d.most;
      skyReport.shown = d.shown;
      skyReport.starTile = stars.visible ? stars.alpha : 0;
      return skyReport;
    },
    setMode(next, x, y) {
      if (next === mode) return;
      mode = next;
      glide.on = false;
      slide.x = slide.y = 0;
      if (next === 'lead') {
        lockLeft = tuning.camera.lockTime;
        // On the map the camera stays where it is; it returns to you as you pinch back in.
        mapFree = mapM >= 0.5;
      }
      const announce = x !== undefined && y !== undefined;
      hud.setMode(next, announce);
      if (announce) bursts.push({ kind: next, x, y, strength: 0, age: 0 });
    },
    zoomBy(factor, x, y) {
      flight.on = false;
      const range = zoomRange(tuning);
      // In Lead the camera stays on the leader, so the pinch's centre doesn't move it (unless
      // it was moved off it on the map).
      if (mode === 'lead' && !mapFree) zoomBy(camera, factor, range);
      else {
        const { cssWidth: w, cssHeight: h } = display.size;
        zoomAt(camera, factor, x, y, w, h, range);
      }
    },
    pan(dx, dy) {
      const onMap = mapM >= 0.5;
      if (mode !== 'send' && !onMap) return;
      if (mode === 'lead') mapFree = true;
      flight.on = false;
      glide.on = false;
      slide.x = slide.y = 0;
      pan(camera, dx, dy);
    },
    fling(vx, vy) {
      // Reduced motion: the camera only moves with the finger.
      const on = (mode === 'send' || mapFree) && !options.reducedMotion();
      slide.x = on ? vx : 0;
      slide.y = on ? vy : 0;
      if (on && (vx !== 0 || vy !== 0)) glide.on = false;
    },
    toWorld(x, y, out) {
      const { cssWidth: w, cssHeight: h } = display.size;
      out.x = screenToWorldX(camera, x, w);
      out.y = screenToWorldY(camera, y, h);
    },
    toScreen(x, y, out) {
      const { cssWidth: w, cssHeight: h } = display.size;
      out.x = worldToScreenX(camera, x, w);
      out.y = worldToScreenY(camera, y, h);
    },
    pushed(strength) {
      queries.getLeader(leader);
      bursts.push({ kind: 'push', x: leader.x, y: leader.y, strength, age: 0 });
    },
    sent(x, y) {
      bursts.push({ kind: 'sent', x, y, strength: 0, age: 0 });
    },
    touched(group, stopped) {
      queries.getGroups(groupList);
      for (let k = 0; k < groupList.count; k++) {
        if (groupList.id[k] !== group) continue;
        bursts.push({
          kind: stopped ? 'stop' : 'touch',
          x: groupList.cx[k] ?? 0,
          y: groupList.cy[k] ?? 0,
          strength: 0,
          age: 0,
          radius: groupReach(groupList, k),
        });
      }
    },
    hit(i, speed) {
      // Only a hit that would hurt shows (UI-003); a gentle touch is just a bounce.
      if (!(speed > queries.getTuning().impact.soft)) return;
      const { posX, posY } = queries.getSparkArrays();
      spark.x = posX[i] ?? 0;
      spark.y = posY[i] ?? 0;
      const kind = speed > queries.getTuning().impact.hard ? 'crash' : 'hit';
      bursts.push({ kind, x: spark.x, y: spark.y, strength: 0, age: 0 });
      if (i >= 0 && i < flash.length) flash[i] = FLASH_SECONDS;
    },
    wentOut(i) {
      const { posX, posY } = queries.getSparkArrays();
      // UI-003: it starts as big as its glow was last drawn, in world px so zooming keeps it.
      const wave = waves[i];
      const spark = followers[i];
      const drawn = wave?.visible ? wave.width : (spark?.width ?? 0);
      const radius = Math.max(drawn, OUT_MIN_SIZE) / 2 / Math.max(camera.zoom, 1e-3);
      bursts.push({ kind: 'out', x: posX[i] ?? 0, y: posY[i] ?? 0, strength: 0, age: 0, radius });
    },
    found(i) {
      const { posX, posY } = queries.getSparkArrays();
      bursts.push({ kind: 'found', x: posX[i] ?? 0, y: posY[i] ?? 0, strength: 0, age: 0 });
    },
    gathered(spark, mote) {
      // Drawn from where it was last frame; one gathered off screen just goes.
      for (let k = 0; k < seenCount; k++) {
        if (seenId[k] !== mote) continue;
        if (absorbs.length >= ABSORB_MAX) absorbs.shift();
        absorbs.push({ x: seenX[k] ?? 0, y: seenY[k] ?? 0, spark, age: 0, phase: k * PHASE_STEP });
        return;
      }
    },
    beaconLit(id) {
      beacons.lit(id);
      if (tuning.wave.zoomOut >= 0.5 && !options.reducedMotion()) {
        const { cssWidth: w, cssHeight: h } = display.size;
        moment.start(camera.zoom, w, h, tuning.beacons.radius);
      }
    },
    homeSettled() {
      if (tuning.wave.zoomOut >= 0.5 && !options.reducedMotion()) {
        const { cssWidth: w, cssHeight: h } = display.size;
        const { field, sight } = tuning;
        moment.start(camera.zoom, w, h, field.startPlanetRadius + Math.max(0, sight.homeLight));
      }
    },
    homeLanded(spark) {
      home.landed(spark);
    },
    onHome(x, y) {
      const { field } = tuning;
      if (!(field.startPlanetRadius > 0)) return false;
      const { cssWidth: w, cssHeight: h } = display.size;
      const hx = worldToScreenX(camera, field.startPlanetX, w);
      const hy = worldToScreenY(camera, field.startPlanetY, h);
      return Math.hypot(x - hx, y - hy) < field.startPlanetRadius * camera.zoom + HOME_HIT;
    },
    beaconFed(id) {
      beacons.fed(id);
    },
    rockMined(rockId, kind) {
      glowRocks.mined(rockId, kind);
    },
    crystalSet(kind) {
      glowRocks.set(kind);
    },
    interrupt() {
      moment.cancel();
    },
    onArrow(x, y) {
      return mode === 'send' && arrow.on && Math.hypot(x - arrow.x, y - arrow.y) < EDGE_HIT;
    },
    recentre() {
      queries.getLeader(leader);
      slide.x = slide.y = 0;
      glide.on = true;
      glide.x = leader.x;
      glide.y = leader.y;
    },
    get mapness() {
      return mapM;
    },
    mapMarkAt(x, y) {
      const { cssWidth: w, cssHeight: h } = display.size;
      return mapMarks.at(x, y, camera, w, h);
    },
    flyTo(x, y, zoom) {
      const range = zoomRange(tuning);
      if (mode === 'lead') mapFree = true;
      glide.on = false;
      slide.x = slide.y = 0;
      Object.assign(flight, {
        on: true,
        x0: camera.x,
        y0: camera.y,
        z0: camera.zoom,
        x,
        y,
        z: Math.max(range.zoomMin, Math.min(range.zoomMax, zoom)),
        t: 0,
        toYou: false,
      });
    },
    backToYou() {
      queries.getLeader(leader);
      glide.on = false;
      slide.x = slide.y = 0;
      Object.assign(flight, {
        on: true,
        x0: camera.x,
        y0: camera.y,
        z0: camera.zoom,
        x: leader.x,
        y: leader.y,
        z: tuning.map.backZoom,
        t: 0,
        toYou: true,
      });
    },
    setSelection(next) {
      selectedGroups = next;
    },
    setSplit(next) {
      split = next;
    },
    setHold(next) {
      hold = next;
    },
    markerAt(x, y) {
      let best = -1;
      let bestD = MARKER_HIT;
      for (let g = 0; g < MAX_GROUPS; g++) {
        if (marker.shown[g] !== 1) continue;
        const d = Math.hypot(x - (marker.x[g] ?? 0), y - (marker.y[g] ?? 0));
        if (d < bestD) {
          bestD = d;
          best = g;
        }
      }
      return best;
    },
    markerOf(group, out) {
      if (group < 0 || group >= MAX_GROUPS || marker.shown[group] !== 1) return false;
      out.x = marker.x[group] ?? 0;
      out.y = marker.y[group] ?? 0;
      out.gx = marker.gx[group] ?? 0;
      out.gy = marker.gy[group] ?? 0;
      out.r = marker.r[group] ?? 0;
      return true;
    },
    groupAt(x, y) {
      const { cssWidth: w, cssHeight: h } = display.size;
      queries.getGroups(groupList);
      let best = -1;
      let bestRadius = Infinity;
      for (let k = 0; k < groupList.count; k++) {
        const r = groupReach(groupList, k) * camera.zoom;
        const gx = worldToScreenX(camera, groupList.cx[k] ?? 0, w);
        const gy = worldToScreenY(camera, groupList.cy[k] ?? 0, h);
        if (Math.hypot(x - gx, y - gy) > r * GROUP_HIT_SCALE + GROUP_HIT_PAD) continue;
        if (r < bestRadius) {
          bestRadius = r;
          best = groupList.id[k] ?? -1;
        }
      }
      return best;
    },
    onLeader(x, y) {
      const { cssWidth: w, cssHeight: h } = display.size;
      queries.getLeader(leader);
      if (leader.index < 0) return false;
      const lx = worldToScreenX(camera, leader.x, w);
      const ly = worldToScreenY(camera, leader.y, h);
      return Math.hypot(x - lx, y - ly) < LEADER_HIT;
    },
    draw(alpha, seconds) {
      const { cssWidth: w, cssHeight: h } = display.size;
      const reduced = options.reducedMotion();
      // The beacon moment eases the camera out past the farthest zoom, then back (WLD-13).
      const momentZoom = moment.step(seconds);
      if (flight.on) {
        // A flight (Show, Back to you): eased, the zoom on its log so it feels even (UI-020).
        const dur = reduced ? 0 : Math.max(0.05, tuning.map.fly);
        flight.t = dur > 0 ? Math.min(1, flight.t + seconds / dur) : 1;
        const k = flight.t;
        const e = k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
        if (flight.toYou) {
          queries.getLeader(leader);
          flight.x = leader.x;
          flight.y = leader.y;
        }
        camera.zoom = Math.exp(
          Math.log(flight.z0) + (Math.log(flight.z) - Math.log(flight.z0)) * e,
        );
        camera.x = flight.x0 + (flight.x - flight.x0) * e;
        camera.y = flight.y0 + (flight.y - flight.y0) * e;
        if (k >= 1) {
          flight.on = false;
          if (flight.toYou) {
            mapFree = false;
            lockLeft = 0;
          }
        }
      }
      camera.zoom = Number.isNaN(momentZoom)
        ? clampZoom(camera.zoom, zoomRange(tuning))
        : momentZoom;
      const zoom = camera.zoom;
      mapM = mapness(zoom, tuning.map);
      // Pinched back in from the map in Lead: the camera glides back to your leader.
      if (mapFree && mode === 'lead' && mapM < 0.3 && !flight.on) {
        mapFree = false;
        lockLeft = tuning.camera.lockTime;
      }
      hud.setMap(mapM >= 0.5);
      queries.getLeader(leader);
      queries.getOrder(order);
      const li = leader.index;
      const lead = mode === 'lead';

      // The leader drawn between the last two steps.
      const lx = li >= 0 ? flock.x(li, alpha) : leader.x;
      const ly = li >= 0 ? flock.y(li, alpha) : leader.y;
      if (flight.on) {
        // The flight above moved the camera.
      } else if (lead && mapFree) {
        // On the map, moved off your leader: a flung drag slides on (CTL-22).
        if (slide.x !== 0 || slide.y !== 0) {
          pan(camera, slide.x * seconds, slide.y * seconds);
          slowFling(slide, seconds, tuning.camera);
        }
      } else if (lead) {
        // On the leader (FLK-03); after a switch to Lead it glides there first (UI-003).
        if (lockLeft > 0 && !reduced) {
          const lockTime = Math.max(1e-3, tuning.camera.lockTime);
          const k = Math.min(1, seconds * tuning.camera.ease + (1 - lockLeft / lockTime));
          camera.x += (lx - camera.x) * k;
          camera.y += (ly - camera.y) * k;
          lockLeft -= seconds;
        } else {
          lockLeft = 0;
          camera.x = lx;
          camera.y = ly;
        }
      } else if (glide.on) {
        const k = reduced ? 1 : Math.min(1, seconds * tuning.camera.ease);
        camera.x += (glide.x - camera.x) * k;
        camera.y += (glide.y - camera.y) * k;
        if (Math.hypot(glide.x - camera.x, glide.y - camera.y) < GLIDE_DONE) glide.on = false;
      } else if (slide.x !== 0 || slide.y !== 0) {
        // A flung pan slides on and slows (CTL-22): the world keeps moving the finger's way.
        pan(camera, slide.x * seconds, slide.y * seconds);
        slowFling(slide, seconds, tuning.camera);
      }
      const sx = (x: number): number => worldToScreenX(camera, x, w);
      const sy = (y: number): number => worldToScreenY(camera, y, h);
      const lsx = sx(lx);
      const lsy = sy(ly);

      fx.begin(camera.x, camera.y, zoom, w, h, seconds);
      // The star tile shows only with the sky off: the sky brings its own stars (UI-015 rev 7). As
      // a quality tier fades the sky out, the tile fades in under it (PH3.3).
      stars.visible = fx.skyShown < 1;
      stars.alpha = 1 - fx.skyShown;
      // Wrapped to one tile, so the stars always cover the screen and precision holds.
      if (stars.visible)
        stars.position.set(
          wrapTile(-camera.x * STAR_PARALLAX * zoom),
          wrapTile(-camera.y * STAR_PARALLAX * zoom),
        );
      clock += seconds;

      drawPlanets(w, h, zoom, sx, sy);
      smokeWaves.begin(seconds);
      home.draw(sx, sy, zoom, alpha, seconds, reduced);
      glowRocks.draw(
        sx,
        sy,
        { camX: camera.x, camY: camera.y, zoom, w, h },
        alpha,
        seconds,
        reduced,
      );
      drawMotes(w, h, zoom, sx, sy, alpha, seconds, reduced);
      drawDark(w, h, zoom, sx, sy, lx, ly, seconds, reduced, alpha);
      smokeWaves.end();

      // Followers, then the leader. In Send the selected group glows cool under its sparks.
      const count = flock.count;
      ensureFollowers(count);
      // With the crystals' boosts in them (PH4.7, DEC-0127).
      const boosted = queries.getTuning();
      const top = boosted.lead.topSpeed;
      const safe = boosted.send.safeSpeed;
      const sparkArrays = queries.getSparkArrays();
      const { velX, velY, turnRate, streamFactor, bendRate, density } = sparkArrays;
      const headingOf = sparkArrays.heading;
      const waveStrength = tuning.murmur.waves * (options.reducedMotion() ? REDUCED_WAVES : 1);
      const waveEase = Math.min(1, seconds * WAVE_EASE);
      const densityEase = Math.min(1, seconds * DENSITY_EASE);
      for (let i = 0; i < count; i++) flash[i] = Math.max(0, (flash[i] ?? 0) - seconds);
      // Light (PH2.1, UI-011 Shrink): each spark's drawn light eases to the sim's.
      // Glimmer (PH2.4, UI-013): a spark whose drawn light is still rising to the sim's is healing.
      easeShownLight(
        shown,
        glim,
        sparkArrays.light,
        count,
        seconds,
        tuning.light.showEase,
        LIGHT_MAX,
      );
      const { shrinkTo, dimTo } = tuning.light;
      for (let i = 0; i < count; i++)
        gleam[i] = Math.max(0, (gleam[i] ?? 0) - seconds * GLEAM_FADE);
      /** How much spark `i` twinkles now, 0 to 1: its glimmer at its own phase (steady if reduced). */
      const twinkle = (i: number): number => {
        const g = glim[i] ?? 0;
        if (g < 0.003) return 0;
        if (reduced) return g * GLIMMER_STEADY;
        const phase = (i * PHASE_STEP) % 1;
        return g * (0.5 + 0.5 * Math.sin((clock * GLIMMER_PACE + phase) * Math.PI * 2));
      };
      const half = Math.max(SPARK_HALF * zoom, SPARK_HALF_FLOOR);
      selection.visible = !lead;
      // The selected groups (PH1.12, DEC-0072): how many sparks they have, for the glow's strength.
      queries.getGroups(groupList);
      isSelected.fill(0);
      let selectedSize = 0;
      let selectedCount = 0;
      for (let k = 0; k < groupList.count; k++) {
        const g = groupList.id[k] ?? 0;
        if (!selectedGroups.has(g)) continue;
        isSelected[g] = 1;
        selectedSize += groupList.size[k] ?? 0;
        selectedCount++;
      }
      const sparkGroup = sparkArrays.group;
      const splitting = lead ? undefined : split;
      let splitColour = COOL;
      if (splitting) {
        for (let k = 0; k < groupList.count; k++) {
          if (groupList.id[k] === splitting.group)
            splitColour = groupColour(groupList.colour[k] ?? 0);
        }
      }
      const newColour = splitting ? groupColour(splitting.newColour) : COOL;
      const selectAlpha = SELECT_ALPHA * Math.min(1, SELECT_COUNT / Math.max(1, selectedSize));
      // The `orbits` look (DEC-0056): the flock's mean density and velocity, for brightness and streaks.
      const orbitsLook = Math.round(tuning.flock.model) === 2;
      const { depth } = sparkArrays;
      let meanDensity = 0;
      let meanVX = 0;
      let meanVY = 0;
      if (orbitsLook) {
        let members = 0;
        for (let i = 0; i < count; i++) {
          if (i === li || outOfPlay(sparkGroup[i] ?? 0)) continue;
          meanDensity += density[i] ?? 0;
          meanVX += velX[i] ?? 0;
          meanVY += velY[i] ?? 0;
          members++;
        }
        if (members > 0) {
          meanDensity /= members;
          meanVX /= members;
          meanVY /= members;
        }
      }
      const orbitHalf =
        Math.max(ORBIT_HALF_MIN, ORBIT_HALF * (1000 / Math.max(100, count)) ** ORBIT_HALF_POWER) *
        ORBIT_DOT_SCALE *
        Math.max(zoom, SPARK_HALF_FLOOR / ORBIT_HALF);
      for (let i = 0; i < followers.length; i++) {
        const spark = followers[i];
        const halo = glows[i];
        if (!spark || !halo) continue;
        const rush = rushes[i];
        const hitFlash = flashes[i];
        const wave = waves[i];
        if (!rush || !hitFlash || !wave) continue;
        // A spark out of play is not drawn: gone (DEC-0089), or on a planet, drawn by home (PH4.4).
        spark.visible = i < count && i !== li && !outOfPlay(sparkGroup[i] ?? 0);
        const g = sparkGroup[i] ?? 0;
        const inSplit = splitting !== undefined && g === splitting.group;
        const isChosen = inSplit && splitting.chosen[i] === 1;
        halo.visible = spark.visible && !lead && (isSelected[g] === 1 || inSplit);
        rush.visible = hitFlash.visible = wave.visible = false;
        if (!spark.visible) continue;
        const wx = flock.x(i, alpha);
        const wy = flock.y(i, alpha);
        const x = sx(wx);
        const y = sy(wy);
        const lit = clamp01(shown[i] ?? 1);
        const sizeBy = lightSize(lit, shrinkTo);
        /** The dot's half-size on screen, for its light and trail (PH3.1). */
        let dotHalf = half * sizeBy;
        const dimBy = lightDim(lit, dimTo);
        if (orbitsLook) {
          const near = clamp01(0.5 + 0.5 * (depth[i] ?? 0));
          const size = orbitHalf * (ORBIT_NEAR_SIZE + ORBIT_FAR_SIZE * near);
          const vx = velX[i] ?? 0;
          const vy = velY[i] ?? 0;
          const speed = Math.hypot(vx, vy);
          const against = Math.hypot(vx - meanVX, vy - meanVY);
          const streak =
            1 +
            Math.min(
              ORBIT_STREAK_CAP,
              (ORBIT_STREAK_OWN * speed + ORBIT_STREAK_AGAINST * against) / ORBIT_STREAK_PER,
            );
          const packed = (crowd[i] ?? 0) + ((density[i] ?? 0) - (crowd[i] ?? 0)) * densityEase;
          crowd[i] = packed;
          const worldSize = size / Math.max(zoom, 1e-3);
          const dim = 1 / (1 + ORBIT_CROWD * packed * worldSize * worldSize);
          const ratio = meanDensity > 0 ? packed / meanDensity : 1;
          const light =
            (ORBIT_FAR_LIGHT + ORBIT_NEAR_LIGHT * near) *
            dim *
            (ORBIT_DENSE_BASE + ORBIT_DENSE_PER * Math.min(ORBIT_DENSE_CAP, ratio));
          // Whiter when near and crowded; a spark losing light loses that too (UI-011); whiter
          // still as it twinkles while healing (UI-013 Glimmer).
          const tw = twinkle(i);
          // Absorb (UI-014): a spark that just gathered a mote flashes whiter.
          const gl = gleam[i] ?? 0;
          const white = Math.min(
            1,
            Math.min(
              1,
              ORBIT_WHITE_NEAR * near * near +
                ORBIT_WHITE_DENSE * Math.min(ORBIT_WHITE_CAP, Math.max(0, ratio - 1)),
            ) *
              lit +
              GLIMMER_WHITE * tw +
              GLEAM_WHITE * gl,
          );
          // Sharp (UI-009, DEC-0075): a dot in its colour and a short glow under it.
          const rushing = rushOf(speed, safe, top);
          const tint = sparkTint(white, rushing * SHARP_RUSH_WARM);
          const r =
            Math.max(SHARP_CORE_MIN, size * SHARP_CORE * (1 + SHARP_NEAR_BIG * (near - 0.5) * 2)) *
            sizeBy *
            (1 + GLEAM_SIZE * gl);
          const along = 1 + (streak - 1) * SHARP_STREAK;
          dotHalf = r;
          spark.texture = sharpDot;
          spark.tint = tint;
          spark.position.set(x, y);
          spark.rotation = headingOf[i] ?? 0;
          spark.width = r * 2 * along;
          spark.height = r * 2;
          spark.alpha = Math.min(
            1,
            SHARP_OPACITY * dimBy * (1 + GLIMMER_DOT * tw + GLEAM_DOT * gl),
          );
          // The short glow, unless the tier leaves the dot alone (T0 with quality.t0Glow 0, PH3.3).
          wave.visible = fx.sparkGlow;
          wave.texture = sharpGlow;
          wave.tint = tint;
          wave.position.set(x, y);
          wave.rotation = spark.rotation;
          wave.width = size * SHARP_GLOW * 2 * Math.sqrt(along) * sizeBy * (1 + GLEAM_DOT * gl);
          wave.height = size * SHARP_GLOW * 2 * sizeBy * (1 + GLEAM_DOT * gl);
          wave.alpha = Math.min(
            1,
            light * SHARP_GLOW_ALPHA * (lit + GLIMMER_GLOW * tw) + GLEAM_GLOW * gl,
          );
        } else {
          spark.texture = sparkTexture;
          spark.tint = 0xffffff;
          wave.tint = 0xffffff;
          // Light waves: brighter while turning in the murmuration, or bending in the stream.
          const s = streamFactor[i] ?? 0;
          const turning = Math.min(1, Math.abs(turnRate[i] ?? 0) / WAVE_TURN) * (1 - s);
          const bending = Math.min(1, (bendRate[i] ?? 0) * tuning.stream.bendBrightness) * s;
          const target = Math.max(turning, bending) * waveStrength;
          const b = (bright[i] ?? 0) + (target - (bright[i] ?? 0)) * waveEase;
          bright[i] = b;
          const packed = (crowd[i] ?? 0) + ((density[i] ?? 0) - (crowd[i] ?? 0)) * densityEase;
          crowd[i] = packed;
          const dim = (1 - STREAM_DIM * s) / (1 + DENSITY_DIM * packed);
          const along = half * 2 * (1 + WAVE_STRETCH * b) * sizeBy;
          const across = half * 2 * (1 - WAVE_SQUEEZE * b) * sizeBy;
          const turn = headingOf[i] ?? 0;
          spark.position.set(x, y);
          spark.rotation = turn;
          spark.width = along;
          spark.height = across;
          spark.alpha =
            (SPARK_BASE_ALPHA + WAVE_GOLD_ALPHA * (1 - b)) *
            dim *
            dimBy *
            (1 + GLEAM_DOT * (gleam[i] ?? 0));
          if (b > WAVE_MIN) {
            wave.visible = true;
            wave.texture = waveTexture;
            wave.position.set(x, y);
            wave.rotation = turn;
            wave.width = along;
            wave.height = across;
            wave.alpha = Math.min(1, b * WAVE_ALPHA) * dim * dimBy;
          }
        }
        // Warmer past the safe speed (FLK-84), as the leader is; Sharp warms its own colour instead.
        const over = orbitsLook ? 0 : rushOf(Math.hypot(velX[i] ?? 0, velY[i] ?? 0), safe, top);
        if (over > 0) {
          rush.visible = true;
          rush.position.set(x, y);
          rush.width = rush.height = half * 2 * FOLLOWER_RUSH_SCALE;
          rush.alpha = over * FOLLOWER_RUSH_ALPHA;
        }
        const flashLeft = flash[i] ?? 0;
        if (flashLeft > 0) {
          hitFlash.visible = true;
          hitFlash.position.set(x, y);
          hitFlash.width = hitFlash.height = half * 2 * FLASH_SCALE;
          hitFlash.alpha = Math.min(1, flashLeft * FLASH_ALPHA);
        }
        if (fx.wantsSparks) fx.spark(i, wx, wy, x, y, dotHalf, lit);
        if (inSplit && !isChosen) {
          // The split card is open: the ones that would stay dim a little (UI-007).
          spark.alpha *= UNCHOSEN_LIGHT;
          wave.alpha *= UNCHOSEN_LIGHT;
        }
        if (halo.visible) {
          halo.position.set(x, y);
          // Splitting: the ones that would go glow in the new group's colour, the rest in theirs.
          halo.tint = inSplit ? (isChosen ? newColour : splitColour) : COOL;
          halo.alpha = Math.min(1, selectAlpha * (isChosen ? CHOSEN_GLOW : 1));
          halo.width = halo.height = half * 2 * SELECT_SCALE;
        }
      }
      // Your spark shows its light as the others do (UI-011), its glow never quite out.
      const youLit = li >= 0 ? clamp01(shown[li] ?? 1) : 1;
      const scale = Math.max(zoom, LEADER_MIN_SCALE) * lightSize(youLit, shrinkTo);
      const rush = rushOf(leader.speed, safe, top);
      leaderGlow.visible = leaderCore.visible = li >= 0;
      leaderRush.visible = li >= 0 && rush > 0;
      leaderGlow.position.set(lsx, lsy);
      leaderGlow.width = leaderGlow.height = LEADER_HALF * 2 * scale;
      leaderGlow.alpha =
        LEADER_ALPHA *
        (LEADER_GLOW_FLOOR + (1 - LEADER_GLOW_FLOOR) * youLit) *
        (1 + LEADER_GLIMMER * (li >= 0 ? twinkle(li) : 0));
      leaderCore.position.set(lsx, lsy);
      leaderCore.width = leaderCore.height = CORE_HALF * 2 * scale;
      leaderCore.alpha = CORE_ALPHA * lightDim(youLit, dimTo);
      if (li >= 0 && fx.wantsSparks) {
        fx.light(lsx, lsy, fx.drawn.lightReach * LEADER_LIGHT_REACH * zoom, LEADER_LIGHT * youLit);
        fx.spark(li, lx, ly, lsx, lsy, CORE_HALF * scale * LEADER_TRAIL_HALF, youLit);
      }
      // The pool as a faint warm Halo round your spark (PH2.5, LGT-14, UI-014).
      poolShown += (queries.getLightPool() - poolShown) * Math.min(1, seconds * POOL_EASE);
      const fill = poolFill(poolShown, tuning.motes.fullLook);
      poolHalo.visible = li >= 0 && poolShown > 1;
      if (poolHalo.visible) {
        const base = LEADER_HALF * Math.max(zoom, LEADER_MIN_SCALE);
        poolHalo.position.set(lsx, lsy);
        poolHalo.width = poolHalo.height = base * 2 * (POOL_HALO_MIN + POOL_HALO_GROW * fill);
        poolHalo.alpha = Math.min(1, POOL_HALO_ALPHA + POOL_HALO_MORE * fill);
      }
      leaderRush.position.set(lsx, lsy);
      leaderRush.width = leaderRush.height = RUSH_HALF * 2 * scale;
      leaderRush.alpha = rush * RUSH_ALPHA;
      const leaderFlashLeft = li >= 0 ? (flash[li] ?? 0) : 0;
      leaderFlash.visible = leaderFlashLeft > 0;
      leaderFlash.position.set(lsx, lsy);
      leaderFlash.width = leaderFlash.height = LEADER_FLASH_HALF * 2 * scale;
      leaderFlash.alpha = Math.min(1, leaderFlashLeft * LEADER_FLASH_ALPHA);

      under.clear();
      if (lead && li >= 0 && leader.speed > HEADING_MIN_SPEED) {
        // The heading line, moved by how far the drawn leader is from its last step, so the
        // dots stay steady between steps.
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
        if (heading.hit && heading.count > 0) {
          // Where you would hit, coloured by how much it would hurt (FLK-84, UI-003).
          const end = heading.count - 1;
          const hx = sx((heading.x[end] ?? 0) + shiftX);
          const hy = sy((heading.y[end] ?? 0) + shiftY);
          const speed = heading.hitSpeed;
          const color =
            speed > queries.getTuning().impact.hard
              ? RED
              : speed > queries.getTuning().impact.soft
                ? AMBER
                : INK;
          const c = (CROSS_HALF * zoom) / Math.max(zoom, 0.6);
          under
            .moveTo(hx - c, hy - c)
            .lineTo(hx + c, hy + c)
            .moveTo(hx + c, hy - c)
            .lineTo(hx - c, hy + c)
            .stroke({ width: 2, color, alpha: 0.85 });
        }
      }
      // Groups on their way (PH1.12, UI-007): a dashed gold line to a pulsing ring where they were
      // sent; a group joining another, a dotted line in its colour to it.
      const pulse = reduced ? 0 : Math.sin(queries.getSimSeconds() * DEST_PULSE_RATE);
      for (let k = 0; k < groupList.count; k++) {
        if (groupList.id[k] === 0 || groupList.moving[k] !== 1) continue;
        const gx = sx(groupList.x[k] ?? 0);
        const gy = sy(groupList.y[k] ?? 0);
        const dx = sx(groupList.toX[k] ?? 0);
        const dy = sy(groupList.toY[k] ?? 0);
        if ((groupList.into[k] ?? -1) >= 0) {
          dashedLine(under, gx, gy, dx, dy, JOIN_DOT, JOIN_GAP);
          under.stroke({ width: 1.5, color: groupColour(groupList.colour[k] ?? 0), alpha: 0.6 });
          continue;
        }
        dashedLine(under, gx, gy, dx, dy, DEST_DASH, DEST_GAP);
        under.stroke({ width: 1.3, color: GOLD, alpha: 0.4 });
        const r = ((DEST_RING + DEST_PULSE * pulse) / Math.max(zoom, 0.5)) * zoom;
        under.circle(dx, dy, r).stroke({ width: 1.3, color: GOLD, alpha: 0.7 });
      }
      if (li >= 0 && order.kind === 'goto' && !order.arrived) {
        // Where the group was sent, until it arrives (UI-003): shown in either mode.
        const dx = sx(order.x);
        const dy = sy(order.y);
        dashedLine(under, lsx, lsy, dx, dy, DEST_DASH, DEST_GAP);
        under.stroke({ width: 1.3, color: GOLD, alpha: 0.4 });
        const r = ((DEST_RING + DEST_PULSE * pulse) / Math.max(zoom, 0.5)) * zoom;
        under.circle(dx, dy, r).stroke({ width: 1.3, color: GOLD, alpha: 0.7 });
      }

      // The map takes over (UI-020): sparks, their marks and beacons fade into the map's marks.
      const sparksShown = 1 - Math.min(1, Math.max(0, (mapM - 0.5) / 0.45));
      sparks.alpha = sparksShown;
      selection.alpha = sparksShown;
      fx.glow.alpha = sparksShown;
      under.alpha = 1 - mapM;
      marks.alpha = 1 - mapM;
      beacons.under.alpha = 1 - mapM;
      beacons.over.alpha = 1 - mapM;
      glowRocks.under.alpha = 1 - mapM;
      glowRocks.over.alpha = 1 - mapM;
      marks.clear();
      if (lead && li >= 0) {
        drawSpeedRing(marks, lsx, lsy, leader.speed / top, safe / top);
        // Braking (a finger held still, DEC-0082, UI-010): cool chevrons ahead, against the travel.
        if (leader.braking && leader.speed > BRAKE_MIN_SPEED) {
          const pulse = reduced
            ? 1
            : 0.55 + 0.45 * Math.sin(queries.getSimSeconds() * BRAKE_PULSE_RATE);
          drawBrake(marks, lsx, lsy, leader.velX / leader.speed, leader.velY / leader.speed, pulse);
        }
      }
      marker.shown.fill(0);
      const glow = reduced ? 1 : 0.75 + 0.25 * Math.sin(queries.getSimSeconds() * DEST_PULSE_RATE);
      if (!lead) {
        // Selected groups: a dashed cool ring round each (UI-007).
        for (let k = 0; k < groupList.count; k++) {
          if (isSelected[groupList.id[k] ?? 0] !== 1) continue;
          const r = groupReach(groupList, k) * zoom * GROUP_RING_SCALE + GROUP_RING_PAD;
          dashedCircle(marks, sx(groupList.cx[k] ?? 0), sy(groupList.cy[k] ?? 0), r, 3, 6);
          marks.stroke({ width: 1.5, color: COOL, alpha: 0.55 * glow });
        }
        // The split: where the new group will go.
        if (splitting) {
          dashedCircle(marks, sx(splitting.x), sy(splitting.y), splitting.radius * zoom, 4, 6);
          marks.stroke({ width: 1.5, color: newColour, alpha: 0.7 });
        }
        // A hold that would send, or the chooser: dashed gold lines from the groups to the point.
        if (hold) {
          const px = hold.world ? sx(hold.x) : hold.x;
          const py = hold.world ? sy(hold.y) : hold.y;
          for (const id of hold.groups) {
            for (let k = 0; k < groupList.count; k++) {
              if (groupList.id[k] !== id) continue;
              dashedLine(marks, sx(groupList.cx[k] ?? 0), sy(groupList.cy[k] ?? 0), px, py, 5, 7);
            }
          }
          marks.stroke({ width: 1.5, color: GOLD, alpha: 0.45 });
          if (hold.world) {
            marks
              .circle(px, py, 12 + 4 * glow)
              .stroke({ width: 2, color: GOLD, alpha: 0.9 * glow });
          }
        }
      }
      // Markers in both modes (DEC-0074); selection shows only in Send.
      hud.hideLabelsFrom(mapM >= 0.5 ? 0 : drawMarkers(w, h, zoom, glow, lead, sx, sy));
      if (lead && li >= 0 && aim.active && !aim.reading.isTap) {
        drawPush(marks, lsx, lsy, aim.reading);
      }
      if (lead && aim.active && !aim.reading.isTap) {
        drawThread(marks, aim, tuning.input.swipeFullLength);
      }

      let puffsUsed = 0;
      for (let k = bursts.length - 1; k >= 0; k--) {
        const burst = bursts[k];
        if (!burst) continue;
        const look = BURSTS[burst.kind];
        burst.age += seconds;
        if (burst.age >= look.seconds) {
          bursts.splice(k, 1);
          continue;
        }
        const f = burst.age / look.seconds;
        if (burst.kind === 'out') {
          // UI-003: the spark's glow, in amber, swells to twice its size and fades from half.
          let puff = puffs[puffsUsed];
          if (!puff) {
            puff = new Sprite({ texture: rushTexture, anchor: 0.5, alpha: 0, blendMode: 'add' });
            puffs.push(puff);
            puffLayer.addChild(puff);
          }
          puffsUsed++;
          const grow = reduced ? 1 : 1 + f;
          puff.visible = true;
          puff.position.set(sx(burst.x), sy(burst.y));
          puff.width = puff.height = (burst.radius ?? 0) * 2 * zoom * grow;
          puff.alpha = OUT_ALPHA * (1 - f);
          continue;
        }
        const onScreen = burst.kind === 'lead' || burst.kind === 'send';
        const x = onScreen ? burst.x : sx(burst.x);
        const y = onScreen ? burst.y : sy(burst.y);
        const around = burst.radius === undefined ? 0 : burst.radius * zoom;
        const radius = around + burstRadius(burst, f) * (reduced ? 0.8 : 1);
        marks
          .circle(x, y, radius)
          .stroke({ width: look.width, color: look.color, alpha: 0.7 * (1 - f) });
      }
      for (let k = puffsUsed; k < puffs.length; k++) {
        const puff = puffs[k];
        if (puff) puff.visible = false;
      }

      // In Send, a gold arrow at the edge points to you when you are off screen (UI-003).
      arrow.on = !lead && mapM < 0.5 && li >= 0 && (lsx < 0 || lsx > w || lsy < 0 || lsy > h);
      if (arrow.on) {
        arrow.x = clampTo(lsx, EDGE_MARGIN, w - EDGE_MARGIN);
        arrow.y = clampTo(lsy, EDGE_TOP, h - EDGE_BOTTOM);
        drawEdgeArrow(marks, arrow.x, arrow.y, Math.atan2(lsy - arrow.y, lsx - arrow.x));
      }

      mapMarks.draw(mapM, camera, w, h, clock);
      fx.end();
      hud.update(leader.speed, safe, selectedCount);
    },
    destroy() {
      unsubscribeResize();
      hud.destroy();
      mapMarks.destroy();
      fx.destroy();
      beacons.destroy();
      home.destroy();
      glowRocks.destroy();
      smokeWaves.destroy();
      darkness.destroy();
      root.destroy({ children: true });
      for (const texture of [
        sparkTexture,
        leaderTexture,
        coreTexture,
        rushTexture,
        selectTexture,
        starTexture,
        startGlowTexture,
        halo,
        ...planetTextures,
      ]) {
        texture.destroy(true);
      }
    },
  };
}

/** `v` kept between `lo` and `hi`; `lo` wins on a screen too small for both. */
function clampTo(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/** The edge arrow (UI-003): a small gold triangle at `x`, `y` pointing along `angle`. */
function drawEdgeArrow(g: Graphics, x: number, y: number, angle: number): void {
  g.poly([
    x + Math.cos(angle) * 11,
    y + Math.sin(angle) * 11,
    x + Math.cos(angle + 2.4) * 9,
    y + Math.sin(angle + 2.4) * 9,
    x + Math.cos(angle - 2.4) * 9,
    y + Math.sin(angle - 2.4) * 9,
  ]).fill({ color: GOLD, alpha: 0.9 });
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/** An offset wrapped into (-STAR_TILE, 0]. */
function wrapTile(offset: number): number {
  const r = offset % STAR_TILE;
  return r > 0 ? r - STAR_TILE : r;
}

/**
 * The speed ring round the leader (UI-003): a faint track over a dark band, filled clockwise
 * from the top with speed (`f`, share of top speed), cool up to the safe speed (`fs`) and amber
 * past it, with a tick at the safe speed. Where you were headed (UI-004 rev 9, DEC-0058) went
 * with thrust that stayed on (DEC-0065, since replaced by kicks, DEC-0080).
 */
function drawSpeedRing(g: Graphics, x: number, y: number, f: number, fs: number): void {
  const R = RING_RADIUS;
  const a0 = -Math.PI / 2;
  const full = Math.PI * 2;
  const at = (share: number): number => a0 + full * clamp01(share);
  const arc = (from: number, to: number): Graphics =>
    g.moveTo(x + Math.cos(from) * R, y + Math.sin(from) * R).arc(x, y, R, from, to);
  const speed = clamp01(f);
  const safe = clamp01(fs);
  g.circle(x, y, R).stroke({ width: RING_UNDER_WIDTH, color: RING_UNDER, alpha: RING_UNDER_ALPHA });
  g.circle(x, y, R).stroke({ width: RING_WIDTH, color: 0xffffff, alpha: 0.1 });
  if (speed > 0.01) {
    const coolTo = Math.min(speed, safe);
    if (coolTo > 0) {
      arc(at(0), at(coolTo)).stroke({ width: RING_WIDTH, color: COOL, alpha: 0.7, cap: 'round' });
    }
    if (speed > safe) {
      arc(at(safe), at(speed)).stroke({
        width: RING_WIDTH,
        color: AMBER,
        alpha: 0.95,
        cap: 'round',
      });
    }
  }
  const ta = at(safe);
  g.moveTo(x + Math.cos(ta) * (R - RING_TICK), y + Math.sin(ta) * (R - RING_TICK))
    .lineTo(x + Math.cos(ta) * (R + RING_TICK), y + Math.sin(ta) * (R + RING_TICK))
    .stroke({ width: 1.5, color: INK, alpha: 0.8, cap: 'round' });
}

/**
 * Braking (UI-010, DEC-0082): two cool chevrons just ahead of the speed ring, pointing back at
 * the leader along its travel (`ux`, `uy`), the nearer brighter, pulsing by `pulse` (0 to 1).
 */
function drawBrake(g: Graphics, x: number, y: number, ux: number, uy: number, pulse: number): void {
  const nx = -uy;
  const ny = ux;
  for (let k = 0; k < 2; k++) {
    const d = RING_RADIUS + BRAKE_GAP + k * BRAKE_STEP;
    const cx = x + ux * d;
    const cy = y + uy * d;
    g.moveTo(cx + nx * BRAKE_HALF + ux * BRAKE_DEPTH, cy + ny * BRAKE_HALF + uy * BRAKE_DEPTH)
      .lineTo(cx, cy)
      .lineTo(cx - nx * BRAKE_HALF + ux * BRAKE_DEPTH, cy - ny * BRAKE_HALF + uy * BRAKE_DEPTH)
      .stroke({
        width: 2,
        color: COOL,
        alpha: pulse * (k === 0 ? 0.9 : 0.5),
        cap: 'round',
        join: 'round',
      });
  }
}

/**
 * While swiping (UI-003): a gold arrow from the leader along the push, longer and thicker for
 * a stronger one. The dashed line to the heading the push would give went with DEC-0065; since
 * DEC-0080 a push is a small kick, and the heading line shows where you coast.
 */
function drawPush(g: Graphics, x: number, y: number, reading: Readonly<SwipeReading>): void {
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

/** Adds a dashed circle to `g`'s current path; stroke it afterwards. */
function dashedCircle(
  g: Graphics,
  x: number,
  y: number,
  r: number,
  dash: number,
  gap: number,
): void {
  if (!(r > 0)) return;
  const step = (dash + gap) / r;
  const on = dash / r;
  for (let a = 0; a < Math.PI * 2; a += step) {
    const e = Math.min(Math.PI * 2, a + on);
    g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r).arc(x, y, r, a, e);
  }
}

/** A marker's count: 999, then 1.2k (UI-007). */
function shortCount(n: number): string {
  return n < 1000 ? String(n) : `${(n / 1000).toFixed(1)}k`;
}

/** How far round its middle a group's ring and hit circle go, world px (PH1.12). */
function groupReach(list: GroupList, k: number): number {
  return Math.max(list.radius[k] ?? 0, (list.spread[k] ?? 0) * SPREAD_REACH);
}
