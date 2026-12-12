/**
 * Every gameplay number lives here (STD-02). The debug tuning panel is generated from this
 * file, so a number added here is automatically tunable on the phone.
 *
 * Each value is declared with its range, step, unit and the rule or decision it implements.
 * Namespaces follow the systems that read them (MOD-11). Starting values come from
 * docs/design/tuning-reference.md; once a value is here, this file is the source of truth.
 *
 * Keys arrive with the step that first uses them, so nothing here is unused.
 *
 * This module is pure (no DOM), because the simulation reads it (TEC-03).
 */

export interface NumberSpec {
  readonly kind: 'number';
  /** Starting value. */
  readonly value: number;
  readonly min: number;
  readonly max: number;
  /** Slider step on the tuning panel. Values are not snapped to it. */
  readonly step: number;
  readonly unit: string;
  /** Rule, decision or phase step IDs this value implements. */
  readonly ref: string;
  /** What the value does, in a few words. */
  readonly note: string;
  /**
   * False for values that can't change while the game runs. They are shown on the panel but
   * not editable (for example the fixed sim rate, SIM-04).
   */
  readonly live: boolean;
}

export interface TuningSpecTree {
  readonly [key: string]: NumberSpec | TuningSpecTree;
}

type NumberOptions = Omit<NumberSpec, 'kind' | 'value' | 'live'> & { readonly live?: boolean };

function num(value: number, options: NumberOptions): NumberSpec {
  return { kind: 'number', value, live: true, ...options };
}

