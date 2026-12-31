/**
 * The pure, deterministic simulation (DEC-0003).
 *
 * Nothing in src/sim may import rendering, DOM, browser or Node APIs, `Date`,
 * `performance` or `Math.random` (SIM-01, STD-01, TEC-01). This is enforced twice:
 * by ESLint (eslint.config.js) and by type-checking this folder alone with no DOM
 * or Node types (tsconfig.sim.json).
 *
 * `createSim` is the one entry point the app uses: it builds the pipeline of systems
 * (pipeline.ts), steps it with commands, and offers read-only queries and event readers.
 * How the parts fit: docs/technical/modularity.md.
 */
import type { Tuning } from '../config/tuning';
import { CONTENT_FIELDS } from '../content';
import { NO_COMMANDS, type Command } from './commands';
import { EventReader, type EventTypeId } from './events';
import { BoostedTuning } from './crystals/boosts';
import { CORE_INVARIANTS } from './invariants';
import { createPipeline, SYSTEMS } from './pipeline';
import { createQueries, type SimQueries } from './queries';
import {
  createState,
  DEFAULT_SEED,
  lightLimit,
  PIPELINE_WRITES,
  SPARK_ROOM,
  STATE_FIELDS,
  type SimState,
} from './state';
import type { SimSystem } from './system';

export interface SimOptions {
  /** Live tuning values; edits apply from the next step (STD-02). */
  readonly tuning: Tuning;
  /**
   * Debug checks (MOD-09): invariants after every system, contract enforcement. On in the dev
   * server, with `?debug` and in tests; off for players.
   */
  readonly checks?: boolean;
  /** The step order. Defaults to the game's pipeline; tests may supply their own. */
  readonly systems?: readonly SimSystem[];
  /**
   * Starting state, for example a loaded save. Defaults to a new world: `flock.count` sparks
   * from `seed`, scattered as `flock.startRadius` and `flock.startX` say.
   */
  readonly state?: SimState;
  /** The new world's seed (SIM-06). Ignored with `state`. */
  readonly seed?: number;
  /** The new world's spark count, the leader included; defaults to `flock.count`. Ignored with `state`. */
  readonly sparks?: number;
  /**
   * Whether an optional system runs (MOD-07). Defaults to `tuning.systems.<name>.enabled`
   * (anything but 0 or false is on; a missing key is on).
   */
  readonly isEnabled?: (name: string) => boolean;
}

export interface Sim {
  readonly queries: SimQueries;
  /**
   * The error that stopped the simulation (a broken invariant or contract, debug checks
   * only), or undefined. Once set, `step` does nothing.
   */
  readonly halted: Error | undefined;
  /** Runs one fixed step with this tick's commands (TEC-03). */
  step(commands?: readonly Command[]): void;
  /**
   * A reader for events of these types, for render, audio and histories (TEC-04). Read it
   * after every step; it starts with events emitted after it was created.
   */
  createEventReader(types: Iterable<EventTypeId>): EventReader;
}

/**
 * A new world's state: `flock.count` sparks (or `sparks`) from `seed`, scattered as
 * `flock.startRadius` and `flock.startX` say, with room for the sparks home makes (PH4.4).
 */
export function createWorldState(
  tuning: Tuning,
  options: { readonly sparks?: number; readonly seed?: number } = {},
): SimState {
  const sparks = Math.max(1, Math.round(options.sparks ?? tuning.flock.count));
  const state = createState({
    sparks,
    // Room for the sparks home makes (PH4.4, DEC-0122).
    capacity: sparks + SPARK_ROOM,
    seed: options.seed ?? DEFAULT_SEED,
    startRadius: tuning.flock.startRadius,
    startX: tuning.flock.startX,
  });
  // Every spark starts full, at the limit (DEC-0132).
  state.light.fill(lightLimit(tuning));
  return state;
}

