import { EventType } from '../events';
import type { SystemContract } from '../system';

/**
 * Input apply (modularity.md#system-contracts-first-version): turns this tick's `thrust`
 * commands into the step's pushes, which add up (CTL-14), and says so with a `Thrust` event
 * for each, carrying its strength; `brake` starts or ends braking in Lead (DEC-0082). `send` and `mode` set the group's order (CTL-13, CTL-15,
 * DEC-0043); a send to a planet stops beside it (DEC-0044). Only a `send` or `stop` of your
 * own group is its own: one naming another group is the Groups system's (PH1.12, DEC-0072).
 */
export const inputApplyContract: SystemContract = {
  name: 'inputApply',
  summary: "Turns commands into this step's pushes and the group's order (CTL-08)",
  reads: ['leader', 'seed'],
  writes: ['thrust', 'order', 'braking'],
  commands: ['thrust', 'brake', 'send', 'stop', 'mode'],
  consumes: [],
  emits: [EventType.Thrust],
  tuning: ['send', 'field'],
  content: ['rings.order', 'rings.toScreens'],
  optional: false,
};
