import { EventType } from '../events';
import type { SystemContract } from '../system';

/**
 * Input apply (modularity.md#system-contracts-first-version): turns this tick's `setGravity`
 * and `float` commands into the gravity they ask for, with the grab point and reach, and says
 * so with `GravityChanged`. The last command of a tick wins.
 */
export const inputApplyContract: SystemContract = {
  name: 'inputApply',
  summary: 'Turns gravity and float commands into the command gravity (CTL-03, CTL-08)',
  reads: [],
  writes: ['command'],
  commands: ['setGravity', 'float'],
  consumes: [],
  emits: [EventType.GravityChanged],
  tuning: ['gravity'],
  content: [],
  optional: false,
};
