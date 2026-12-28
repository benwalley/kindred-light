import {
  cacheArea,
  cacheHolds,
  cacheMargin,
  cacheStrips,
  nextCacheCentre,
  type CacheArea,
} from './sky-place';

/** A texture the plan draws a cache into: only its size matters here. */
export interface CacheSurface {
  readonly width: number;
  readonly height: number;
}

/** A cache, drawn or being drawn: its texture, where it is and what it was drawn with. */
export interface PlannedCache<T extends CacheSurface> extends CacheArea {
  readonly tex: T;
  /** The look and the grade (cost settings) it was drawn with: versions, compared, never read. */
  readonly look: number;
  readonly grade: number;
  /** Strips it is drawn in, and the next to draw. */
  readonly strips: number;
  row: number;
}

/** What draws: textures and strips. nebula.ts draws with the GPU; tests count. */
export interface CachePainter<T extends CacheSurface> {
  take(width: number, height: number): T;
  giveBack(tex: T): void;
  /** Called before the strips of one frame for `job`, to set what is the same for all of them. */
  begin(job: PlannedCache<T>): void;
  /** Draws texel rows `y0` to `y1` of `job.tex`, sky rows `u0` to `u1` (units, top down). */
  paint(job: PlannedCache<T>, y0: number, y1: number, u0: number, u1: number): void;
}

/**
 * Spare cache textures, kept to reuse (PH3.2, PH3.3): at most `most`, all the size last taken.
 * Taking a new size (a tier's grade, a turned phone) frees the spares, and a texture of another
 * size given back is freed, not kept: the caches drawn from now on are the new size.
 */
export class SparePool<T extends CacheSurface> {
  private readonly spare: T[] = [];
  private width = 0;
  private height = 0;

  constructor(
    private readonly most: number,
    private readonly create: (width: number, height: number) => T,
    private readonly free: (tex: T) => void,
  ) {}

  /** Spares held now. */
  get size(): number {
    return this.spare.length;
  }

  take(width: number, height: number): T {
    if (width !== this.width || height !== this.height) {
      this.clear();
      this.width = width;
      this.height = height;
    }
    return this.spare.pop() ?? this.create(width, height);
  }

  giveBack(tex: T): void {
    const fits = tex.width === this.width && tex.height === this.height;
    if (fits && this.spare.length < this.most) this.spare.push(tex);
    else this.free(tex);
  }

  /** Frees every spare. */
  clear(): void {
    for (const tex of this.spare) this.free(tex);
    this.spare.length = 0;
  }
}

/** One frame's settings. */
export interface PlanSettings {
  /** A version of every look setting (colours, cover...): a change draws the cache again at once. */
  look: number;
  /** A version of the cost settings (`skyRes`, `skySteps`, set by the tier): a change, in strips. */
  grade: number;
  /** Cache texels per CSS px (1 / `fx.skyRes`). */
  density: number;
  /** Strips a frame at most (`fx.skyStrips`). */
  perFrame: number;
  /** With nothing shown, draw the first cache at once (the game's first frame) or in strips. */
  instant: boolean;
  /** Whether to keep drawing: false while the sky fades out, when nothing new starts. */
  drawing: boolean;
}

/** A new cache fades in over the last for this long, s. */
export const FADE_S = 0.4;
/** The largest cache texture, texels. */
export const MAX_TEXELS = 2048;

