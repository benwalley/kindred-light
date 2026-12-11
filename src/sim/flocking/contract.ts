import type { SystemContract } from '../system';

/**
 * Flocking (modularity.md#system-contracts-first-version, FLK-01): how sparks move round each
 * other, as an acceleration Integrate adds to steering. The rule is the swappable flocking
 * model (`crowd` in PH1.8); this system keeps the guarantees FLK-20 to FLK-22 around it. It is
 * required: without it sparks would pile onto one point. Light waves and the stream, which are
 * optional effects, come with `blend` (PH1.11).
 */
export const flockingContract: SystemContract = {
  name: 'flocking',
  summary: 'Moves sparks round each other by the flocking model, within FLK-20 to FLK-22',
  reads: [
    'sparkCount',
    'leader',
    'posX',
    'posY',
    'velX',
    'velY',
    'placeAngle',
    'lateral',
    'grid',
    'rocks',
  ],
  writes: ['flockX', 'flockY'],
  commands: [],
  consumes: [],
  emits: [],
  tuning: ['flock', 'rock'],
  content: [],
  optional: false,
};
