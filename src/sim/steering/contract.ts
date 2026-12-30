import type { SystemContract } from '../system';

/**
 * Steering (modularity.md#system-contracts-first-version, FLK-01): how each spark wants to
 * move, as an acceleration Integrate applies. In Lead this step's pushes kick the leader's speed
 * a little at once, and nothing more (DEC-0080); it keeps its speed between them (no friction,
 * DEC-0040), is held to its top speed (CTL-14), brakes while a finger is held still (CTL-21, DEC-0082)
 * and, with no push for a while, a planet's orbit
 * catches it (CTL-20).
 * In Send it goes where it was sent at the safe speed, or stops where it is (CTL-15, FLK-81).
 * Every other spark follows it by the swappable steering model, `follow` (FLK-80, PH1.8) or
 * `orbit` (DEC-0056), picked by `flock.model`. Avoidance takes its share of each spark's agility
 * first (FLK-82, PH1.10). It records the leader's path by distance and the plume's state, and
 * the `orbit` model writes each spark's depth (DEC-0056). Every group has its own leader spark,
 * steered by the group's order, and the model steers its sparks round it (PH1.12, DEC-0068). No
 * group is yours (DEC-0131): the one you fly (`led`, kind `lead`) is the one pushes kick, and the
 * one you fly or flew last has the plume, trail and path.
 */
export const steeringContract: SystemContract = {
  name: 'steering',
  summary: "Turns pushes or Send into the leader's flight, the follow model into everyone else's",
  reads: [
    'sparkCount',
    'led',
    'posX',
    'posY',
    'velX',
    'velY',
    'placeAngle',
    'placeShare',
    'lateral',
    'streamFactor',
    'thrust',
    'braking',
    'avoidX',
    'avoidY',
    'rocks',
    'rockSlot',
    'seed',
    'group',
    'groups',
    'loose',
  ],
  writes: ['steerX', 'steerY', 'orbitFree', 'trail', 'path', 'plume', 'depth'],
  commands: [],
  consumes: [],
  emits: [],
  tuning: ['lead', 'send', 'follow', 'avoid', 'stream', 'orbit', 'flock', 'group'],
  content: [],
  optional: false,
};
