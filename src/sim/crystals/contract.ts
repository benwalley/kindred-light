import { EventType } from '../events';
import type { SystemContract } from '../system';

/**
 * Crystals (PH4.7, PRG-09, OUT-16, DEC-0127, DEC-0128, mockup UI-021): glowing rocks placed from
 * the seed in groups (sites.ts), mined for the crystals some hold, kept in your stores and set into
 * planets for good. It owns `crystals`: the rocks mined, the groups of rocks being mined and their
 * miners, your stores, the crystals set and what they give (MOD-02).
 *
 * A `mine` command names a group of rocks and the groups that go; once a group's leader is within
 * `crystals.reach` of the rocks, its other sparks leave it to mine (`MineOn`: Groups holds them,
 * `HELD`), `crystals.perRock` to a rock, spares spread over them. A rock mined out (`RockMined`)
 * puts its crystal, if it held one, in your stores, and its miners move on to the next. When the
 * group of rocks is mined out they go back to their groups (`MineOff`; Integrate sets them off
 * from the rocks). `setCrystal` sets a crystal from your stores into a planet you hold
 * (`CrystalSet`); what the crystals set give is worked out then (`boosts`), and every system sees
 * it in its tuning (boosts.ts).
 *
 * Optional (MOD-07): without it no rock is mined and no crystal set; those already set still give.
 */
export const crystalsContract: SystemContract = {
  name: 'crystals',
  summary: 'Glowing rocks mined for crystals, kept in your stores and set into planets (PRG-09)',
  reads: ['tick', 'seed', 'sparkCount', 'posX', 'posY', 'group', 'groups', 'home'],
  writes: ['crystals'],
  commands: ['mine', 'setCrystal', 'debugCrystal'],
  consumes: [EventType.PlanetTaken],
  emits: [EventType.MineOn, EventType.MineOff, EventType.RockMined, EventType.CrystalSet],
  tuning: ['crystals', 'field'],
  content: [],
  optional: true,
};
