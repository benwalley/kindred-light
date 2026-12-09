import type { SystemContract } from '../system';

/**
 * Integrate (modularity.md#system-contracts-first-version): moves every spark by its
 * acceleration and caps its speed at `flock.maxSpeed`, the limit for any spark. The
 * accelerations are Steering's and Flocking's (PH1.8); Avoidance and rock pull (PH1.10) add
 * theirs through accumulators of their own.
 */
export const integrateContract: SystemContract = {
  name: 'integrate',
  summary: 'Moves sparks by their acceleration, capped at the speed limit',
  reads: ['sparkCount', 'steerX', 'steerY', 'flockX', 'flockY'],
  writes: ['posX', 'posY', 'velX', 'velY'],
  commands: [],
  consumes: [],
  emits: [],
  tuning: ['flock'],
  content: [],
  optional: false,
};
