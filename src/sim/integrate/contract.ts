import type { SystemContract } from '../system';

/**
 * Integrate (modularity.md#system-contracts-first-version): moves every spark by its
 * acceleration and caps its speed at `flock.maxSpeed`. In PH1.1 the only acceleration is each
 * spark's own pull; the Forces system (rock pull, PH1.3) and the flocking model (PH1.2) add
 * theirs through accumulators.
 */
export const integrateContract: SystemContract = {
  name: 'integrate',
  summary: 'Moves sparks by their pull, capped at top speed',
  reads: ['sparkCount', 'gravX', 'gravY'],
  writes: ['posX', 'posY', 'velX', 'velY'],
  commands: [],
  consumes: [],
  emits: [],
  tuning: ['flock'],
  content: [],
  optional: false,
};
