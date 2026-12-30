import { EventType } from '../events';
import type { SystemContract } from '../system';

/**
 * Beacons (PH4.3, WLD-10 to WLD-13, DEC-0115, DEC-0118): dead lights placed from the seed, one a
 * square `beacons.spacing` screens wide (sites.ts). It owns each unlit beacon's light and which
 * are lit (MOD-02). While a group's leader is stopped beside an unlit beacon (the group you fly
 * first; DEC-0131), it asks Light to pour that
 * group's light in (`BeaconFeed`, DEC-0132); Light answers with what it gave (`BeaconFed`), which Beacons adds. At
 * `beacons.cost` the beacon is lit for good (`BeaconLit`). Optional (MOD-07): without it no
 * beacon takes light and none is lit; beacons already lit still light and heal.
 */
export const beaconsContract: SystemContract = {
  name: 'beacons',
  summary:
    'Dead beacons placed from the seed: stop a group beside one and its sparks pour their light in (WLD-10)',
  reads: ['seed', 'led', 'groups', 'sparkCount', 'posX', 'posY', 'velX', 'velY'],
  writes: ['beaconFill', 'beaconsLit'],
  commands: [],
  consumes: [EventType.BeaconFed],
  emits: [EventType.BeaconFeed, EventType.BeaconLit],
  tuning: ['beacons', 'field'],
  content: [],
  optional: true,
};
