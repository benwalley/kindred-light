import { EventType } from '../events';
import type { SystemContract } from '../system';

/**
 * Home (PH4.4, WLD-20, OUT-02, DEC-0119, DEC-0121, DEC-0122): your first planet, the start planet
 * (`field.startPlanet*`). It owns `home`, whether it is settled and the sparks on it, and
 * `sparkCount`, as the one system that adds sparks.
 *
 * The planet card's `putOn` sends sparks of a group flying down to it (`PutOn`: Groups takes them
 * out of play as `HELD`); each joins its ring as it lands (`Landed`). Once `home.need` are on it
 * the gold settling ring closes over `home.settleTime` and it is home (`HomeSettled`). Home buds a
 * spark every `home.every` seconds while it has room (`Budded`), in the place of one that went out
 * or in the spark arrays' spare room. `takeOff` lifts sparks off its ring (`TakeOff`: Groups puts
 * them in a group, Integrate sets them off from the ring) and asks Light to fill them (sparks
 * resting at home come off full, `LightDelta`).
 *
 * Optional (MOD-07): without it no planet takes sparks or makes them.
 */
export const homeContract: SystemContract = {
  name: 'home',
  summary:
    'Your first planet: put sparks on it to settle it, then it makes sparks (WLD-20, OUT-02)',
  reads: ['tick', 'seed', 'leader', 'posX', 'posY', 'group', 'groups', 'light'],
  writes: ['home', 'sparkCount'],
  commands: ['putOn', 'takeOff'],
  consumes: [],
  emits: [
    EventType.PutOn,
    EventType.TakeOff,
    EventType.Landed,
    EventType.Budded,
    EventType.HomeSettled,
    EventType.LightDelta,
  ],
  tuning: ['home', 'field'],
  content: [],
  optional: true,
};