export const tuningSpec = {
  sim: {
    hz: num(120, {
      min: 120,
      max: 120,
      step: 1,
      unit: 'Hz',
      ref: 'SIM-04',
      note: 'Fixed simulation rate; every step is 1/hz seconds',
      live: false,
    }),
    maxStepsPerFrame: num(6, {
      min: 1,
      max: 16,
      step: 1,
      unit: 'steps',
      ref: 'TEC-11, DEC-0025',
      note: 'Catch-up steps per frame; sim time beyond this is dropped, not queued',
    }),
  },
  time: {
    slowFactor: num(1, {
      min: 0.05,
      max: 1,
      step: 0.01,
      unit: '×',
      ref: 'CTL-19, DEC-0046',
      note: 'Time scale while a finger is down in Lead: 1, time never slows (was 0.3, DEC-0038)',
    }),
    slowEase: num(14, {
      min: 1,
      max: 60,
      step: 1,
      unit: 'per s',
      ref: 'CTL-19, DEC-0033',
      note: 'How fast time eases into and out of slow motion (reduced motion snaps)',
    }),
  },
  lead: {
    thrust: num(140, {
      min: 20,
      max: 400,
      step: 5,
      unit: 'px/s',
      ref: 'CTL-14, DEC-0038',
      note: 'Push from a full-length swipe',
    }),
    acceleration: num(60, {
      min: 10,
      max: 1000,
      step: 5,
      unit: 'px/s²',
      ref: 'CTL-14, DEC-0046',
      note: "The leader's engine: how fast a push's speed is added, a heavy rocket (upgradable later)",
    }),
    topSpeed: num(420, {
      min: 75,
      max: 1000,
      step: 5,
      unit: 'px/s',
      ref: 'CTL-14, DEC-0038',
      note: "The leader's top speed in Lead",
    }),
    drag: num(0, {
      min: 0,
      max: 0.6,
      step: 0.02,
      unit: 'per s',
      ref: 'CTL-14, DEC-0040',
      note: 'Friction while coasting; 0, as there is no friction in space (UI-003 had 0.12)',
    }),
    headingHorizon: num(1.6, {
      min: 0.4,
      max: 4,
      step: 0.1,
      unit: 's',
      ref: 'DEC-0038, UI-003',
      note: 'How far ahead the heading line looks, in sim seconds',
    }),
  },
  send: {
    safeSpeed: num(75, {
      min: 20,
      max: 300,
      step: 5,
      unit: 'px/s',
      ref: 'FLK-83, CTL-15',
      note: 'Speed of a sent group; the speed ring marks it in Lead',
    }),
    response: num(4, {
      min: 0.5,
      max: 20,
      step: 0.5,
      unit: 'per s',
      ref: 'FLK-81, CTL-15, UI-003',
      note: "How fast the leader's velocity turns to where it is sent, no harder than its agility",
    }),
    arriveGain: num(1.4, {
      min: 0.2,
      max: 10,
      step: 0.1,
      unit: 'per s',
      ref: 'FLK-81, UI-003',
      note: 'Slowing on arrival: wanted speed is this per px still to go, up to the safe speed',
    }),
    arriveRadius: num(6, {
      min: 1,
      max: 60,
      step: 1,
      unit: 'px',
      ref: 'FLK-81, UI-003',
      note: 'The leader has arrived this close to where it was sent: the marker goes',
    }),
    leaderMargin: num(1.08, {
      min: 1,
      max: 2,
      step: 0.01,
      unit: '×',
      ref: 'CTL-15, UI-003',
      note: "In Send the leader's speed is held under the safe speed × this; above it, lead.acceleration slows it",
    }),
    followMargin: num(1.05, {
      min: 1,
      max: 2,
      step: 0.01,
      unit: '×',
      ref: 'CTL-15, FLK-81, UI-003',
      note: "In Send a follower's wanted speed is held under the safe speed × this",
    }),
    passMargin: num(24, {
      min: 0,
      max: 200,
      step: 2,
      unit: 'px',
      ref: 'CTL-15, FLK-83, DEC-0044',
      note: 'A sent leader aims to pass a planet in its way this far from the surface',
    }),
    planetClearance: num(80, {
      min: 0,
      max: 300,
      step: 5,
      unit: 'px',
      ref: 'FLK-81, CTL-15, DEC-0044',
      note: 'A tap on or near a planet sends the group this far clear of its surface instead',
    }),
  },
  follow: {
    behind: num(0.18, {
      min: 0,
      max: 1,
      step: 0.01,
      unit: 's',
      ref: 'FLK-80, UI-003',
      note: "The swarm's centre sits this far behind the leader, as seconds of its velocity",
    }),
    radius: num(16, {
      min: 0,
      max: 80,
      step: 1,
      unit: 'px',
      ref: 'FLK-80, UI-003',
      note: 'Swarm radius: this plus radiusPerSpark × √(followers + 1)',
    }),
    radiusPerSpark: num(5.2, {
      min: 0,
      max: 20,
      step: 0.1,
      unit: 'px',
      ref: 'FLK-80, UI-003',
      note: 'How the swarm widens with more sparks',
    }),
    spin: num(0.25, {
      min: 0,
      max: 3,
      step: 0.05,
      unit: 'rad/s',
      ref: 'FLK-80, UI-003',
      note: "How fast the sparks' places turn round the swarm's centre",
    }),
    gain: num(2.2, {
      min: 0.2,
      max: 10,
      step: 0.1,
      unit: 'per s',
      ref: 'FLK-80, UI-003',
      note: 'Wanted speed per px a spark is from its place',
    }),
    matchLeader: num(0.9, {
      min: 0,
      max: 1.2,
      step: 0.05,
      unit: '×',
      ref: 'FLK-80, UI-003',
      note: "Share of the leader's velocity added to the wanted velocity",
    }),
    response: num(5, {
      min: 0.5,
      max: 20,
      step: 0.5,
      unit: 'per s',
      ref: 'FLK-80, UI-003',
      note: 'How fast velocity turns to the wanted velocity',
    }),
    speedOverTop: num(1.15, {
      min: 1,
      max: 2,
      step: 0.05,
      unit: '×',
      ref: 'FLK-80, UI-003',
      note: "Wanted speed limit, as a multiple of the leader's top speed",
    }),
    speedExtra: num(20, {
      min: 0,
      max: 200,
      step: 5,
      unit: 'px/s',
      ref: 'FLK-80, UI-003',
      note: 'Added to the wanted speed limit, so followers can catch up',
    }),
    planetGap: num(24, {
      min: 0,
      max: 120,
      step: 2,
      unit: 'px',
      ref: 'FLK-82, FLK-83, DEC-0044',
      note: "A spark's place on or near a planet moves this far clear of its surface",
    }),
  },
  avoid: {
    agility: num(240, {
      min: 40,
      max: 1000,
      step: 10,
      unit: 'px/s²',
      ref: 'FLK-80, FLK-82, UI-003',
      note: "A spark's steering limit: how fast it can turn or change speed",
    }),
    lookAhead: num(110, {
      min: 20,
      max: 400,
      step: 5,
      unit: 'px',
      ref: 'FLK-82, UI-003',
      note: 'The farthest ahead a spark looks for planets',
    }),
    lookTime: num(1.1, {
      min: 0.1,
      max: 4,
      step: 0.05,
      unit: 's',
      ref: 'FLK-82, UI-003',
      note: 'It looks this many seconds of its speed ahead, plus lookMin, up to lookAhead',
    }),
    lookMin: num(18, {
      min: 0,
      max: 100,
      step: 1,
      unit: 'px',
      ref: 'FLK-82, UI-003',
      note: 'Added to how far it looks, so even a slow spark sees what is just ahead',
    }),
    clearance: num(9, {
      min: 0,
      max: 60,
      step: 1,
      unit: 'px',
      ref: 'FLK-82, UI-003',
      note: 'It steers to pass at least this far clear of a planet',
    }),
    brake: num(0.35, {
      min: 0,
      max: 2,
      step: 0.05,
      unit: '×',
      ref: 'FLK-82, UI-003',
      note: 'How much of the turn away is braking, against the sideways part',
    }),
    urgency: num(1.6, {
      min: 0.2,
      max: 5,
      step: 0.1,
      unit: '×',
      ref: 'FLK-82, UI-003',
      note: 'How fast the turn away grows to full agility as the planet gets close',
    }),
    minSpeed: num(6, {
      min: 0,
      max: 40,
      step: 1,
      unit: 'px/s',
      ref: 'FLK-82, UI-003',
      note: 'Slower than this a spark does not look ahead (it is milling, not travelling)',
    }),
  },
  rock: {
    pull: num(0.45, {
      min: 0,
      max: 2,
      step: 0.05,
      unit: '×',
      ref: 'WLD-40, WLD-41, UI-003',
      note: 'Planet pull, as a share of pullScale at the surface of a pullRadius planet',
    }),
    pullScale: num(180, {
      min: 0,
      max: 1000,
      step: 10,
      unit: 'px/s²',
      ref: 'WLD-40, DEC-0017, UI-003',
      note: 'Surface pull of a pullRadius planet at pull 1 (the old gravity.full)',
    }),
    pullRadius: num(60, {
      min: 10,
      max: 200,
      step: 5,
      unit: 'px',
      ref: 'WLD-40, UI-003',
      note: 'The planet size pull is measured against',
    }),
    pullSizeExponent: num(1, {
      min: 0,
      max: 2,
      step: 0.1,
      unit: 'power',
      ref: 'WLD-40, UI-003',
      note: 'Surface pull grows as (radius / pullRadius) to this power (UI-001 rev 4 had 0.5)',
    }),
    pullRange: num(4, {
      min: 1.5,
      max: 8,
      step: 0.25,
      unit: 'radii',
      ref: 'WLD-40, UI-003',
      note: 'Pull fades from the surface to nothing at this many radii from the centre',
    }),
    contactMargin: num(2, {
      min: 0,
      max: 10,
      step: 0.5,
      unit: 'px',
      ref: 'DEC-0044, UI-003',
      note: "A spark touches a planet this far outside its surface (the spark's own size)",
    }),
    bounce: num(0.35, {
      min: 0,
      max: 1,
      step: 0.05,
      unit: '×',
      ref: 'DEC-0044, UI-003',
      note: 'Share of the speed into the surface a spark bounces back with',
    }),
    contactKeep: num(0.7, {
      min: 0,
      max: 1,
      step: 0.05,
      unit: '×',
      ref: 'DEC-0044, UI-003',
      note: 'Share of its whole velocity a spark keeps after touching a planet',
    }),
  },
  field: {
    tileSize: num(520, {
      min: 200,
      max: 2000,
      step: 10,
      unit: 'px',
      ref: 'PH1.10, UI-003',
      note: 'The PH1 test field is made tile by tile, from the world seed, until PH4.2',
    }),
    firstChance: num(0.75, {
      min: 0,
      max: 1,
      step: 0.05,
      unit: '×',
      ref: 'PH1.10, UI-003',
      note: 'Chance a tile has a planet',
    }),
    secondChance: num(0.35, {
      min: 0,
      max: 1,
      step: 0.05,
      unit: '×',
      ref: 'PH1.10, UI-003',
      note: 'Chance a tile has a second planet',
    }),
    minRadius: num(20, {
      min: 5,
      max: 200,
      step: 1,
      unit: 'px',
      ref: 'PH1.10, UI-003',
      note: 'Smallest planet',
    }),
    radiusRange: num(84, {
      min: 0,
      max: 300,
      step: 1,
      unit: 'px',
      ref: 'PH1.10, UI-003',
      note: 'Planets are minRadius plus up to this; small ones are commoner',
    }),
    gap: num(40, {
      min: 0,
      max: 200,
      step: 5,
      unit: 'px',
      ref: 'PH1.10, UI-003',
      note: 'Planets in a tile keep at least this far apart, surface to surface',
    }),
    clearStart: num(300, {
      min: 0,
      max: 1000,
      step: 10,
      unit: 'px',
      ref: 'PH1.10, UI-003',
      note: 'No tile planet comes this close to where the flock starts (plus its radius)',
    }),
    startPlanetX: num(-150, {
      min: -600,
      max: 600,
      step: 10,
      unit: 'px',
      ref: 'PH1.10, UI-003',
      note: 'The warm planet near the start (where home goes in PH4.4)',
    }),
    startPlanetY: num(150, {
      min: -600,
      max: 600,
      step: 10,
      unit: 'px',
      ref: 'PH1.10, UI-003',
      note: 'The warm planet near the start, y',
    }),
    startPlanetRadius: num(52, {
      min: 0,
      max: 200,
      step: 1,
      unit: 'px',
      ref: 'PH1.10, UI-003',
      note: 'Its radius; 0 leaves it out',
    }),
    startPlanetGap: num(60, {
      min: 0,
      max: 300,
      step: 5,
      unit: 'px',
      ref: 'PH1.10, UI-003',
      note: 'Tile planets keep at least this far from it, surface to surface',
    }),
  },
  impact: {
    soft: num(140, {
      min: 10,
      max: 600,
      step: 5,
      unit: 'px/s',
      ref: 'LGT-01, DEC-0038, UI-003',
      note: 'A hit faster than this into the surface hurts (amber); impacts arrive in PH2.2',
    }),
    hard: num(280, {
      min: 10,
      max: 1000,
      step: 5,
      unit: 'px/s',
      ref: 'LGT-01, DEC-0038, UI-003',
      note: 'A hit faster than this costs light (red); impacts arrive in PH2.2',
    }),
  },
  flock: {
    maxSpeed: num(500, {
      min: 100,
      max: 1200,
      step: 10,
      unit: 'px/s',
      ref: 'DEC-0039, UI-003',
      note: 'No spark goes faster; keep above lead.topSpeed so followers can catch up',
    }),
    count: num(100, {
      min: 1,
      max: 1000,
      step: 1,
      unit: 'sparks',
      ref: 'FLK-80, PH1.8',
      note: 'Sparks in the PH1 test, the leader included; read when the world is made',
      live: false,
    }),
    startRadius: num(60, {
      min: 0,
      max: 400,
      step: 5,
      unit: 'px',
      ref: 'SIM-06, PH1.8, UI-003',
      note: 'Followers start scattered over a disc this wide; read when the world is made',
      live: false,
    }),
    startX: num(-30, {
      min: -200,
      max: 200,
      step: 5,
      unit: 'px',
      ref: 'SIM-06, PH1.8, UI-003',
      note: "Centre of the followers' starting disc, from the leader along x",
      live: false,
    }),
    separationRadius: num(9, {
      min: 2,
      max: 40,
      step: 0.5,
      unit: 'px',
      ref: 'FLK-01, UI-003',
      note: 'Crowd: sparks closer than this push apart; also the spatial hash cell size',
    }),
    separation: num(150, {
      min: 0,
      max: 1000,
      step: 10,
      unit: 'px/s²',
      ref: 'FLK-01, UI-003',
      note: 'Crowd: the push between touching sparks, falling to 0 at the radius',
    }),
    shimmer: num(26, {
      min: 0,
      max: 200,
      step: 1,
      unit: 'px/s²',
      ref: 'FLK-52, UI-003',
      note: 'Crowd: a little wobble per spark so the swarm never looks frozen',
    }),
    shimmerRateX: num(1.7, {
      min: 0,
      max: 10,
      step: 0.1,
      unit: 'rad/s',
      ref: 'FLK-52, UI-003',
      note: "Crowd: pace of the shimmer's sideways wobble",
    }),
    shimmerRateY: num(1.3, {
      min: 0,
      max: 10,
      step: 0.1,
      unit: 'rad/s',
      ref: 'FLK-52, UI-003',
      note: "Crowd: pace of the shimmer's up-down wobble",
    }),
    shimmerSpread: num(0.4, {
      min: 0,
      max: 1,
      step: 0.05,
      unit: '×',
      ref: 'FLK-52, UI-003',
      note: "Crowd: how much each spark's shimmer pace differs from the others'",
    }),
    maxRelativeSpeed: num(150, {
      min: 10,
      max: 600,
      step: 10,
      unit: 'px/s',
      ref: 'FLK-21',
      note: "Flocking can't push a spark faster than this against its group's mean",
    }),
    surfaceFadeTime: num(0.15, {
      min: 0,
      max: 1,
      step: 0.01,
      unit: 's',
      ref: 'FLK-22',
      note: 'Flocking fades out when a planet is closer than this in time',
    }),
  },
  input: {
    swipeDeadZone: num(16, {
      min: 4,
      max: 48,
      step: 1,
      unit: 'px',
      ref: 'CTL-02',
      note: 'A drag shorter than this is a tap',
    }),
    swipeFullLength: num(150, {
      min: 60,
      max: 300,
      step: 5,
      unit: 'px',
      ref: 'CTL-14',
      note: 'Swipe length for a full push',
    }),
    swipeFullSnap: num(0.9, {
      min: 0.5,
      max: 1,
      step: 0.01,
      unit: '×',
      ref: 'CTL-14',
      note: 'Strength above this counts as full (Fall prototype)',
    }),
    swipeMinStrength: num(0.08, {
      min: 0,
      max: 0.5,
      step: 0.01,
      unit: '×',
      ref: 'CTL-14',
      note: 'Weakest push a swipe past the dead zone gives (Fall prototype)',
    }),
    doubleTapWindow: num(250, {
      min: 120,
      max: 500,
      step: 10,
      unit: 'ms',
      ref: 'CTL-13, DEC-0035',
      note: 'A second tap within this switches mode; a single tap in Send waits this long',
    }),
    doubleTapReach: num(34, {
      min: 8,
      max: 120,
      step: 2,
      unit: 'px',
      ref: 'CTL-13, UI-003',
      note: 'The second tap of a double tap lands this close to the first',
    }),
  },
  camera: {
    zoomMin: num(0.22, {
      min: 0.1,
      max: 1,
      step: 0.01,
      unit: '×',
      ref: 'CTL-17, UI-003',
      note: 'Farthest zoom out',
    }),
    zoomMax: num(2.2, {
      min: 1,
      max: 4,
      step: 0.1,
      unit: '×',
      ref: 'CTL-17, UI-003',
      note: 'Closest zoom in',
    }),
    ease: num(6, {
      min: 1,
      max: 30,
      step: 0.5,
      unit: 'per s',
      ref: 'CTL-18, UI-003',
      note: 'How fast the camera glides back to the leader (on Lead, or the edge arrow in Send)',
    }),
    lockTime: num(0.67, {
      min: 0,
      max: 3,
      step: 0.05,
      unit: 's',
      ref: 'CTL-18, UI-003',
      note: 'After switching to Lead, the camera locks onto the leader within this',
    }),
  },
} as const satisfies TuningSpecTree;

/** The values of a spec tree, with the same shape. Read-only: only `setTuningValue` writes. */
export type TuningValues<T extends TuningSpecTree> = {
  readonly [K in keyof T]: T[K] extends NumberSpec
    ? number
    : T[K] extends TuningSpecTree
      ? TuningValues<T[K]>
      : never;
};

export type TuningSpec = typeof tuningSpec;
export type Tuning = TuningValues<TuningSpec>;

/** A fresh tuning object holding the starting values. The game keeps one and reads it live. */
export function createTuning(spec: TuningSpecTree = tuningSpec): Tuning {
  return valuesOf(spec) as Tuning;
}

function valuesOf(tree: TuningSpecTree): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, node] of Object.entries(tree)) {
    out[key] = isNumberSpec(node) ? node.value : valuesOf(node);
  }
  return out;
}

export function isNumberSpec(node: NumberSpec | TuningSpecTree): node is NumberSpec {
  return (node as { kind?: unknown }).kind === 'number';
}
