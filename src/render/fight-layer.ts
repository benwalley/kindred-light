import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import type { Tuning } from '../config/tuning';
import { lightLimit, SHADE_ROOM, type SimQueries } from '../sim';
import { groupColour } from './group-colours';
import { lightDim, lightSize } from './light-look';

/**
 * The fight (PH5.3, LGT-33, GLM-23, GLM-35) as the approved mockups draw it:
 *
 * - **Shades in flight** (UI-023 rev 2, DEC-0138): a dim violet core, soft at its edge, in a
 *   blackness 2.5 times a spark's glow, the play scene's spark size; a shade losing light shrinks
 *   and dims as a spark does (UI-024).
 * - **The duel** (UI-024 rev 4, DEC-0139 to DEC-0141): a ribbon beam of two twisting strands from
 *   each, each duel with its own twist, width and speed, at 40% beam strength, in its own colour
 *   (its group's against violet), white-hot only just before the knot where they meet. The knot
 *   sits where their light puts it, pushed toward the side that is losing (Tug), and throws off
 *   48 sparks of glitter a second, each lasting 0.35 s on average.
 * - **Going out:** a burst: a quick flash, a little cloud bursting out and a sprinkle of glitter,
 *   for a shade (`ShadeOut`) and for a spark that goes out in a duel.
 *
 * Over the dark, like the sparks, so a swarm coming is never hidden in it (STD-D02): the shades
 * under the sparks, the beams and pops over them. Reduced motion: still ribbons, no flicker and no
 * glitter. How it scales: the shades out (at most `SHADE_ROOM`) and at most `MAX_BEAMS` beams, the
 * ones in view; glitter and pops have fixed pools.
 */
export interface FightLayer {
  /** Shades in flight: under the sparks. */
  readonly under: Container;
  /** Beams, knots, glitter and pops: over the sparks. */
  readonly over: Container;
  /** Call before each sim step: remembers where the shades are now, to draw between steps. */
  capture(): void;
  /** Shade `slot` just went out (a `ShadeOut` event): it bursts where it was. */
  shadeOut(slot: number): void;
  /**
   * Spark `spark` just went out at world (`x`, `y`): if it was in a duel it bursts in its group's
   * colour (`colour`, an index) and this returns true; otherwise false, and the play scene draws
   * its own (UI-003).
   */
  sparkOut(spark: number, x: number, y: number, colour: number): boolean;
  /**
   * Draws a frame. `half` is the play scene's spark size, screen px; `sparkX`/`sparkY` give a
   * spark's world place between steps; `colourOf` its group's colour index.
   */
  draw(frame: FightFrame): void;
  destroy(): void;
}

export interface FightFrame {
  readonly sx: (x: number) => number;
  readonly sy: (y: number) => number;
  readonly zoom: number;
  readonly w: number;
  readonly h: number;
  readonly alpha: number;
  readonly seconds: number;
  readonly reduced: boolean;
  readonly half: number;
  readonly sparkX: (i: number, alpha: number) => number;
  readonly sparkY: (i: number, alpha: number) => number;
  readonly colourOf: (spark: number) => number;
}

/** UI-023 rev 2 (DEC-0138): hue 266, brightness 0.2, core × 0.55, soft edge 0.85, blackness × 2.5. */
const SHADE_BRIGHT = 0.2;
const SHADE_CORE = 0.55;
const SHADE_SOFT = 0.85;
const SHADE_DARK = 2.5;
/** A flying shade is the play scene's spark size (UI-024's `flySize`). */
const FLY_SCALE = 0.9;
/** How a shade losing light shrinks and dims (UI-024). */
const SHRINK_TO = 0.4;
const DIM_TO = 0.68;
/** Its drawn light eases to the sim's this fast a second (UI-024), so a loss is seen (LGT-06). */
const SHOW_EASE = 4;
/** UI-024 rev 4 (DEC-0141): beam strength 40%, two strands. */
const BEAM = 0.4;
const STRANDS = 2;
const STROKE_STEPS = 14;
/** Glitter where beams meet: this many a second per duel, lasting this long on average. */
const GLITTER_RATE = 48;
const GLITTER_LIFE = 0.35;
const GLITTER_SPEED = 45;
const GLITTER_MAX = 1500;
/** The burst as one goes out (DEC-0141). */
const POP_LIFE = 0.65;
const POP_FLASH = 0.16;
const POP_PUFFS = 7;
const POP_MAX = 64;
const POP_GLITTER = 9;
/** The most beams drawn a frame. */
const MAX_BEAMS = 96;
/** Screen px past the view a beam can reach into it from. */
const VIEW_PAD = 120;
const VIOLET = 0xa87bff;
const SHADE_POP = 0xc9b2ff;
const WHITE = 0xffffff;
const TAU = Math.PI * 2;

