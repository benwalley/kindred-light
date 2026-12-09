import type { SystemContract } from '../system';

/**
 * Spatial hash (simulation.md#spatial-hash): sorts the sparks into grid cells every step, so
 * later systems find neighbours cheaply (spatial-grid.ts). Cells are `flock.separationRadius`
 * wide, the Crowd model's neighbour radius. Planets join the broad phase in PH1.10.
 */
export const spatialHashContract: SystemContract = {
  name: 'spatialHash',
  summary: 'Sorts sparks into grid cells so neighbours are cheap to find',
  reads: ['sparkCount', 'posX', 'posY'],
  writes: ['grid'],
  commands: [],
  consumes: [],
  emits: [],
  tuning: ['flock'],
  content: [],
  optional: false,
};
