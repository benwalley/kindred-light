import { EventType } from '../events';
import type { SystemContract } from '../system';

/**
 * Motes (PH2.5, LGT-13, DEC-0098): loose light motes lie in the dark, placed from the seed
 * (field.ts); a spark of yours passing within `motes.reach` of one gathers it. It owns which
 * motes are gone and asks Light to spread each one's light over the sparks (`MoteTaken`, MOD-02,
 * DEC-0132). Optional (MOD-07): without it nothing is gathered.
 */
export const motesContract: SystemContract = {
  name: 'motes',
  summary: 'Places loose light motes from the seed; sparks passing close gather them (LGT-13)',
  reads: ['tick', 'seed', 'sparkCount', 'posX', 'posY', 'group', 'grid'],
  writes: ['motesTaken'],
  commands: [],
  consumes: [],
  emits: [EventType.MoteTaken],
  tuning: ['motes', 'field'],
  content: ['rings.order', 'rings.toScreens'],
  optional: true,
};
