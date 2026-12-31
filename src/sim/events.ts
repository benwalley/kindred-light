/**
 * The event buffer (TEC-04, MOD-05): how systems tell each other, and the renderer, audio and
 * Journal, what happened. Systems never call each other.
 *
 * Event types are **append-only**: add new ones freely at the end; renaming or removing one
 * needs a decision. Consumers ignore types they don't know. The numbers are internal to one
 * build and are never saved; if an event ever needs to be stored, store its name.
 *
 * Who sees what (DEC-0026):
 * - A system sees every event of the types it consumes **exactly once**, at its next turn
 *   after the event was emitted. Events from earlier systems arrive in the same step; events
 *   from later systems (for example a `LightDelta` request from the Gloom, which runs after
 *   Light) arrive on the next step.
 * - The buffer keeps the events of the step that just ended plus the current step, so nothing
 *   is lost between a system's turns.
 * - Readers outside the sim (render, audio, histories) read after every step.
 *
 * Storage is a structure of typed arrays that grows by doubling and is compacted at the start
 * of each step, so steady play allocates nothing (SIM-05).
 */

export const EventType = {
  /** No longer emitted: gravity steering was removed (DEC-0035, DEC-0039). Kept so numbers stay. */
  GravityChanged: 1,
  /** Grab and groups: a group split in two (FLK-44). */
  GroupSplit: 2,
  /** Grab and groups: two groups joined. */
  GroupJoined: 3,
  /** Flocking model: a turning wave passed through the flock (FLK-32). */
  AgitationWave: 4,
  /** Collisions: a spark touched a rock. */
  Contact: 5,
  /** Strays: a stray reached a rock (FLK-70 to FLK-76). */
  StrayArrived: 6,
  StrayBefriended: 7,
  StrayAttacked: 8,
  StraySettled: 9,
  StrayFoughtGloom: 10,
  StrayCaptured: 11,
  /**
   * Impact model: a hit was hard enough to matter (LGT-01 to LGT-04). `value` is its speed into
   * the surface, `rockId` the planet.
   */
  Impact: 12,
  /** Impact model: a spark was knocked loose; Groups lets it go (FLK-12, DEC-0089). */
  Scattered: 13,
  /** Request to the Light system to change a spark's light (MOD-02). `value` is the amount. */
  LightDelta: 14,
  /** Light: a spark's light reached zero and it went out; Groups takes it out of play (LGT-04). */
  SparkOut: 15,
  Healed: 16,
  /** Gloom: a spark was captured (GLM-14). */
  Captured: 17,
  /** Gloom: a rock was freed (GLM-12). */
  Freed: 18,
  /** Social: trust with a settlement changed. */
  TrustChanged: 19,
  Joined: 20,
  RivalChanged: 21,
  /** Outposts. */
  OutpostFounded: 22,
  OutpostThreatened: 23,
  OutpostLost: 24,
  /** Veterans. */
  VeteranPromoted: 25,
  HistoryLine: 26,
  VeteranLost: 27,
  /** World and chunks. */
  ChunkLoaded: 28,
  /**
   * Beacons: beacon `rockId` (its ID, `beaconId`) was just lit for good (WLD-10, WLD-13, PH4.3).
   * `sparkId` is the spark that fed it last. The renderer flares and starts the moment.
   */
  BeaconLit: 29,
  /** Input apply: the leader was pushed (CTL-14). `value` is the push's strength, 0 to 1. */
  Thrust: 30,
  /**
   * Groups: a spark that was waiting on its own was taken back into group `value` as it passed
   * (FLK-11, DEC-0078). The renderer glints where it was found (UI-012, DEC-0093).
   */
  Gathered: 31,
  /**
   * Motes: spark `sparkId` passed close to a loose light mote and gathered it (LGT-13,
   * DEC-0098). `rockId` is the mote's ID, `value` the light it brings; Light spreads it over the sparks, the emptiest first (DEC-0132),
   * and the renderer draws the mote drawn into the spark (Absorb, UI-014).
   */
  MoteTaken: 32,
  /**
   * Beacons: request to Light to pour up to `value` light from the sparks of the group whose
   * leader, `sparkId`, is stopped beside beacon `rockId` (WLD-10, LGT-15, PH4.3, MOD-02,
   * DEC-0131, DEC-0132).
   */
  BeaconFeed: 33,
  /**
   * Light: `value` light left the sparks of `sparkId`'s group for beacon `rockId` (the answer to
   * `BeaconFeed`, DEC-0132); Beacons
   * adds it to the beacon's light, and the renderer draws light flowing in (UI-017).
   */
  BeaconFed: 34,
  /**
   * Home: spark `sparkId` left its group to fly down onto planet `rockId` (PH4.4, DEC-0122);
   * Groups takes it out of play (`HELD`). `value` is the seconds it takes to land.
   */
  PutOn: 35,
  /**
   * Home: spark `sparkId` came off planet `rockId` from `value` rad round its ring (PH4.4);
   * Groups puts it into a group as the `takeOff` command says, Integrate sets it off from there.
   */
  TakeOff: 36,
  /** Home: spark `sparkId` landed on planet `rockId` and joined its ring (the renderer glints). */
  Landed: 37,
  /**
   * Home: planet `rockId` began a new spark, `sparkId`, budding on its surface `value` of a turn
   * round (Bud, OUT-02); Groups keeps it out of play (`HELD`) until it is taken off.
   */
  Budded: 38,
  /**
   * Home: planet `rockId` was just settled as home (WLD-20, DEC-0119): the renderer flares, its
   * light spreads as the wave and the moment's zoom out begins (DEC-0120).
   */
  HomeSettled: 39,
  /**
   * Crystals: spark `sparkId` left its group to mine glowing rock `rockId` (PH4.7, DEC-0127);
   * Groups takes it out of play (`HELD`). `value` is the seconds it takes to get there.
   */
  MineOn: 40,
  /**
   * Crystals: spark `sparkId` came off glowing rock `rockId`, its group of rocks mined out;
   * Groups puts it back into group `value` (yours if that group is gone), Integrate sets it off
   * from the rock.
   */
  MineOff: 41,
  /**
   * Crystals: glowing rock `rockId` was mined out (PH4.7). `value` is the kind of crystal it held
   * (`CrystalKind`), now in your stores, or -1 for nothing. The renderer draws it rising (UI-021).
   */
  RockMined: 42,
  /** Crystals: a crystal of kind `value` was set into planet `rockId`, for good (DEC-0127). */
  CrystalSet: 43,
  /**
   * Gloom: Gloom planet `rockId` sent a swarm of `value` shades after group `sparkId` (a group
   * slot, PH5.3, GLM-35).
   */
  SwarmSent: 44,
  /**
   * Gloom: shade `sparkId` (a slot of the shades out) ran out of light and went out (LGT-33,
   * PH5.3); `rockId` is the Gloom planet its swarm came from. Its place is still in the shades'
   * arrays for the renderer's pop. A spark that runs out in a fight goes out as `SparkOut`.
   */
  ShadeOut: 45,
  /**
   * Groups: group `sparkId` (a group slot) is attacking Gloom planet `rockId`: the brightest of the
   * group that the `attack` command named (PH5.4, GLM-10). The Gloom's defenders come out for it.
   */
  Attacking: 46,
  /**
   * Gloom: Gloom planet `rockId`'s last shade is gone and it is freed (PH5.4, GLM-33); `value` is
   * how many Held live there (0: it is empty again, GLM-16).
   */
  GloomFreed: 47,
  /** Gloom: spark `sparkId` gave `value` light to the Held of freed planet `rockId` (PH5.4, GLM-42). */
  HeldGiven: 48,
  /**
   * Gloom: a raid of `value` shades set out for planet `rockId`, yours or nobody's (PH5.5,
   * GLM-31, GLM-37). `sparkId` is its swarm slot.
   */
  RaidSent: 49,
  /**
   * Gloom: a raid's shades entered the light round planet `rockId`, one you hold (PH5.5, GLM-37):
   * the warning. `value` is how many shades. The Journal beats red (DEC-0148).
   */
  RaidWarned: 50,
  /**
   * Gloom: the raid on planet `rockId` that warned you is over (PH5.5): `value` 1 if the Gloom
   * took the planet, 0 if it held.
   */
  RaidOver: 51,
  /**
   * Gloom: the Gloom took planet `rockId` (PH5.5, GLM-31, GLM-37); `value` 1 if it was yours. Home
   * lets it go, and Crystals loses every crystal set in it (OUT-16).
   */
  PlanetTaken: 52,
  /**
   * Home: the last `sparkId` sparks it took off planet `rockId` (`TakeOff`, just before) come out
   * to guard it from a raid (PH5.5, GLM-37, GLM-44): Groups makes them a new group going to stand
   * off the planet on the raid's side. `value` is the way to the raid from the planet, rad.
   */
  Guarding: 53,
} as const;

