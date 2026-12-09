import type { SystemContract } from '../system';

/**
 * Steering (modularity.md#system-contracts-first-version, FLK-01): how each spark wants to
 * move, as an acceleration Integrate applies. PH1.7: the leader in Lead takes this step's
 * pushes, keeps its speed between them (no friction, DEC-0040) and is held to its top speed
 * (CTL-14). PH1.8 adds the swappable `follow` model for the selected group (FLK-80), PH1.9
 * going to a point (FLK-81).
 */
export const steeringContract: SystemContract = {
  name: 'steering',
  summary: "Turns pushes, coasting and top speed into each spark's steering (CTL-14)",
  reads: ['sparkCount', 'leader', 'velX', 'velY', 'thrust'],
  writes: ['steerX', 'steerY'],
  commands: [],
  consumes: [],
  emits: [],
  tuning: ['lead'],
  content: [],
  optional: false,
};
