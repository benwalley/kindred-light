import type { Tuning } from '../config/tuning';
import type { Command, CommandType } from './commands';
import {
  EventBuffer,
  EventReader,
  eventTypeName,
  NO_ID,
  typeTable,
  type EventTypeId,
} from './events';
import { avoidance } from './avoidance/system';
import { field } from './field/system';
import { flocking } from './flocking/system';
import { forces } from './forces/system';
import { groupsSystem } from './groups/system';
import { healing } from './healing/system';
import { impact } from './impact/system';
import { inputApply } from './input-apply/system';
import { integrate } from './integrate/system';
import type { Invariant } from './invariants';
import { InvariantError } from './invariants';
import { light } from './light/system';
import { beaconsSystem } from './beacons/system';
import { motesSystem } from './motes/system';
import { homeSystem } from './home/system';
import { crystalsSystem } from './crystals/system';
import { sightSystem } from './sight/system';
import { gloomSystem } from './gloom/system';
import { spatialHash } from './spatial-hash/system';
import type { FieldInfo } from './state';
import { steering } from './steering/system';
import type { SimSystem, StepContext, SystemContract } from './system';

/**
 * The simulation pipeline (MOD-08, DEC-0014, DEC-0026): systems run in one fixed order, listed
 * in `SYSTEMS` below. The order is data, and it is checked whenever the pipeline is built or a
 * system is switched on or off:
 *
 * - every field has at most one writer (MOD-02);
 * - every field a system reads is its own, saved from the last step, or written by an earlier
 *   running system this step;
 * - every consumed event type has an emitter somewhere in the list (MOD-05);
 * - only optional systems can be switched off (MOD-07), and switching one off never leaves
 *   another system reading a field that nobody wrote this step.
 *
 * With debug checks on, it also checks every invariant after each system (MOD-09), refuses
 * events a system didn't declare, and refuses commands for the wrong tick.
 */

/**
 * The step order (simulation.md#step-order). Each system is added here with its contract and a
 * row in modularity.md's contract table. PH1.10: commands, the planets near the flock,
 * neighbours, avoidance, steering, planet pull, flocking, then movement with bounces. PH1.12:
 * groups split, sent and merged right after the commands (DEC-0068). PH2.1: Light, after movement,
 * where impacts' light requests will reach it (DEC-0086). PH2.2: Impact, between them, judging
 * each hit (DEC-0089). PH2.4: Healing, just before Light, asking it for the light home's light (PH4.4,
 * DEC-0122) and lit beacons give (DEC-0095). PH2.5: Motes, after it, where sparks have moved, gathering the
 * loose light motes they pass; Light spreads their light over the sparks (DEC-0098, DEC-0132).
 * PH4.3: Beacons, after Motes and before Light, asking for a stopped group's light for a beacon; Sight, last,
 * remembering where your groups have seen (DEC-0118). PH4.4: Home, right after the commands and
 * before Groups, so the sparks it puts on, takes off or makes reach Groups in the same step
 * (DEC-0122). PH4.7: Crystals, right after Home and before Groups for the same reason: the sparks
 * it sends to mine and brings back reach Groups in the same step (DEC-0127). PH5.2: Gloom, last: for
 * now it only acts on its commands; its planets fill from play time when asked (DEC-0150). PH5.3:
 * Gloom moves to just before Light, where sparks have moved, so the light its fights take
 * (`LightDelta`) is taken in the same step and a save between steps loses none (DEC-0151).
 */
const GAME_ORDER = [
  'inputApply',
  'home',
  'crystals',
  'groups',
  'field',
  'spatialHash',
  'avoidance',
  'steering',
  'forces',
  'flocking',
  'integrate',
  'impact',
  'healing',
  'motes',
  'beacons',
  'gloom',
  'light',
  'sight',
] as const;
export type GameSystemName = (typeof GAME_ORDER)[number];

export const SYSTEMS: readonly SimSystem[] = gameSystems();