export type EventTypeName = keyof typeof EventType;
export type EventTypeId = (typeof EventType)[EventTypeName];

/** One more than the largest event type number: the size of per-type lookup tables. */
export const EVENT_TYPE_LIMIT = Math.max(...Object.values(EventType)) + 1;

const NAMES: readonly string[] = (() => {
  const names: string[] = [];
  for (const [name, id] of Object.entries(EventType)) names[id] = name;
  return names;
})();

/** The name of an event type, for messages and debugging. */
export function eventTypeName(type: number): string {
  return NAMES[type] ?? `unknown event type ${type}`;
}

/** Marks a missing spark or rock ID in an event. */
export const NO_ID = 0xffffffff;

/** Who emitted an event that no system emitted (for example the pipeline itself or a test). */
export const NO_SOURCE = 0xffff;

/** A lookup table by event type: 1 for each type in `types`, 0 for the rest. */
export function typeTable(types: Iterable<number>): Uint8Array {
  const table = new Uint8Array(EVENT_TYPE_LIMIT);
  for (const type of types) table[type] = 1;
  return table;
}

const INITIAL_CAPACITY = 256;

export class EventBuffer {
  type = new Uint16Array(INITIAL_CAPACITY);
  tick = new Uint32Array(INITIAL_CAPACITY);
  sparkId = new Uint32Array(INITIAL_CAPACITY);
  rockId = new Uint32Array(INITIAL_CAPACITY);
  value = new Float64Array(INITIAL_CAPACITY);
  /** Index of the emitting system in the pipeline, or NO_SOURCE. Answers "who did this?". */
  source = new Uint16Array(INITIAL_CAPACITY);

