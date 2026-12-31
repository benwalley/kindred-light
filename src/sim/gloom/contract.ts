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
 * out. PH5.4: a group attacking a Gloom planet (`Attacking`, from Groups) brings its shades out
 * as defenders in a short line facing them (GLM-44); with its last shade gone it is freed
 * (`GloomFreed`, GLM-33), and its Held, if any, are taken, left or given light from its card
 * (`held`, `give`; held.ts, GLM-41, GLM-42), the light given asked of Light too (`HeldGiven` for
 * the motes). PH5.5: it comes for your planets (raids.ts, GLM-37): a raid sets out slowly, warns
 * you as it enters the planet's light (`RaidWarned`), comes faster, fights the planet's guards
 * and your groups there, and with nothing left to defend it takes it (`PlanetTaken`, then Home
 * lets it go and Crystals loses its crystals); it also takes empty planets near you (GLM-31). It
 * reads Home's planets to know which are yours and whether sparks are still on them.
 *
 * `debugGloom` leaves the Gloom planet nearest a point with one shade, so filling up again can be
 * watched on the phone; `debugSwarm` sends a swarm from it after the group you fly; `debugRaid`
 * sends a raid at the planet you hold nearest the point.
 *
 * Optional (MOD-07): without it the Gloom holds no planet and nothing fights.
 */
export const gloomContract: SystemContract = {
  name: 'gloom',
  summary:
    'Gloom planets from the seed making shades (GLM-30); swarms that hunt your groups (GLM-35); the fight (LGT-33); raids that take planets (GLM-31, GLM-37)',
  reads: [
    'tick',
    'seed',
    'sparkCount',
    'posX',
    'posY',
    'group',
    'groups',
    'light',
    'led',
    'grid',
    'home',
    'holds',
  ],
  writes: ['gloom'],
  commands: ['debugGloom', 'debugSwarm', 'debugRaid', 'held', 'give'],
  consumes: [EventType.Attacking],
  emits: [
    EventType.LightDelta,
    EventType.SwarmSent,
    EventType.ShadeOut,
    EventType.GloomFreed,
    EventType.HeldGiven,
    EventType.RaidSent,
    EventType.RaidWarned,
    EventType.RaidOver,
    EventType.PlanetTaken,
  ],
  tuning: ['gloom', 'field', 'sim'],
  content: [],
  optional: true,
};