/**
 * The game's step order, with any system swapped for another of the same place, so tests can
 * run a model of their own in the real pipeline (for example `{ steering: createSteering(m) }`).
 */
export function gameSystems(swap: Partial<Record<GameSystemName, SimSystem>> = {}): SimSystem[] {
  const parts: Record<GameSystemName, SimSystem> = {
    inputApply,
    home: homeSystem,
    crystals: crystalsSystem,
    groups: groupsSystem,
    field,
    spatialHash,
    avoidance,
    steering,
    forces,
    flocking,
    integrate,
    impact,
    healing,
    motes: motesSystem,
    beacons: beaconsSystem,
    light,
    sight: sightSystem,
    gloom: gloomSystem,
    ...swap,
  };
  return GAME_ORDER.map((name) => parts[name]);
}

/** Thrown when the system list or its contracts don't fit together (MOD-08). */
export class PipelineError extends Error {
  constructor(readonly problems: readonly string[]) {
    super(`The simulation pipeline is invalid (MOD-08):\n- ${problems.join('\n- ')}`);
    this.name = 'PipelineError';
  }
}

/** Thrown, with debug checks on, when a system does something its contract doesn't allow. */
export class ContractError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ContractError';
  }
}

/** The parts of a pipeline that validation looks at. */
export interface PipelineSpec<S, F extends string> {
  readonly systems: readonly SimSystem<S, F>[];
  /** Every state field, with whether it persists between steps. */
  readonly fields: Readonly<Record<F, FieldInfo>>;
  /** Fields the pipeline writes itself (the tick). */
  readonly pipelineWrites: readonly F[];
  /** Top-level tuning namespaces that exist (MOD-11). */
  readonly tuningNamespaces: readonly string[];
  /**
   * Content fields that exist, as `<registry>.<field>` (MOD-11, PH4.1). Left out, contracts'
   * content fields aren't checked (pipelines built in tests).
   */
  readonly contentFields?: readonly string[];
}

const PIPELINE_OWNER = -1;
const NAME_PATTERN = /^[a-z][A-Za-z0-9]*$/;

/**
 * Lists everything wrong with a system order, given which systems are switched on
 * (`enabled[i]` for `systems[i]`; all on when left out). An empty list means it is valid.
 */
