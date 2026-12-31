import { EventType } from '../events';
import type { SystemContract } from '../system';

/**
 * Home (PH4.4, WLD-20, OUT-02, DEC-0119, DEC-0121, DEC-0122): your first planet, the start planet
 * (`field.startPlanet*`), and from PH5.4 every other planet you hold (DEC-0152). It owns `home`
 * and `holds`, whether each is settled and the sparks on it, and `sparkCount`, as the one system
 * that adds sparks. It reads `gloom` so it never settles a planet the Gloom or its Held hold, and
 * a freed planet whose Held you take (`held` `take`) becomes yours with a third of them.
 *
 * The planet card's `putOn` sends sparks of a group flying down to it (`PutOn`: Groups takes them
 * out of play as `HELD`); each joins its ring as it lands (`Landed`). Once `home.need` are on it
 * the gold settling ring closes over `home.settleTime` and it is home (`HomeSettled`). Home buds a
 * spark every `home.every` seconds while it has room (`Budded`), in the place of one that went out
 * or in the spark arrays' spare room. `takeOff` lifts sparks off its ring (`TakeOff`: Groups puts
 * them in a group, Integrate sets them off from the ring) and asks Light to fill them (sparks
 * resting at home come off full, `LightDelta`).
 *
 * PH5.5 (GLM-37, GLM-44): with a raid at a planet you hold (the Gloom's `near`), its ring's sparks
 * come off and out to guard it (`TakeOff`, then `Guarding`), and it makes no sparks; with the
 * raid over, the guards still near fly back down. A planet the Gloom took (`PlanetTaken`) is let
 * go: home is empty again, another planet is no longer kept; and nothing goes on it while it is
 * the Gloom's.
 *
 * Optional (MOD-07): without it no planet takes sparks or makes them.
 */
export const homeContract: SystemContract = {
  name: 'home',
  summary:
    'Your first planet: put sparks on it to settle it, then it makes sparks (WLD-20, OUT-02)',
  reads: ['tick', 'seed', 'posX', 'posY', 'group', 'groups', 'light', 'gloom'],
  writes: ['home', 'holds', 'sparkCount'],
  commands: ['putOn', 'takeOff', 'held'],
  consumes: [EventType.PlanetTaken],
  emits: [
    EventType.PutOn,
    EventType.TakeOff,
    EventType.Landed,
    EventType.Budded,
    EventType.HomeSettled,
    EventType.LightDelta,
    EventType.Guarding,
  ],
  tuning: ['home', 'field', 'light', 'gloom'],
  content: [],
  optional: true,
};
