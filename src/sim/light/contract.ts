import type { SystemContract } from '../system';

/**
 * Light (modularity.md#system-contracts-first-version): owns each spark's light, 0 to 100
 * (MOD-02). PH2.1 (DEC-0086): every spark starts full and only the debug `debugLight` command
 * changes it; your spark never drops below `light.youMin` (OQ-30, DEC-0084). `LightDelta`
 * requests from impacts and sparks going out (`SparkOut`) arrive with PH2.2, healing with PH2.4.
 */
export const lightContract: SystemContract = {
  name: 'light',
  summary: "Owns each spark's light: its health, drawn as its size and brightness",
  reads: ['sparkCount', 'leader', 'posX', 'posY'],
  writes: ['light'],
  commands: ['debugLight'],
  consumes: [],
  emits: [],
  tuning: ['light'],
  content: [],
  optional: false,
};
