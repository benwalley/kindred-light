import { EventType } from '../events';
import type { SystemContract } from '../system';

/**
 * Healing (PH2.4, DEC-0095): heals sparks by where they are (LGT-10). It owns no state: it asks
 * Light for the light each healing spark gains (`LightDelta`, MOD-02). PH4.3: lit beacons'
 * light heals too (WLD-11). Optional (MOD-07): without it nothing heals, as before PH2.4.
 */
export const healingContract: SystemContract = {
  name: 'healing',
  summary: 'Heals sparks in the lit zone, at the hearth and in lit beacons’ light (LGT-10)',
  reads: ['tick', 'seed', 'sparkCount', 'posX', 'posY', 'group', 'light', 'beaconsLit'],
  writes: [],
  commands: [],
  consumes: [],
  emits: [EventType.LightDelta],
  tuning: ['heal', 'field', 'beacons'],
  content: [],
  optional: true,
};
