import { EventType } from '../events';
import type { SystemContract } from '../system';

/**
 * Light (modularity.md#system-contracts-first-version): owns each spark's light, 0 to 100
 * (MOD-02). PH2.1 (DEC-0086): every spark starts full and only the debug `debugLight` command
 * changes it; your spark never drops below `light.youMin` (OQ-30, DEC-0084). PH2.2 (DEC-0089):
 * it applies Impact's `LightDelta` requests, and a spark whose light reaches 0 goes out
 * (`SparkOut`); sparks already gone are left alone. PH2.4 (DEC-0095): Healing's `LightDelta`
 * requests heal sparks the same way.
 */
export const lightContract: SystemContract = {
  name: 'light',
  summary: "Owns each spark's light: its health, drawn as its size and brightness",
  reads: ['sparkCount', 'leader', 'posX', 'posY', 'group'],
  writes: ['light'],
  commands: ['debugLight'],
  consumes: [EventType.LightDelta],
  emits: [EventType.SparkOut],
  tuning: ['light'],
  content: [],
  optional: false,
};
