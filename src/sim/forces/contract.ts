import type { SystemContract } from '../system';

/**
 * Forces (simulation.md#step-order): world forces on each spark's own motion. PH1.10: rock
 * pull (WLD-40 to WLD-42, DEC-0044), on every spark, the leader included. Ring rules and
 * species traits join later.
 */
export const forcesContract: SystemContract = {
  name: 'forces',
  summary: 'Pulls every spark towards nearby planets',
  reads: ['sparkCount', 'posX', 'posY', 'rocks', 'rockSlot'],
  writes: ['forceX', 'forceY'],
  commands: [],
  consumes: [],
  emits: [],
  tuning: ['rock'],
  content: [],
  optional: false,
};
