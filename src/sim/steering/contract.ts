import type { SystemContract } from '../system';

/**
 * Steering (modularity.md#system-contracts-first-version, FLK-01): how each spark wants to
 * move, as an acceleration Integrate applies. The leader in Lead takes this step's pushes,
 * keeps its speed between them (no friction, DEC-0040) and is held to its top speed (CTL-14).
 * Every other spark follows it by the swappable steering model, `follow` (FLK-80, PH1.8).
 * Going to a point (FLK-81) joins in PH1.9.
 */
export const steeringContract: SystemContract = {
  name: 'steering',
  summary: "Turns pushes into the leader's flight and the follow model into everyone else's",
  reads: [
    'sparkCount',
    'leader',
    'posX',
    'posY',
    'velX',
    'velY',
    'placeAngle',
    'placeShare',
    'thrust',
  ],
  writes: ['steerX', 'steerY'],
  commands: [],
  consumes: [],
  emits: [],
  tuning: ['lead', 'follow', 'avoid'],
  content: [],
  optional: false,
};
