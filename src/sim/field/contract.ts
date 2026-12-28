import type { SystemContract } from '../system';

/**
 * Field (PH1.10, DEC-0044): gathers the planets near each patch of sparks each step into its
 * own list in `rocks`, from the world seed (rocks.ts), and says in `rockSlot` which list each
 * spark uses, so later systems look only at planets that can matter to a spark: within reach of
 * its pull, look-ahead or surface this step (DEC-0076, DEC-0077). It is the planets' broad
 * phase. PH4 replaces it with chunks of a generated world (World / chunks).
 */
export const fieldContract: SystemContract = {
  name: 'field',
  summary: 'Gathers the planets near each patch of sparks from the world seed',
  reads: ['seed', 'sparkCount', 'posX', 'posY', 'group'],
  writes: ['rocks', 'rockSlot'],
  commands: [],
  consumes: [],
  emits: [],
  tuning: ['field', 'rock', 'avoid', 'flock'],
  content: ['rings.order', 'rings.toScreens'],
  optional: false,
};
