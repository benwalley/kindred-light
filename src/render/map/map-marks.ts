import { Graphics } from 'pixi.js';
import type { Tuning } from '../../config/tuning';
import {
  createBeaconList,
  createGroupList,
  createLeaderSummary,
  createRockList,
  EXPLORED_EDGE,
  HomePhase,
  LONE,
  type SimQueries,
} from '../../sim';
import { worldToScreenX, worldToScreenY, type Camera } from '../camera';
import { groupColour, groupCss } from '../group-colours';
import { createLonerMarks, gatherLoners } from './map-view';

/**
 * The map's marks (PH4.6, INF-07, mockup UI-020 rev 2, DEC-0125): drawn over everything as the
 * map takes over, each with a short word under it (DOM, so it stays crisp). Home; each group as a
 * dot in its colour, sized by its sparks, the one you fly or flew last with a light in it
 * (DEC-0131; was yours, "You"); lit beacons; the
 * things still to do: a beacon with light poured in but not lit ("Half full"), sparks waiting on
 * their own ("Waiting"). A tap finds the mark under it (`at`), and planets you have seen too.
 *
 * How it scales (DEC-0079): the beacons in view (bounded by the farthest zoom), your groups and a
 * pass over the sparks to gather the waiting ones; nothing grows with the area explored.
 */
export type MapMarkKind = 'home' | 'planet' | 'group' | 'lit' | 'started' | 'waiting';

export interface MapMark {
  kind: MapMarkKind;
  /** Where it is, world px. */
  x: number;
  y: number;
  /** The group, beacon or planet id; -1 for home and waiting sparks. */
  id: number;
  /** How many sparks (a group, sparks waiting), how full (a beacon, 0 to 1), its ring (a planet). */
  n: number;
}

export interface MapMarks {
  readonly layer: Graphics;
  /** Draws the marks at mapness `m` (0 hides them) for this camera and screen (CSS px). */
  draw(m: number, camera: Readonly<Camera>, w: number, h: number, clock: number): void;
  /** The mark under screen point `x`, `y`, if the map shows marks; planets you have seen too. */
  at(x: number, y: number, camera: Readonly<Camera>, w: number, h: number): MapMark | undefined;
  destroy(): void;
}

/** Marks and words are hidden below this mapness. */
const SHOWN_FROM = 0.02;
/** A tap finds a mark this close, px; a planet, this much closer. */
const HIT = 26;
const PLANET_HIT = 14;
/** Most marks with a word: the rest are glyphs only. */
const MAX_LABELS = 40;
const GOLD = 0xffd89a;
const WHITE = 0xfff7e6;

const LABEL_CSS = `
.kl-map-labels { position: fixed; inset: 0; pointer-events: none; z-index: 4; font: 600 12px/1 Figtree, system-ui, sans-serif; }
.kl-map-labels span { position: absolute; left: 0; top: 0; padding: 3px 6px 4px; border-radius: 8px; background: rgba(5, 6, 15, 0.6); color: #e9e6f5; white-space: nowrap; will-change: transform; }
.kl-map-labels span[hidden] { display: none; }
`;

