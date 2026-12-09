import type { SystemContract } from '../system';

/**
 * Integrate (modularity.md#system-contracts-first-version): moves every spark by its
 * acceleration and caps its speed at `flock.maxSpeed`, the limit for any spark. In PH1.7 the
 * only acceleration is Steering's; Avoidance, rock pull (PH1.10) and the flocking model
 * (PH1.8, PH1.11) add theirs through accumulators of their own.
 */
export const integrateContract: SystemContract = {
  name: 'integrate',
  summary: 'Moves sparks by their acceleration, capped at the speed limit',
  reads: ['sparkCount', 'steerX', 'steerY'],
  writes: ['posX', 'posY', 'velX', 'velY'],
  commands: [],
  consumes: [],
  emits: [],
  tuning: ['flock'],
  content: [],
  optional: false,
};
