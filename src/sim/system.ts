import type { Tuning } from '../config/tuning';
import type { Command, CommandType } from './commands';
import type { EventReader, EventTypeId } from './events';
import type { SimState, StateField } from './state';

/**
 * What a simulation system is and what it promises (MOD-01, DEC-0014).
 *
 * Every system declares what it reads, what it owns, which commands and events it takes in,
 * which events it emits, and which tuning namespaces and content fields it uses. The pipeline
 * checks these declarations when it is built (MOD-08) and, with debug checks on, while it runs:
 * a system only receives the commands and events it declared, and emitting an undeclared event
 * stops the debug build.
 *
 * A system's contract lives next to its code, in `sim/<system>/contract.ts`, and is summarised
 * in docs/technical/modularity.md.
 */
export interface SystemContract<F extends string = StateField> {
  /** Unique camelCase name; also its tuning switch, `systems.<name>.enabled` (MOD-07). */
  readonly name: string;
  /** What it does, in a few words. */
  readonly summary: string;
  /** State it reads. Each must be saved, or written by an earlier system, or its own. */
  readonly reads: readonly F[];
  /** State it owns. No other system may write these (MOD-02). */
  readonly writes: readonly F[];
  /** Command types it acts on. It sees only these. */
  readonly commands: readonly CommandType[];
  /** Event types it reads. It sees only these, each exactly once. */
  readonly consumes: readonly EventTypeId[];
  /** Event types it may emit, including requests to other systems' owners (MOD-02). */
  readonly emits: readonly EventTypeId[];
  /** Tuning namespaces it reads, for example `flock` for `tuning.flock.*` (MOD-11). */
  readonly tuning: readonly string[];
  /** Content fields it reads, for example `species.toughness` (MOD-11, TEC-05). */
  readonly content: readonly string[];
  /** Can be switched off with `systems.<name>.enabled` without breaking the game (MOD-07). */
  readonly optional: boolean;
}

/** What a system gets each step. One object per system, reused every step. */
export interface StepContext {
  /** The tick being simulated. */
  readonly tick: number;
  /** Seconds per step: always 1 / `sim.hz` (SIM-04). */
  readonly dt: number;
  /** Live tuning values (STD-02). Read only the namespaces in the contract. */
  readonly tuning: Tuning;
  /** This tick's commands, filtered to the types in the contract. */
  readonly commands: readonly Command[];
  /** Events of the consumed types since this system's last turn (see events.ts). */
  readonly events: EventReader;
  /** Emits an event. Use NO_ID for a missing spark or rock. */
  emit(type: EventTypeId, sparkId?: number, rockId?: number, value?: number): void;
}

export interface SimSystem<S = SimState, F extends string = StateField> {
  readonly contract: SystemContract<F>;
  step(state: S, ctx: StepContext): void;
}
