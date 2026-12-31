import { EventType } from '../events';
import type { SystemContract } from '../system';

/**
 * The Gloom (PH5.2, PH5.3; GLM-30, GLM-35, LGT-30 to LGT-33, DEC-0110, DEC-0134): the only enemy,
 * holding planets from the seed (sites.ts). It owns `gloom`: the Gloom planets whose shades have
 * changed, each with when; the swarms out and their shades; how long each group has stayed in one
 * place; and this step's duels. A Gloom planet below its limit makes a shade every
 * `gloom.refill` seconds of play, worked out when asked (sites.ts `shadesAt`).
 *
 * PH5.3: small swarms leave Gloom planets near your groups and hunt them, more the longer a
 * group stays in one place (swarms.ts, GLM-35); sparks and shades lock within reach and drain
 * each other's light, both ways (fight.ts, LGT-33). It reads where the sparks are, their groups
 * and light, and the spatial hash to find sparks near a shade; a spark's loss is asked of Light
 * (`LightDelta`, MOD-02). It emits `SwarmSent` as a swarm leaves and `ShadeOut` as a shade goes
 * out. Attacking a Gloom planet (PH5.4) and its coming for your planets (PH5.5) will grow this.
 *
 * `debugGloom` leaves the Gloom planet nearest a point with one shade, so filling up again can be
 * watched on the phone; `debugSwarm` sends a swarm from it after the group you fly.
 *
 * Optional (MOD-07): without it the Gloom holds no planet and nothing fights.
 */
export const gloomContract: SystemContract = {
  name: 'gloom',
  summary:
    'Gloom planets from the seed making shades (GLM-30); swarms that hunt your groups (GLM-35); the fight (LGT-33)',
  reads: ['tick', 'seed', 'sparkCount', 'posX', 'posY', 'group', 'groups', 'light', 'led', 'grid'],
  writes: ['gloom'],
  commands: ['debugGloom', 'debugSwarm'],
  consumes: [],
  emits: [EventType.LightDelta, EventType.SwarmSent, EventType.ShadeOut],
  tuning: ['gloom', 'field', 'sim'],
  content: [],
  optional: true,
};