  /** Sequence number of the event stored at index 0. */
  private first = 0;
  private count = 0;
  /** Sequence number of the first event of the current step. */
  private currentStepStart = 0;

  /** Sequence number of the oldest event still kept. */
  get start(): number {
    return this.first;
  }

  /** Sequence number the next event will get. */
  get end(): number {
    return this.first + this.count;
  }

  /** Sequence number of the first event emitted in the current step. */
  get stepStart(): number {
    return this.currentStepStart;
  }

  /** Index into the arrays for a sequence number between `start` and `end`. */
  indexOf(seq: number): number {
    return seq - this.first;
  }

  /**
   * Starts a new step: forgets everything older than the step that just ended, then marks
   * where the new step's events begin.
   */
  beginStep(): void {
    const drop = this.currentStepStart - this.first;
    if (drop > 0) {
      const keep = this.count - drop;
      this.type.copyWithin(0, drop, this.count);
      this.tick.copyWithin(0, drop, this.count);
      this.sparkId.copyWithin(0, drop, this.count);
      this.rockId.copyWithin(0, drop, this.count);
      this.value.copyWithin(0, drop, this.count);
      this.source.copyWithin(0, drop, this.count);
      this.first += drop;
      this.count = keep;
    }
    this.currentStepStart = this.end;
  }

  push(type: number, tick: number, sparkId: number, rockId: number, value: number, source: number) {
    if (this.count === this.type.length) this.grow();
    const i = this.count++;
    this.type[i] = type;
    this.tick[i] = tick;
    this.sparkId[i] = sparkId;
    this.rockId[i] = rockId;
    this.value[i] = value;
    this.source[i] = source;
  }

  private grow(): void {
    const capacity = this.type.length * 2;
    const resize = <T extends Uint16Array | Uint32Array | Float64Array>(
      old: T,
      make: (n: number) => T,
    ): T => {
      const next = make(capacity);
      next.set(old);
      return next;
    };
    this.type = resize(this.type, (n) => new Uint16Array(n));
    this.tick = resize(this.tick, (n) => new Uint32Array(n));
    this.sparkId = resize(this.sparkId, (n) => new Uint32Array(n));
    this.rockId = resize(this.rockId, (n) => new Uint32Array(n));
    this.value = resize(this.value, (n) => new Float64Array(n));
    this.source = resize(this.source, (n) => new Uint16Array(n));
  }
}

/**
 * Reads the events of chosen types that arrived since this reader last opened. Allocation
 * free: call `open()`, then `while (reader.next()) { ...reader.type, reader.value... }`.
 */
export class EventReader {
  /** Events this reader never saw because it opened too late (outside-sim readers only). */
  missed = 0;

  private readonly wanted: Uint8Array;
  private cursor: number;
  private pos = 0;
  private limit = 0;
  private index = -1;

  constructor(
    private readonly buffer: EventBuffer,
    types: Iterable<number>,
  ) {
    this.wanted = typeTable(types);
    this.cursor = buffer.end;
  }

  /** Whether this reader receives events of `type`. */
  wants(type: number): boolean {
    return this.wanted[type] === 1;
  }

  /** Makes the events emitted since the last `open()` readable, and marks them as read. */
  open(): void {
    if (this.cursor < this.buffer.start) {
      this.missed += this.buffer.start - this.cursor;
      this.cursor = this.buffer.start;
    }
    this.pos = this.cursor;
    this.limit = this.buffer.end;
    this.cursor = this.limit;
    this.index = -1;
  }

  /** Skips everything emitted so far, so the next `open()` sees only newer events. */
  skipToEnd(): void {
    this.cursor = this.buffer.end;
    this.pos = this.limit = this.cursor;
    this.index = -1;
  }

  /** Moves to the next wanted event. Returns false when there are no more. */
  next(): boolean {
    const b = this.buffer;
    while (this.pos < this.limit) {
      const i = b.indexOf(this.pos++);
      if (this.wanted[b.type[i] ?? 0] === 1) {
        this.index = i;
        return true;
      }
    }
    this.index = -1;
    return false;
  }

  get type(): number {
    return this.buffer.type[this.index] ?? 0;
  }
  get tick(): number {
    return this.buffer.tick[this.index] ?? 0;
  }
  get sparkId(): number {
    return this.buffer.sparkId[this.index] ?? NO_ID;
  }
  get rockId(): number {
    return this.buffer.rockId[this.index] ?? NO_ID;
  }
  get value(): number {
    return this.buffer.value[this.index] ?? 0;
  }
  get source(): number {
    return this.buffer.source[this.index] ?? NO_SOURCE;
  }
}