function hsl(h: number, s: number, l: number): number {
  const k = (n: number): number => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number): number => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return (Math.round(f(0) * 255) << 16) | (Math.round(f(8) * 255) << 8) | Math.round(f(4) * 255);
}
const SHADE_COL = hsl(266, 0.85, 0.32 + 0.38 * SHADE_BRIGHT);

/** A steady number from 0 to 1 for `a`, `b`, `c`. */
function hash(a: number, b: number, c = 0): number {
  let h = (a * 374761393 + b * 668265263 + c * 2246822519) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function mix(a: number, b: number, k: number): number {
  const c = (sh: number): number => Math.round(((a >> sh) & 255) * (1 - k) + ((b >> sh) & 255) * k);
  return (c(16) << 16) | (c(8) << 8) | c(0);
}

/** A colour with its channels stretched apart: the same hue, deeper. */
function deeper(c: number): number {
  const r = (c >> 16) & 255;
  const g = (c >> 8) & 255;
  const b = c & 255;
  const lo = Math.min(r, g, b);
  const hi = Math.max(r, g, b);
  if (hi - lo < 1) return c;
  const s = (v: number): number => Math.round(((v - lo) / (hi - lo)) * 255);
  return (s(r) << 16) | (s(g) << 8) | s(b);
}

/**
 * A spark's beam (UI-024): its own colour, deepened so it holds against the white of the knot;
 * gold leans warmer.
 */
export function beamColour(index: number): number {
  const c = groupColour(index);
  return index === 0 ? mix(c, 0xffa030, 0.35) : mix(c, deeper(c), 0.4);
}

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

export function createFightLayer(options: {
  readonly queries: SimQueries;
  readonly tuning: Tuning;
  /** A soft round glow, white, tinted per use. */
  readonly glow: Texture;
  /** A small crisp dot, white. */
  readonly dot: Texture;
  /** A dot soft at its edge, white: a flying shade's core (UI-023 rev 2). */
  readonly softDot: Texture;
}): FightLayer {
  const { queries, glow, dot, softDot } = options;
  const under = new Container({ label: 'shades' });
  const halos = new Container({ label: 'shade blackness' });
  const glows = new Container({ label: 'shade glows', blendMode: 'add' });
  const cores = new Container({ label: 'shade cores', blendMode: 'add' });
  under.addChild(halos, glows, cores);
  const over = new Container({ label: 'fight' });
  const beams = new Graphics({ label: 'beams', blendMode: 'add' });
  const knots = new Container({ label: 'knots', blendMode: 'add' });
  const sparkles = new Container({ label: 'glitter', blendMode: 'add' });
  over.addChild(beams, knots, sparkles);

  const pools = new Map<Container, { list: Sprite[]; used: number }>();
  const sprite = (parent: Container, texture: Texture): Sprite => {
    let pool = pools.get(parent);
    if (!pool) {
      pool = { list: [], used: 0 };
      pools.set(parent, pool);
    }
    let s = pool.list[pool.used];
    if (!s) {
      s = new Sprite({ texture, anchor: 0.5 });
      pool.list.push(s);
      parent.addChild(s);
    }
    pool.used++;
    s.texture = texture;
    s.visible = true;
    return s;
  };

  // Where each shade was before the last step, and whether it was out then.
  const prevX = new Float32Array(SHADE_ROOM);
  const prevY = new Float32Array(SHADE_ROOM);
  const prevOut = new Uint8Array(SHADE_ROOM);
  const shown = new Float32Array(SHADE_ROOM).fill(1);

  // Glitter: world px, world px a second, its age and life, colour and size.
  const gx = new Float32Array(GLITTER_MAX);
  const gy = new Float32Array(GLITTER_MAX);
  const gvx = new Float32Array(GLITTER_MAX);
  const gvy = new Float32Array(GLITTER_MAX);
  const gAge = new Float32Array(GLITTER_MAX);
  const gLife = new Float32Array(GLITTER_MAX);
  const gCol = new Uint32Array(GLITTER_MAX);
  const gSize = new Float32Array(GLITTER_MAX);
  let glitter = 0;
  // Pops: world px, age, colour and seed.
  const px = new Float32Array(POP_MAX);
  const py = new Float32Array(POP_MAX);
  const pAge = new Float32Array(POP_MAX);
  const pCol = new Uint32Array(POP_MAX);
  const pSeed = new Uint32Array(POP_MAX);
  let pops = 0;
  let popSeed = 1;
  let clock = 0;
  let zoomNow = 1;
  let reducedNow = false;

  const sprinkle = (
    x: number,
    y: number,
    n: number,
    speed: number,
    cols: readonly number[],
    dirX: number,
    dirY: number,
    life: number,
    linger: number,
  ): void => {
    const z = Math.max(0.3, zoomNow);
    for (let k = 0; k < n && glitter < GLITTER_MAX; k++) {
      let a = Math.random() * TAU;
      // Thrown mostly across the beams, as sparks fly sideways off a meeting point.
      if (dirX || dirY) {
        a =
          Math.atan2(dirY, dirX) +
          Math.PI / 2 +
          (Math.random() < 0.5 ? 0 : Math.PI) +
          (Math.random() - 0.5) * 1.6;
      }
      const v = (speed * (0.4 + Math.random() * 0.9)) / z;
      const g = glitter++;
      gx[g] = x;
      gy[g] = y;
      gvx[g] = Math.cos(a) * v;
      gvy[g] = Math.sin(a) * v;
      gAge[g] = 0;
      gLife[g] = life > 0 ? life * (0.5 + Math.random()) : 0.3 + linger + Math.random() * 0.45;
      gCol[g] = cols[Math.floor(Math.random() * cols.length)] ?? WHITE;
      gSize[g] = 0.6 + Math.random() * 0.8;
    }
  };

  const pop = (x: number, y: number, col: number): void => {
    if (pops >= POP_MAX) return;
    const k = pops++;
    px[k] = x;
    py[k] = y;
    pAge[k] = 0;
    pCol[k] = col;
    pSeed[k] = popSeed++;
    if (!reducedNow) sprinkle(x, y, POP_GLITTER, GLITTER_SPEED, [WHITE, col, col], 0, 0, 0, 0.5);
  };

  /** Whether spark `spark` is in one of this step's duels. */
  const dueling = (spark: number): boolean => {
    const duels = queries.getDuels();
    for (let k = 0; k < duels.count; k++) if (duels.spark[k] === spark) return true;
    return false;
  };

  return {
    under,
    over,
    capture() {
      const sh = queries.getShades();
      prevX.set(sh.x);
      prevY.set(sh.y);
      for (let i = 0; i < SHADE_ROOM; i++) prevOut[i] = (sh.swarm[i] ?? -1) >= 0 ? 1 : 0;
    },
    shadeOut(slot) {
      const sh = queries.getShades();
      if (slot < 0 || slot >= SHADE_ROOM) return;
      pop(sh.x[slot] ?? 0, sh.y[slot] ?? 0, SHADE_POP);
    },
    sparkOut(spark, x, y, colour) {
      if (!dueling(spark)) return false;
      pop(x, y, groupColour(colour));
      return true;
    },
    draw(f) {
      const { sx, sy, zoom, w, h, alpha, seconds, reduced } = f;
      zoomNow = zoom;
      reducedNow = reduced;
      clock += reduced ? 0 : seconds;
      const t = clock;
      for (const pool of pools.values()) pool.used = 0;
      beams.clear();
      const sh = queries.getShades();
      const sparks = queries.getSparkArrays();
      const limit = lightLimit(queries.getTuning());
      const ease = Math.min(1, seconds * SHOW_EASE);
      const fly = f.half * FLY_SCALE;
      const gs = fly * 1.8;
      const core = Math.max(0.9, fly * 0.3) * 2 * SHADE_CORE * (1 + (SHADE_SOFT - 0.6) * 0.8);

      // Shades in flight (UI-023 rev 2), between the last two steps.
      const at = (i: number, out: { x: number; y: number }): void => {
        const nx = sh.x[i] ?? 0;
        const ny = sh.y[i] ?? 0;
        const was = prevOut[i] === 1;
        out.x = was ? (prevX[i] ?? nx) + (nx - (prevX[i] ?? nx)) * alpha : nx;
        out.y = was ? (prevY[i] ?? ny) + (ny - (prevY[i] ?? ny)) * alpha : ny;
      };
      const p = { x: 0, y: 0 };
      for (let i = 0; i < SHADE_ROOM; i++) {
        if ((sh.swarm[i] ?? -1) < 0) {
          shown[i] = 1;
          continue;
        }
        const lit = clamp((sh.light[i] ?? 0) / Math.max(1e-3, sh.full[i] ?? 1), 0, 1);
        shown[i] = (shown[i] ?? 1) + (lit - (shown[i] ?? 1)) * ease;
        at(i, p);
        const X = sx(p.x);
        const Y = sy(p.y);
        const reach = gs * SHADE_DARK;
        if (X < -reach || Y < -reach || X > w + reach || Y > h + reach) continue;
        const sizeBy = lightSize(shown[i] ?? 1, SHRINK_TO);
        const dimBy = lightDim(shown[i] ?? 1, DIM_TO);
        const breathe = reduced ? 1 : 1 + 0.06 * Math.sin(t * 1.3 + i * 2.1);
        const halo = sprite(halos, glow);
        halo.position.set(X, Y);
        halo.width = halo.height = gs * SHADE_DARK * breathe * sizeBy;
        halo.tint = 0x000000;
        halo.alpha = 1;
        const g = sprite(glows, glow);
        g.position.set(X, Y);
        g.width = g.height = gs * 0.7 * sizeBy;
        g.tint = SHADE_COL;
        g.alpha = 0.35 * SHADE_BRIGHT * dimBy;
        const c = sprite(cores, softDot);
        c.position.set(X, Y);
        c.width = c.height = core * sizeBy;
        c.tint = SHADE_COL;
        c.alpha = (0.5 + 0.5 * SHADE_BRIGHT) * dimBy;
      }

      // The duels (UI-024 rev 4): ribbon beams meeting in a knot, glitter thrown off it.
      const duels = queries.getDuels();
      const bw = clamp(zoom, 0.55, 1.6) * BEAM;
      let drawn = 0;
      for (let k = 0; k < duels.count && drawn < MAX_BEAMS; k++) {
        const a = duels.spark[k] ?? 0;
        const b = duels.shade[k] ?? 0;
        if ((sh.swarm[b] ?? -1) < 0) continue;
        const awx = f.sparkX(a, alpha);
        const awy = f.sparkY(a, alpha);
        at(b, p);
        const ax = sx(awx);
        const ay = sy(awy);
        const bx = sx(p.x);
        const by = sy(p.y);
        if (
          (ax < -VIEW_PAD && bx < -VIEW_PAD) ||
          (ay < -VIEW_PAD && by < -VIEW_PAD) ||
          (ax > w + VIEW_PAD && bx > w + VIEW_PAD) ||
          (ay > h + VIEW_PAD && by > h + VIEW_PAD)
        ) {
          continue;
        }
        drawn++;
        const dx = bx - ax;
        const dy = by - ay;
        const len = Math.hypot(dx, dy);
        if (len < 1) continue;
        const ux = dx / len;
        const uy = dy / len;
        const nx = -uy;
        const ny = ux;
        const seed = a * 31 + b;
        const bucket = reduced ? 0 : Math.floor(t * 20);
        const flick = reduced ? 1 : 0.85 + 0.15 * hash(seed, bucket, 99);
        const warm = beamColour(f.colourOf(a));
        const cold = VIOLET;
        const la = clamp((sparks.light[a] ?? 0) / limit, 0, 1);
        const lb = clamp((sh.light[b] ?? 0) / Math.max(1e-3, sh.full[b] ?? 1), 0, 1);
        // Tug (DEC-0140): the knot sits where their light puts it, nearer the one losing.
        const split = clamp(la / Math.max(0.01, la + lb), 0.1, 0.9);
        const knot = clamp(split + (reduced ? 0 : 0.025 * Math.sin(t * 9 + seed)), 0.06, 0.94);
        const kx = ax + dx * knot;
        const ky = ay + dy * knot;
        // Ribbons: each duel its own twist, width and speed, breathing as it goes.
        const ribbon = (sd: number) => {
          const hh = (n: number): number => hash(seed + sd * 13, 7 + n);
          const breathe = 0.7 + 0.4 * Math.sin(t * (0.5 + hh(3)) + seed);
          return {
            lam: (5 + 6 * hh(1)) * bw,
            amp: (1.5 + 2 * hh(2)) * bw * breathe,
            speed: (8 + 11 * hh(4)) * (sd ? -1 : 1),
            phase: hh(6) * TAU,
          };
        };
        const ribs = [ribbon(0), ribbon(1)] as const;
        const point = (sd: number, k2: number, strand: number): [number, number] => {
          const from = sd === 0 ? k2 * knot : 1 - k2 * (1 - knot);
          let off = 0;
          if (strand >= 0) {
            const q = ribs[sd === 0 ? 0 : 1];
            const along = k2 * (sd === 0 ? knot : 1 - knot) * len;
            const ph = q.phase + (strand * TAU) / STRANDS;
            off =
              Math.sin(along / q.lam - t * q.speed + ph) * q.amp * Math.sin(k2 * Math.PI) ** 0.8;
          }
          return [ax + dx * from + nx * off, ay + dy * from + ny * off];
        };
        const side = (sd: number, col: number): void => {
          const stroke = (
            from: number,
            to: number,
            width: number,
            color: number,
            a2: number,
            strand: number,
          ): void => {
            const [x0, y0] = point(sd, from, strand);
            beams.moveTo(x0, y0);
            for (let s2 = 1; s2 <= STROKE_STEPS; s2++) {
              const [x, y] = point(sd, from + ((to - from) * s2) / STROKE_STEPS, strand);
              beams.lineTo(x, y);
            }
            beams.stroke({ width, color, alpha: a2, cap: 'round', join: 'round' });
          };
          // A soft glow along the middle, the strands twisting through it.
          stroke(0, 1, 6 * bw * flick, col, 0.12, -1);
          stroke(0, 1, 2.4 * bw * flick, col, 0.28, -1);
          for (let j = 0; j < STRANDS; j++) {
            stroke(
              0,
              1,
              (j === 0 ? 1.1 : 0.8) * bw,
              mix(col, WHITE, j === 0 ? 0.2 : 0.35),
              j === 0 ? 0.95 : 0.75,
              j,
            );
          }
          // White-hot only just before the knot.
          stroke(0.8, 1, 1.3 * bw, mix(col, WHITE, 0.75), 0.9, -1);
        };
        side(0, warm);
        side(1, cold);
        // The knot: white heat, the two colours round it.
        const pulse = reduced ? 1 : 1 + 0.25 * Math.sin(t * 23 + seed) * hash(seed, bucket, 5);
        const k1 = sprite(knots, glow);
        k1.position.set(kx, ky);
        k1.width = k1.height = 11 * bw * pulse;
        k1.tint = WHITE;
        k1.alpha = 0.9;
        const k2s = sprite(knots, glow);
        k2s.position.set(kx - ux * 3 * bw, ky - uy * 3 * bw);
        k2s.width = k2s.height = 20 * bw * pulse;
        k2s.tint = warm;
        k2s.alpha = 0.35;
        const k3 = sprite(knots, glow);
        k3.position.set(kx + ux * 3 * bw, ky + uy * 3 * bw);
        k3.width = k3.height = 20 * bw * pulse;
        k3.tint = cold;
        k3.alpha = 0.35;
        // Where each beam leaves its caster: a small glow.
        const s0 = sprite(knots, glow);
        s0.position.set(ax, ay);
        s0.width = s0.height = 9 * bw;
        s0.tint = warm;
        s0.alpha = 0.5;
        const s1 = sprite(knots, glow);
        s1.position.set(bx, by);
        s1.width = s1.height = 9 * bw;
        s1.tint = cold;
        s1.alpha = 0.45;
        if (!reduced) {
          const n = Math.floor(GLITTER_RATE * seconds + Math.random());
          if (n > 0) {
            const wx = awx + (p.x - awx) * knot;
            const wy = awy + (p.y - awy) * knot;
            sprinkle(
              wx,
              wy,
              n,
              GLITTER_SPEED * clamp(zoom, 0.55, 1.6),
              [WHITE, WHITE, warm, cold],
              ux,
              uy,
              GLITTER_LIFE,
              0,
            );
          }
        }
      }

      // Pops (the burst, DEC-0141): a flash, then a little cloud bursting out and fading.
      const pw = clamp(zoom, 0.55, 1.6);
      let keep = 0;
      for (let k = 0; k < pops; k++) {
        const age = (pAge[k] ?? 0) + seconds;
        if (age >= POP_LIFE) continue;
        const x = px[k] ?? 0;
        const y = py[k] ?? 0;
        const col = pCol[k] ?? WHITE;
        const seed = pSeed[k] ?? 0;
        px[keep] = x;
        py[keep] = y;
        pAge[keep] = age;
        pCol[keep] = col;
        pSeed[keep] = seed;
        keep++;
        const X = sx(x);
        const Y = sy(y);
        if (age < POP_FLASH) {
          const q = age / POP_FLASH;
          const fl = sprite(knots, glow);
          fl.position.set(X, Y);
          fl.width = fl.height = 13 * pw * (0.7 + q * 0.7);
          fl.tint = WHITE;
          fl.alpha = 1 - q;
          const br = sprite(knots, glow);
          br.position.set(X, Y);
          br.width = br.height = 24 * pw * (0.6 + q * 0.6);
          br.tint = col;
          br.alpha = 0.5 * (1 - q);
        }
        const q = age / POP_LIFE;
        const out = 1 - (1 - clamp(q, 0, 1)) ** 4;
        for (let i = 0; i < POP_PUFFS; i++) {
          const a = (i / POP_PUFFS) * TAU + hash(seed, i) * 0.8;
          const d = (5 + 6 * hash(seed, i, 3)) * out * pw;
          const b = sprite(knots, glow);
          b.position.set(X + Math.cos(a) * d, Y + Math.sin(a) * d);
          b.width = b.height = (9 + 6 * hash(seed, i, 4)) * pw * (0.6 + 0.8 * out);
          b.tint = mix(col, WHITE, 0.15);
          b.alpha = 0.85 * (1 - q) ** 1.3;
        }
      }
      pops = keep;

      // Glitter: flies out, slowing, and fades.
      keep = 0;
      const drag = Math.max(0, 1 - 2.5 * seconds);
      for (let g = 0; g < glitter; g++) {
        const age = (gAge[g] ?? 0) + seconds;
        const life = gLife[g] ?? 0;
        if (age >= life) continue;
        const vx = (gvx[g] ?? 0) * drag;
        const vy = (gvy[g] ?? 0) * drag;
        const x = (gx[g] ?? 0) + vx * seconds;
        const y = (gy[g] ?? 0) + vy * seconds;
        gx[keep] = x;
        gy[keep] = y;
        gvx[keep] = vx;
        gvy[keep] = vy;
        gAge[keep] = age;
        gLife[keep] = life;
        gCol[keep] = gCol[g] ?? WHITE;
        gSize[keep] = gSize[g] ?? 1;
        const q = age / life;
        const s = sprite(sparkles, dot);
        s.position.set(sx(x), sy(y));
        s.width = s.height = 2 * (gSize[keep] ?? 1) * pw * (1 - q * 0.5);
        s.tint = gCol[keep] ?? WHITE;
        s.alpha = (1 - q) * 0.95;
        keep++;
      }
      glitter = keep;

      for (const pool of pools.values()) {
        for (let k = pool.used; k < pool.list.length; k++) {
          const s = pool.list[k];
          if (s) s.visible = false;
        }
      }
    },
    destroy() {
      under.destroy({ children: true });
      over.destroy({ children: true });
    },
  };
}
