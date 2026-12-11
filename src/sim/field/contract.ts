import type { SystemContract } from '../system';

/**
 * Field (PH1.10, DEC-0044): gathers the planets near the flock each step into `rocks`, from the
 * world seed (rocks.ts), so later systems look only at planets that can matter: within reach
 * of any spark's pull, look-ahead or surface this step. It is the planets' broad phase. PH4
 * replaces it with chunks of a generated world (World / chunks).
 */
export const fieldContract: SystemContract = {
  name: 'field',
  summary: 'Gathers the planets near the flock from the world seed',
  reads: ['seed', 'sparkCount', 'posX', 'posY'],
  writes: ['rocks'],
  commands: [],
  consumes: [],
  emits: [],
  tuning: ['field', 'rock', 'avoid', 'flock'],
  content: [],
  optional: false,
};
