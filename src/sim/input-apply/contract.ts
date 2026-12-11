import { EventType } from '../events';
import type { SystemContract } from '../system';

/**
 * Input apply (modularity.md#system-contracts-first-version): turns this tick's `thrust`
 * commands into the step's pushes, which add up (CTL-14), and says so with a `Thrust` event
 * for each, carrying its strength. `send` and `mode` set the group's order (CTL-13, CTL-15,
 * DEC-0043). `select` and `split` join with PH1.12.
 */
export const inputApplyContract: SystemContract = {
  name: 'inputApply',
  summary: "Turns commands into this step's pushes and the group's order (CTL-08)",
  reads: ['leader'],
  writes: ['thrust', 'order'],
  commands: ['thrust', 'send', 'mode'],
  consumes: [],
  emits: [EventType.Thrust],
  tuning: [],
  content: [],
  optional: false,
};
