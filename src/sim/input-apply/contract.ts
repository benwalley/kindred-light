import { EventType } from '../events';
import type { SystemContract } from '../system';

/**
 * Input apply (modularity.md#system-contracts-first-version): turns this tick's `thrust`
 * commands into the step's pushes, which add up (CTL-14), and says so with a `Thrust` event
 * for each, carrying its strength; `brake` starts or ends braking in Lead (DEC-0082), and
 * switching mode ends it. Groups' orders, the group you fly among them, are the Groups system's
 * (DEC-0131): Input apply only reads which group that is.
 */
export const inputApplyContract: SystemContract = {
  name: 'inputApply',
  summary: "Turns commands into this step's pushes and braking (CTL-08)",
  reads: ['led', 'groups', 'sparkCount'],
  writes: ['thrust', 'braking'],
  commands: ['thrust', 'brake', 'mode'],
  consumes: [],
  emits: [EventType.Thrust],
  tuning: [],
  content: [],
  optional: false,
};
