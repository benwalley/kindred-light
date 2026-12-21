import { EventType } from '../events';
import type { SystemContract } from '../system';

/**
 * Flocking (modularity.md#system-contracts-first-version, FLK-01): how sparks move round each
 * other, as an acceleration Integrate adds to steering. The rule is the swappable flocking
 * model (`crowd` in PH1.8, `blend` from PH1.11, `drift` for the `orbits` look, DEC-0056); this system keeps the guarantees FLK-20 to
 * FLK-22 around it, and each spark's stream factor, the flock's shape and the kicks from pushes
 * and hits (FLK-32, FLK-34, FLK-36, FLK-60, FLK-65; DEC-0047). It is required: without it
 * sparks would pile onto one point.
 */
export const flockingContract: SystemContract = {
  name: 'flocking',
  summary: 'Moves sparks round each other by the flocking model, within FLK-20 to FLK-22',
  reads: [
    'sparkCount',
    'leader',
    'group',
    'groups',
    'loose',
    'posX',
    'posY',
    'velX',
    'velY',
    'placeAngle',
    'lateral',
    'grid',
    'rocks',
    'rockSlot',
    'seed',
    'thrust',
    'order',
    'plume',
  ],
  writes: [
    'flockX',
    'flockY',
    'heading',
    'turnRate',
    'streamFactor',
    'smoothVelX',
    'smoothVelY',
    'bendRate',
    'density',
    'shape',
  ],
  commands: [],
  consumes: [EventType.Contact],
  emits: [],
  tuning: ['flock', 'rock', 'murmur', 'stream', 'impact', 'lead', 'send', 'orbit', 'drift'],
  content: [],
  optional: false,
};
