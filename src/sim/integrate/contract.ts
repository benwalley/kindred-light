import { EventType } from '../events';
import type { SystemContract } from '../system';

/**
 * Integrate (modularity.md#system-contracts-first-version): moves every spark by its
 * acceleration (Steering's, Avoidance's, the planets' pull and Flocking's), caps its speed at
 * `flock.maxSpeed`, the limit for any spark, and keeps it out of planets: a spark that reaches
 * a surface is put back on it and bounces (PH1.10, DEC-0044). Integrate owns velocity, so the
 * bounce is its to make (MOD-02); each touch is told with a `Contact` event (spark, planet,
 * speed into the surface) for the Impact model (PH2.2) and the hit flashes. The debug
 * `debugJump` command moves your group to a point (PH4.3). PH4.4 (DEC-0122): a spark Home takes
 * off a planet (`TakeOff`) sets off from its place on the planet's ring, and one back from mining
 * (`MineOff`, PH4.7) from just outside its glowing rock.
 */
export const integrateContract: SystemContract = {
  name: 'integrate',
  summary: 'Moves sparks by their acceleration, capped, and bounces them off planets',
  reads: [
    'sparkCount',
    'steerX',
    'steerY',
    'avoidX',
    'avoidY',
    'forceX',
    'forceY',
    'flockX',
    'flockY',
    'rocks',
    'rockSlot',
    'holds',
    'group',
    'led',
    'groups',
    'seed',
  ],
  writes: ['posX', 'posY', 'velX', 'velY'],
  commands: ['debugJump'],
  consumes: [EventType.TakeOff, EventType.MineOff],
  emits: [EventType.Contact],
  tuning: ['flock', 'rock', 'field', 'home', 'crystals'],
  content: [],
  optional: false,
};
