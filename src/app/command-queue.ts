import type { Command } from '../sim';

/** A command before it knows which tick it applies to. */
export type PendingCommand = Command extends infer C
  ? C extends Command
    ? Omit<C, 'tick'>
    : never
  : never;

/**
 * Commands waiting for the next simulation step (TEC-03, CTL-08). Gestures push commands as
 * they happen; the loop's next step takes them all, stamped with that step's tick, so a
 * command always applies at the very next step (CTL-05) and a logged list replays exactly
 * (SIM-02, PH1.13).
 */
export class CommandQueue {
  private readonly pending: PendingCommand[] = [];
  private readonly ready: Command[] = [];

  push(command: PendingCommand): void {
    this.pending.push(command);
  }

  get size(): number {
    return this.pending.length;
  }

  /**
   * The waiting commands for `tick`, in the order they were pushed, and empties the queue.
   * The returned list is reused: read it before the next call.
   */
  take(tick: number): readonly Command[] {
    this.ready.length = 0;
    for (const command of this.pending) this.ready.push({ ...command, tick } as Command);
    this.pending.length = 0;
    return this.ready;
  }
}