/**
 * When and where the nebula cache is drawn (PH3.2, PH3.3, DEC-0102, DEC-0104): pure, so the rule
 * that no frame draws more than `fx.skyStrips` strips is unit-tested over thousands of frames
 * (tests/unit/ph3-3-sky-strips.test.ts). nebula.ts draws what it says.
 *
 * - A cache is drawn a few strips a frame, centred a little ahead of the view, when the view will
 *   soon near the edge of the latest or the zoom changes by a fifth; the new one fades in over the
 *   old for `FADE_S`.
 * - A change of grade (a quality tier changing `skyRes` or `skySteps`) draws a new cache in
 *   strips, the same way: no tier change ever draws one whole in a frame.
 * - It is drawn all at once only on the game's first frame (`instant`, nothing shown yet), when
 *   the look changes (a tuning panel edit) or when the view jumps out of the cache: nothing on
 *   screen would do. With nothing shown otherwise (the sky coming back on), the first cache is
 *   drawn in strips and shown when done; the sky fades in then (sky.ts).
 * - While the sky fades out (`drawing` false) nothing new starts; if the view leaves the cache
 *   then, the cache is let go and the sky hides at once.
 *
 * Allocates only when a cache starts (a texture from the painter's spares and its record).
 */
export class NebulaPlan<T extends CacheSurface> {
  shown: PlannedCache<T> | undefined;
  incoming: PlannedCache<T> | undefined;
  /** How far `incoming` has faded in over `shown`, 0 to 1. */
  fade = 1;
  /** For checking: caches drawn at once and in strips, and strips drawn this frame. */
  atOnce = 0;
  inStrips = 0;
  stripsThisFrame = 0;
  /** The most strips any frame drew, frames that drew a cache at once left out. */
  most = 0;
  private job: PlannedCache<T> | undefined;
  private readonly last = { x: 0, y: 0, vx: 0, vy: 0, set: false };

  /**
   * Keeps the cache ahead of the view at sky place `x`, `y` and `ppu` screen px per unit on a
   * `width` × `height` screen, `seconds` since the last frame.
   */
  update(
    painter: CachePainter<T>,
    x: number,
    y: number,
    ppu: number,
    width: number,
    height: number,
    seconds: number,
    s: Readonly<PlanSettings>,
  ): void {
    this.stripsThisFrame = 0;
    this.track(x, y, seconds);
    if (!s.drawing) {
      // Fading out: finish a crossfade under way, start nothing. If the view leaves the cache
      // (a jump, a pinch out, a turned phone), let it go: what shows past its edge is smeared, and
      // drawing a new one whole would hitch the phone the fade is meant to help.
      this.dropJob(painter);
      const latest = this.incoming ?? this.shown;
      if (latest && !cacheHolds(latest, x, y, ppu, width, height, 0)) this.release(painter);
      else this.advanceFade(painter, seconds);
      return;
    }
    const latest = this.incoming ?? this.shown;
    if (latest) {
      if (latest.look !== s.look || !cacheHolds(latest, x, y, ppu, width, height, 0)) {
        this.drawAtOnce(painter, x, y, ppu, width, height, s);
        return;
      }
    } else if (s.instant) {
      this.drawAtOnce(painter, x, y, ppu, width, height, s);
      return;
    }

    const job = this.job;
    if (job) {
      const stale =
        job.look !== s.look ||
        job.grade !== s.grade ||
        // With nothing shown the job is what will show: it must still hold the view.
        (!latest && !cacheHolds(job, x, y, ppu, width, height, 0));
      if (stale) this.dropJob(painter);
    }
    if (!this.job) {
      if (!latest) {
        this.job = this.newJob(painter, x, y, ppu, width, height, s);
      } else {
        const next = nextCacheCentre(latest, x, y, ppu, this.last.vx, this.last.vy, width, height);
        if (next) this.job = this.newJob(painter, next.x, next.y, ppu, width, height, s);
        else if (latest.grade !== s.grade)
          this.job = this.newJob(painter, x, y, ppu, width, height, s);
      }
    }
    const perFrame = Math.max(1, Math.round(s.perFrame));
    const ready = this.job;
    if (ready && this.fade >= 1 && this.paint(painter, ready, perFrame)) {
      this.job = undefined;
      if (!latest) {
        // The first cache since the sky came on: shown as it is (the sky itself fades in).
        this.shown = ready;
        this.fade = 1;
      } else {
        if (this.incoming) {
          if (this.shown) painter.giveBack(this.shown.tex);
          this.shown = this.incoming;
        }
        this.incoming = ready;
        this.fade = 0;
      }
      this.inStrips++;
    }
    this.advanceFade(painter, seconds);
    if (this.stripsThisFrame > this.most) this.most = this.stripsThisFrame;
  }