export function validatePipeline<S, F extends string>(
  spec: PipelineSpec<S, F>,
  enabled: readonly boolean[] = spec.systems.map(() => true),
): string[] {
  const { systems, fields } = spec;
  const problems: string[] = [];
  const isField = (field: string): field is F => Object.hasOwn(fields, field);
  const owner = new Map<F, number>();
  const names = new Set<string>();
  const emitted = new Set<EventTypeId>();
  const on = (i: number): boolean => enabled[i] ?? true;

  for (const field of spec.pipelineWrites) owner.set(field, PIPELINE_OWNER);
  const ownerName = (i: number): string =>
    i === PIPELINE_OWNER ? 'the pipeline' : (systems[i]?.contract.name ?? '?');

  systems.forEach(({ contract: c }, i) => {
    if (!NAME_PATTERN.test(c.name))
      problems.push(`MOD-01: system name "${c.name}" must be camelCase`);
    if (names.has(c.name)) problems.push(`MOD-01: two systems are named "${c.name}"`);
    names.add(c.name);
    problems.push(...duplicateEntries(c));

    for (const field of c.writes) {
      if (!isField(field)) {
        problems.push(`MOD-01: ${c.name} writes "${field}", which is not a state field`);
        continue;
      }
      const previous = owner.get(field);
      if (previous === undefined) owner.set(field, i);
      else if (previous !== i) {
        problems.push(`MOD-02: "${field}" has two writers: ${ownerName(previous)} and ${c.name}`);
      }
    }
    for (const namespace of c.tuning) {
      if (!spec.tuningNamespaces.includes(namespace)) {
        problems.push(`MOD-11: ${c.name} reads tuning.${namespace}, which tuning.ts doesn't have`);
      }
    }
    if (spec.contentFields) {
      for (const field of c.content) {
        if (!spec.contentFields.includes(field)) {
          problems.push(`MOD-11: ${c.name} reads content ${field}, which src/content doesn't have`);
        }
      }
    }
    for (const type of c.emits) emitted.add(type);
    if (!on(i) && !c.optional) {
      problems.push(`MOD-07: ${c.name} is required and can't be switched off`);
    }
  });

  systems.forEach(({ contract: c }, i) => {
    for (const type of c.consumes) {
      if (!emitted.has(type)) {
        problems.push(`MOD-05: ${c.name} consumes ${eventTypeName(type)}, but no system emits it`);
      }
    }
    if (!on(i)) return;
    for (const field of c.reads) {
      if (!isField(field)) {
        problems.push(`MOD-01: ${c.name} reads "${field}", which is not a state field`);
        continue;
      }
      if (c.writes.includes(field)) continue;
      const writer = owner.get(field);
      if (writer === undefined) {
        problems.push(`MOD-08: ${c.name} reads "${field}", but no system writes it`);
        continue;
      }
      if (writer === PIPELINE_OWNER || (writer < i && on(writer))) continue;
      if (fields[field].saved) continue;
      const writerName = ownerName(writer);
      problems.push(
        on(writer)
          ? `MOD-08: ${c.name} reads "${field}" before ${writerName} writes it this step`
          : `MOD-07: ${c.name} reads "${field}", which ${writerName} rebuilds every step, but ${writerName} is switched off`,
      );
    }
  });

  return problems;
}

function duplicateEntries<F extends string>(c: SystemContract<F>): string[] {
  const lists: Record<string, readonly (string | number)[]> = {
    reads: c.reads,
    writes: c.writes,
    commands: c.commands,
    consumes: c.consumes,
    emits: c.emits,
    tuning: c.tuning,
    content: c.content,
  };
  const problems: string[] = [];
  for (const [list, entries] of Object.entries(lists)) {
    const seen = new Set<string | number>();
    for (const entry of entries) {
      if (seen.has(entry))
        problems.push(`MOD-01: ${c.name} lists ${String(entry)} twice in ${list}`);
      seen.add(entry);
    }
  }
  return problems;
}

export interface PipelineOptions<S, F extends string> extends PipelineSpec<S, F> {
  /** Live tuning values, handed to every system. */
  readonly tuning: Tuning;
  /** Debug checks: invariants after every system, contract enforcement (MOD-09). */
  readonly checks: boolean;
  readonly invariants: readonly Invariant<S>[];
  /**
   * Whether a system is switched on; read before every step (MOD-07). Only optional systems
   * may be off: a required system reported off makes the pipeline invalid.
   */
  readonly isEnabled?: (name: string) => boolean;
  /**
   * The tuning systems see for a step, from the state: for the game, the live tuning with the
   * crystals' boosts in it (DEC-0127, crystals/boosts.ts). Left out, every step sees `tuning`.
   */
  readonly tuningFor?: (state: S) => Tuning;
}

export interface Pipeline<S> {
  readonly events: EventBuffer;
  /** Names of the systems that currently run, in order. */
  readonly active: readonly string[];
  /** Runs one step: every running system in order, then the tick advances. */
  step(state: S, commands: readonly Command[]): void;
  /** Checks every invariant; throws an InvariantError that blames `after`. */
  checkInvariants(state: S, after: string): void;
}