export function createMapMarks(options: {
  readonly queries: SimQueries;
  readonly tuning: Tuning;
  readonly host: HTMLElement;
}): MapMarks {
  const { queries, tuning, host } = options;
  const layer = new Graphics({ label: 'map marks' });
  const style = document.createElement('style');
  style.textContent = LABEL_CSS;
  document.head.append(style);
  const box = document.createElement('div');
  box.className = 'kl-map-labels';
  box.setAttribute('aria-hidden', 'true');
  host.append(box);
  const labels: HTMLSpanElement[] = [];
  let labelsUsed = 0;
  let labelsShown = 0;

  const beacons = createBeaconList();
  const groups = createGroupList();
  const leader = createLeaderSummary();
  const loners = createLonerMarks();
  const rocks = createRockList();
  const cell = new Uint8Array(1);
  const hits: MapMark[] = [];
  let hitCount = 0;
  let shown = false;

  const hit = (kind: MapMarkKind, x: number, y: number, id: number, n: number): void => {
    const h = hits[hitCount] ?? { kind, x, y, id, n };
    h.kind = kind;
    h.x = x;
    h.y = y;
    h.id = id;
    h.n = n;
    hits[hitCount++] = h;
  };

  /** Where this frame's words are, screen px (left, top, right, bottom), so they don't overlap. */
  const placed = new Float64Array(MAX_LABELS * 4);
  const label = (x: number, y0: number, text: string, colour: string, alpha: number): void => {
    if (labelsUsed >= MAX_LABELS) return;
    // About how big the word is; one that would cover another moves down below it.
    const S = tuning.map.marks;
    const half = (text.length * 3.4 + 7) * S;
    const tall = 19 * S;
    let y = y0;
    for (let tries = 0; tries < 4; tries++) {
      let hit = -1;
      for (let k = 0; k < labelsUsed; k++) {
        const o = k * 4;
        if (
          x + half > (placed[o] ?? 0) &&
          x - half < (placed[o + 2] ?? 0) &&
          y + tall > (placed[o + 1] ?? 0) &&
          y < (placed[o + 3] ?? 0)
        ) {
          hit = k;
          break;
        }
      }
      if (hit < 0) break;
      y = (placed[hit * 4 + 3] ?? y) + 2;
    }
    const o = labelsUsed * 4;
    placed[o] = x - half;
    placed[o + 1] = y;
    placed[o + 2] = x + half;
    placed[o + 3] = y + tall;
    let el = labels[labelsUsed];
    if (!el) {
      el = document.createElement('span');
      box.append(el);
      labels.push(el);
    }
    labelsUsed++;
    el.hidden = false;
    if (el.textContent !== text) el.textContent = text;
    el.style.color = colour;
    el.style.opacity = alpha.toFixed(3);
    el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, 0) scale(${tuning.map.marks.toFixed(2)})`;
  };

  const ring = (x: number, y: number, r: number, colour: number, width: number, alpha: number) =>
    layer.circle(x, y, r).stroke({ color: colour, width, alpha });

  const halo = (x: number, y: number, r: number, colour: number, alpha: number): void => {
    // Three soft rings: a glow without a texture, crisp at any size.
    for (let k = 3; k >= 1; k--)
      layer.circle(x, y, (r * k) / 3).fill({ color: colour, alpha: alpha * 0.18 });
  };

  /** The word for a beacon `fill` full (no numbers in play, INF-02). */
  const fullness = (fill: number): string =>
    fill < 0.34 ? 'A little light' : fill < 0.67 ? 'Half full' : 'Nearly full';

  return {
    layer,
    draw(m, camera, w, h, clock) {
      layer.clear();
      labelsUsed = 0;
      hitCount = 0;
      shown = m > SHOWN_FROM;
      if (shown) {
        const S = Math.max(0.3, tuning.map.marks);
        const a = m * Math.max(0, Math.min(1, tuning.map.markLight));
        const sx = (x: number): number => worldToScreenX(camera, x, w);
        const sy = (y: number): number => worldToScreenY(camera, y, h);
        const halfW = w / 2 / camera.zoom;
        const halfH = h / 2 / camera.zoom;

        // Lit beacons, then those started: unfinished business (INF-07).
        queries.getBeacons(
          camera.x - halfW,
          camera.y - halfH,
          camera.x + halfW,
          camera.y + halfH,
          beacons,
        );
        for (let k = 0; k < beacons.count; k++) {
          const fill = beacons.fill[k] ?? 0;
          const lit = beacons.lit[k] === 1;
          if (!lit && !(fill > 0)) continue;
          const wx = beacons.x[k] ?? 0;
          const wy = beacons.y[k] ?? 0;
          const x = sx(wx);
          const y = sy(wy);
          const id = beacons.id[k] ?? 0;
          if (lit) {
            halo(x, y, 9 * S, GOLD, a);
            ring(x, y, 4.5 * S, GOLD, 1.6 * S, a);
            layer.circle(x, y, 1.8 * S).fill({ color: WHITE, alpha: a });
            hit('lit', wx, wy, id, 1);
          } else {
            ring(x, y, 6 * S, 0xffffff, 2 * S, a * 0.28);
            layer
              .moveTo(x, y - 6 * S)
              .arc(x, y, 6 * S, -Math.PI / 2, -Math.PI / 2 + fill * Math.PI * 2)
              .stroke({ color: GOLD, width: 2 * S, alpha: a });
            layer.circle(x, y, 2 * S).fill({ color: GOLD, alpha: a * 0.7 });
            label(x, y + 8 * S, fullness(fill), '#e9e6f5', a);
            hit('started', wx, wy, id, fill);
          }
        }

        // Home, or the planet that will be (PH4.4).
        const { field } = tuning;
        const settled = queries.getHome().phase === HomePhase.home;
        {
          const x = sx(field.startPlanetX);
          const y = sy(field.startPlanetY);
          ring(x, y, 7.5 * S, GOLD, 1.4 * S, settled ? a : a * 0.5);
          label(x, y + 9 * S, settled ? 'Home' : 'Your first planet', '#ffd89a', a);
          hit('home', field.startPlanetX, field.startPlanetY, -1, 0);
        }

        // Sparks waiting on their own, gathered when close on screen.
        const sparks = queries.getSparkArrays();
        gatherLoners(
          queries.getSparkCount(),
          sparks.group,
          LONE,
          sparks.posX,
          sparks.posY,
          Math.max(1, tuning.map.together) / camera.zoom,
          loners,
        );
        for (let k = 0; k < loners.count; k++) {
          const wx = loners.x[k] ?? 0;
          const wy = loners.y[k] ?? 0;
          const x = sx(wx);
          const y = sy(wy);
          ring(x, y, 7 * S, GOLD, 1.2, a * 0.75);
          const n = Math.min(3, loners.n[k] ?? 1);
          for (let i = 0; i < n; i++) {
            const an = (i / n) * Math.PI * 2 + clock * 0.4;
            layer
              .circle(x + Math.cos(an) * 3 * S, y + Math.sin(an) * 3 * S, 1.4 * S)
              .fill({ color: GOLD, alpha: a });
          }
          label(x, y + 8 * S, 'Waiting', '#e9e6f5', a);
          hit('waiting', wx, wy, -1, loners.n[k] ?? 1);
        }

        // Groups, the one you fly or flew last on top (DEC-0131): a dot in its colour, bigger with
        // more sparks.
        queries.getGroups(groups);
        const led = queries.getLeader(leader).group;
        for (let pass = 0; pass < 2; pass++) {
          for (let k = 0; k < groups.count; k++) {
            const id = groups.id[k] ?? 0;
            if ((id === led) !== (pass === 1)) continue;
            const size = groups.size[k] ?? 1;
            const wx = groups.cx[k] ?? 0;
            const wy = groups.cy[k] ?? 0;
            const x = sx(wx);
            const y = sy(wy);
            const r = (3 + Math.sqrt(size) * 0.8) * S;
            const colour = groupColour(groups.colour[k] ?? 0);
            halo(x, y, r * 2.4, colour, a);
            layer.circle(x, y, r).fill({ color: colour, alpha: a });
            if (id === led) layer.circle(x, y, r * 0.42).fill({ color: 0xfffaf0, alpha: a });
            label(x, y + r + 2, queries.getGroupName(id), groupCss(groups.colour[k] ?? 0), a);
            hit('group', wx, wy, id, size);
          }
        }
      }
      for (let k = labelsUsed; k < labelsShown; k++) {
        const el = labels[k];
        if (el) el.hidden = true;
      }
      labelsShown = labelsUsed;
    },
    at(x, y, camera, w, h) {
      if (!shown) return undefined;
      let best: MapMark | undefined;
      let bestD = HIT;
      for (let k = 0; k < hitCount; k++) {
        const m = hits[k];
        if (!m) continue;
        const d = Math.hypot(
          worldToScreenX(camera, m.x, w) - x,
          worldToScreenY(camera, m.y, h) - y,
        );
        if (d < bestD) {
          bestD = d;
          best = m;
        }
      }
      if (best) return { ...best };
      // Planets you have seen (only where you have been shows, WLD-14).
      const reach = PLANET_HIT / camera.zoom;
      const wx = camera.x + (x - w / 2) / camera.zoom;
      const wy = camera.y + (y - h / 2) / camera.zoom;
      queries.getRocks(wx - reach, wy - reach, wx + reach, wy + reach, 1, rocks);
      const size = queries.getExploredCell();
      let found: MapMark | undefined;
      let foundD = Infinity;
      for (let k = 0; k < rocks.count; k++) {
        const px = rocks.x[k] ?? 0;
        const py = rocks.y[k] ?? 0;
        const d = Math.hypot(px - wx, py - wy);
        if (d > reach + (rocks.r[k] ?? 0) || d >= foundD) continue;
        queries.readExplored(Math.floor(px / size), Math.floor(py / size), 1, 1, cell, 1);
        if ((cell[0] ?? 0) < EXPLORED_EDGE) continue;
        foundD = d;
        found = { kind: 'planet', x: px, y: py, id: rocks.id[k] ?? 0, n: rocks.look[k] ?? 0 };
      }
      return found;
    },
    destroy() {
      layer.destroy();
      box.remove();
      style.remove();
    },
  };
}
