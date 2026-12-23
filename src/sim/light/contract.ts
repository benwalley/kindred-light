import { EventType } from '../events';
import type { SystemContract } from '../system';

/**
 * Light (modularity.md#system-contracts-first-version): owns each spark's light, 0 to 100
 * (MOD-02). PH2.1 (DEC-0086): every spark starts full and only the debug `debugLight` command
 * changes it; your spark never drops below `light.youMin` (OQ-30, DEC-0084). PH2.2 (DEC-0089):
 * it applies Impact's `LightDelta` requests, and a spark whose light reaches 0 goes out
 * (`SparkOut`); sparks already gone are left alone. PH2.4 (DEC-0095): Healing's `LightDelta`
 * requests heal sparks the same way. PH2.5 (DEC-0098): it owns the pool of gathered light,
 * adds each mote Motes gathered (`MoteTaken`, LGT-13) and spends it on hurt sparks as the
 * spending model `motes.spend` says (LGT-15).
 */
export const lightContract: SystemContract = {
  name: 'light',
  summary: "Owns each spark's light: its health, drawn as its size and brightness",
  reads: ['tick', 'sparkCount', 'leader', 'posX', 'posY', 'group'],
  writes: ['light', 'pool'],
  commands: ['debugLight'],
  consumes: [EventType.LightDelta, EventType.MoteTaken],
  emits: [EventType.SparkOut],
  tuning: ['light', 'motes'],
  content: [],
  optional: false,
};
