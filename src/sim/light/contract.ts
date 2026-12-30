import { EventType } from '../events';
import type { SystemContract } from '../system';

/**
 * Light (modularity.md#system-contracts-first-version): owns each spark's light, 0 up to the
 * limit (MOD-02, DEC-0132). PH2.1 (DEC-0086): every spark starts full, and the debug
 * `debugLight` command changes it. Any spark can go out, a group's leader too (DEC-0131). PH2.2
 * (DEC-0089): it applies Impact's `LightDelta` requests, and a spark whose light reaches 0 goes
 * out (`SparkOut`); sparks already gone are left alone. PH2.4 (DEC-0095): Healing's `LightDelta`
 * requests heal sparks the same way. PH2.5 (DEC-0098), since DEC-0132: the light of each mote
 * Motes gathered (`MoteTaken`, LGT-13) spreads over every spark, the emptiest first, up to the
 * limit; there is no pool. PH4.3 (DEC-0118), since DEC-0132: Beacons' `BeaconFeed` requests take
 * light from the feeding group's sparks, each keeping `light.keep` of the limit (LGT-15);
 * `BeaconFed` says what went to the beacon.
 */
export const lightContract: SystemContract = {
  name: 'light',
  summary: "Owns each spark's light: its health, drawn as its size and brightness",
  reads: ['tick', 'sparkCount', 'posX', 'posY', 'group'],
  writes: ['light'],
  commands: ['debugLight'],
  consumes: [EventType.LightDelta, EventType.MoteTaken, EventType.BeaconFeed],
  emits: [EventType.SparkOut, EventType.BeaconFed],
  tuning: ['light'],
  content: [],
  optional: false,
};
