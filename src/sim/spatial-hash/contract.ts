import type { SystemContract } from '../system';

/**
 * Spatial hash (simulation.md#spatial-hash): sorts the sparks into grid cells every step, so
 * later systems find neighbours cheaply (spatial-grid.ts). Cells are `flock.cellSize` wide
 * (DEC-0047). Planets have their own broad phase, the Field system (PH1.10).
 */
export const spatialHashContract: SystemContract = {
  name: 'spatialHash',
  summary: 'Sorts sparks into grid cells so neighbours are cheap to find',
  reads: ['sparkCount', 'posX', 'posY', 'group'],
  writes: ['grid'],
  commands: [],
  consumes: [],
  emits: [],
  tuning: ['flock'],
  content: [],
  optional: false,
};
