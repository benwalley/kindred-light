import { EventType } from '../events';
import type { SystemContract } from '../system';

/**
 * Input apply (modularity.md#system-contracts-first-version): turns this tick's `thrust`
 * commands into the step's pushes, which add up (CTL-14), and says so with a `Thrust` event
 * for each, carrying its strength. `send`, `select` and `split` join with PH1.9 and PH1.12.
 */
export const inputApplyContract: SystemContract = {
  name: 'inputApply',
  summary: "Turns thrust commands into this step's pushes (CTL-08, CTL-14)",
  reads: ['leader'],
  writes: ['thrust'],
  commands: ['thrust'],
  consumes: [],
  emits: [EventType.Thrust],
  tuning: [],
  content: [],
  optional: false,
};