export function createPipeline<S extends { tick: number }, F extends string>(
  options: PipelineOptions<S, F>,
): Pipeline<S> {
  const { systems, checks, invariants, tuning } = options;
  const isEnabled = options.isEnabled ?? (() => true);
  const events = new EventBuffer();
  const contexts = systems.map(
    (system, i) => new SystemContext(system.contract, i, events, tuning, checks),
  );
  // Required systems are asked too, so switching one off is reported (MOD-07), not ignored.
  const enabled = systems.map(({ contract }) => isEnabled(contract.name));
  let running: number[] = [];
  let active: string[] = [];

  const rebuild = (): void => {
    const problems = validatePipeline(options, enabled);
    if (problems.length > 0) throw new PipelineError(problems);
    running = [];
    for (let i = 0; i < systems.length; i++) if (enabled[i]) running.push(i);
    active = running.map((i) => systems[i]?.contract.name ?? '?');
  };

  /** Picks up systems switched on or off since the last step. Allocates only on a change. */
  const refreshEnabled = (): void => {
    let changed = false;
    for (let i = 0; i < systems.length; i++) {
      const contract = systems[i]?.contract;
      if (!contract) continue;
      const on = isEnabled(contract.name);
      if (on === enabled[i]) continue;
      enabled[i] = on;
      changed = true;
      // A system switched back on starts fresh rather than reading stale events.
      if (on) contexts[i]?.events.skipToEnd();
    }
    if (changed) rebuild();
  };

  const checkInvariants = (state: S, after: string): void => {
    for (const invariant of invariants) {
      const problem = invariant.check(state);
      if (problem !== undefined) throw new InvariantError(after, invariant.id, state.tick, problem);
    }
  };

  rebuild();

  return {
    events,
    get active() {
      return active;
    },
    step(state, commands) {
      refreshEnabled();
      if (checks) checkCommandTicks(commands, state.tick);
      events.beginStep();
      const stepTuning = options.tuningFor ? options.tuningFor(state) : tuning;
      for (let r = 0; r < running.length; r++) {
        const i = running[r] ?? 0;
        const system = systems[i];
        const ctx = contexts[i];
        if (!system || !ctx) continue;
        ctx.prepare(state.tick, commands, stepTuning);
        system.step(state, ctx);
        if (checks) checkInvariants(state, system.contract.name);
      }
      state.tick++;
    },
    checkInvariants,
  };
}

function checkCommandTicks(commands: readonly Command[], tick: number): void {
  for (let i = 0; i < commands.length; i++) {
    const command = commands[i];
    if (command && command.tick !== tick) {
      throw new ContractError(
        `SIM-02: a ${command.t} command for tick ${command.tick} was given to tick ${tick}`,
      );
    }
  }
}

/** One per system, reused every step, so a step allocates nothing (SIM-05). */
class SystemContext implements StepContext {
  tick = 0;
  readonly dt: number;
  readonly commands: Command[] = [];
  readonly events: EventReader;
  private readonly wantedCommands: ReadonlySet<CommandType>;
  private readonly allowedEmits: Uint8Array;

  constructor(
    private readonly contract: SystemContract<string>,
    private readonly index: number,
    private readonly buffer: EventBuffer,
    public tuning: Tuning,
    private readonly checks: boolean,
  ) {
    this.dt = 1 / tuning.sim.hz;
    this.events = new EventReader(buffer, contract.consumes);
    this.wantedCommands = new Set(contract.commands);
    this.allowedEmits = typeTable(contract.emits);
  }

  prepare(tick: number, commands: readonly Command[], tuning: Tuning): void {
    this.tick = tick;
    this.tuning = tuning;
    this.commands.length = 0;
    for (let i = 0; i < commands.length; i++) {
      const command = commands[i];
      if (command && this.wantedCommands.has(command.t)) this.commands.push(command);
    }
    this.events.open();
  }

  emit(type: EventTypeId, sparkId = NO_ID, rockId = NO_ID, value = 0): void {
    if (this.checks && this.allowedEmits[type] !== 1) {
      throw new ContractError(
        `MOD-01: ${this.contract.name} emitted ${eventTypeName(type)}, which its contract doesn't list in emits`,
      );
    }
    this.buffer.push(type, this.tick, sparkId, rockId, value, this.index);
  }
}