  /** Gives back every cache (the sky is off and faded out). */
  release(painter: CachePainter<T>): void {
    this.dropJob(painter);
    if (this.shown) painter.giveBack(this.shown.tex);
    if (this.incoming) painter.giveBack(this.incoming.tex);
    this.shown = this.incoming = undefined;
    this.fade = 1;
    this.last.set = false;
  }

  /** Whether a cache is being drawn in strips. */
  get drawingStrips(): boolean {
    return this.job !== undefined;
  }

  private track(x: number, y: number, seconds: number): void {
    const last = this.last;
    if (last.set && seconds > 0) {
      const k = Math.min(1, seconds * 4);
      last.vx += ((x - last.x) / seconds - last.vx) * k;
      last.vy += ((y - last.y) / seconds - last.vy) * k;
    }
    // A jump (a new place, the first frame) is not motion.
    if (!last.set || Math.hypot(x - last.x, y - last.y) > 2) last.vx = last.vy = 0;
    last.x = x;
    last.y = y;
    last.set = true;
  }

  private advanceFade(painter: CachePainter<T>, seconds: number): void {
    if (!this.incoming) return;
    this.fade = Math.min(1, this.fade + seconds / FADE_S);
    if (this.fade < 1) return;
    if (this.shown) painter.giveBack(this.shown.tex);
    this.shown = this.incoming;
    this.incoming = undefined;
  }

  private drawAtOnce(
    painter: CachePainter<T>,
    x: number,
    y: number,
    ppu: number,
    width: number,
    height: number,
    s: Readonly<PlanSettings>,
  ): void {
    this.dropJob(painter);
    const job = this.newJob(painter, x, y, ppu, width, height, s);
    this.paint(painter, job, job.strips);
    if (this.shown) painter.giveBack(this.shown.tex);
    if (this.incoming) painter.giveBack(this.incoming.tex);
    this.shown = job;
    this.incoming = undefined;
    this.fade = 1;
    this.atOnce++;
  }

  private dropJob(painter: CachePainter<T>): void {
    if (this.job) painter.giveBack(this.job.tex);
    this.job = undefined;
  }

  private newJob(
    painter: CachePainter<T>,
    cx: number,
    cy: number,
    ppu: number,
    width: number,
    height: number,
    s: Readonly<PlanSettings>,
  ): PlannedCache<T> {
    const area = cacheArea(cx, cy, ppu, width, height);
    const m = cacheMargin(width, height);
    const tw = Math.max(1, Math.min(MAX_TEXELS, Math.round((width + 2 * m) * s.density)));
    const th = Math.max(1, Math.min(MAX_TEXELS, Math.round((height + 2 * m) * s.density)));
    return {
      ...area,
      tex: painter.take(tw, th),
      look: s.look,
      grade: s.grade,
      row: 0,
      strips: cacheStrips(area.uh),
    };
  }

  /** Draws the job's next `count` strips; true when it is done. */
  private paint(painter: CachePainter<T>, job: PlannedCache<T>, count: number): boolean {
    if (job.row >= job.strips) return true;
    painter.begin(job);
    const h = job.tex.height;
    const top = job.cy - job.uh / 2;
    for (let k = 0; k < count && job.row < job.strips; k++, job.row++) {
      const y0 = Math.round((h * job.row) / job.strips);
      const y1 = Math.round((h * (job.row + 1)) / job.strips);
      this.stripsThisFrame++;
      if (y1 <= y0) continue;
      painter.paint(job, y0, y1, top + (job.uh * y0) / h, top + (job.uh * y1) / h);
    }
    return job.row >= job.strips;
  }
}