export function createSim(options: SimOptions): Sim {
  const { tuning } = options;
  const checks = options.checks ?? false;
  const state =
    options.state ??
    createWorldState(tuning, {
      ...(options.sparks === undefined ? {} : { sparks: options.sparks }),
      ...(options.seed === undefined ? {} : { seed: options.seed }),
    });
  const boosted = new BoostedTuning();
  const pipeline = createPipeline({
    systems: options.systems ?? SYSTEMS,
    fields: STATE_FIELDS,
    pipelineWrites: PIPELINE_WRITES,
    tuningNamespaces: Object.keys(tuning),
    contentFields: CONTENT_FIELDS,
    tuning,
    checks,
    invariants: CORE_INVARIANTS,
    isEnabled: options.isEnabled ?? tuningSwitch(tuning),
    // Every system sees the crystals' boosts in its tuning (PH4.7, DEC-0127).
    tuningFor: (s) => boosted.get(tuning, s.crystals.boosts),
  });
  if (checks) pipeline.checkInvariants(state, 'load');

  let halted: Error | undefined;

  return {
    queries: createQueries(state, tuning, () => pipeline.active),
    get halted() {
      return halted;
    },
    step(commands = NO_COMMANDS) {
      if (halted) return;
      try {
        pipeline.step(state, commands);
      } catch (error) {
        halted = error instanceof Error ? error : new Error(String(error));
        throw halted;
      }
    },
    createEventReader: (types) => new EventReader(pipeline.events, types),
  };
}

/** Reads `tuning.systems.<name>.enabled` without allocating (MOD-07). */
export function tuningSwitch(tuning: Tuning): (name: string) => boolean {
  const systems: unknown = (tuning as unknown as Record<string, unknown>)['systems'];
  return (name) => {
    if (typeof systems !== 'object' || systems === null) return true;
    const node: unknown = (systems as Record<string, unknown>)[name];
    if (typeof node !== 'object' || node === null) return true;
    const enabled: unknown = (node as Record<string, unknown>)['enabled'];
    return enabled !== 0 && enabled !== false;
  };
}

export type { Command, PlayMode } from './commands';
export { EventType, type EventTypeId, type EventReader } from './events';
export {
  createBeaconList,
  createGlowRockList,
  createGroupList,
  createLeaderSummary,
  createOrderSummary,
  createWorldTally,
  type BeaconList,
  type GlowRockList,
  type GroupList,
  type LeaderSummary,
  type OrderSummary,
  type RaidInfo,
  type SimQueries,
  type WorldTally,
} from './queries';
export type { OrderKind } from './state';
export {
  GONE,
  GroupKind,
  HELD,
  HomePhase,
  LIGHT_START,
  lightLimit,
  MAX_GROUPS,
  outOfPlay,
  FIRST_GROUP_NAME,
} from './state';
export { GROUP_COLOUR_COUNT, GROUP_NAME_MAX } from './groups/names';
export { createHeadingPath, type HeadingPath } from './heading';
export { createRockList, START_PLANET_ID, START_PLANET_LOOK, type RockList } from './rocks';
export { createMoteList, type MoteList } from './motes/field';
export { SIGHT_RAMP, sightRadius } from './sight/system';
export { CHUNK as EXPLORED_CHUNK, EDGE as EXPLORED_EDGE } from './sight/explored';
export { LONE } from './state';
export { PLANET_RINGS, RING_HUES, RING_LOOK0, ROCK_LOOK } from './rings-field';
export { holdsOf, homeLight, homeRoom, ringAngle, roomOn } from './home/ring';
export { crystalGives } from './crystals/boosts';
export { createGloomList, type GloomList } from './gloom/find';
export {
  createPlanetGloom,
  GloomStatus,
  type GloomStatusId,
  type PlanetGloom,
} from './gloom/status';
export { MAX_HELD, MAX_SHADES } from './gloom/sites';
export { yourPlanet } from './gloom/raids';
export {
  HeldChoice,
  SHADE_ROOM,
  SWARM_ROOM,
  SwarmKind,
  type Duels,
  type HeldChoiceId,
  type Hold,
  type Shades,
  type Swarms,
} from './state';
export { createRockSite, MAX_ROCKS, rockId, siteOfRock, type RockSite } from './crystals/sites';
export {
  CRYSTAL_KINDS,
  CrystalKind,
  swarmKind,
  type Crystal,
  type Crystals,
  type SetCrystal,
} from './state';
