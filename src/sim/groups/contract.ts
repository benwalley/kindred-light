import { EventType } from '../events';
import type { SystemContract } from '../system';

/**
 * Groups (PH1.12, DEC-0068, DEC-0072): owns which group each spark is in and every group's
 * order, name and colour, and which group you fly (`led`, DEC-0131: no group is yours). `split`
 * makes a new group from some of a group's sparks, led by the one nearest where it goes; `send`
 * and `stop` move or stop any group; `join` calls one to another; `merge` makes several into one;
 * `name` and `colour` restyle one; `mode` flies a group in Lead or stops it for Send, and a
 * `thrust` puts the group you fly back in Lead. A group joining another becomes part of it when
 * it reaches it (FLK-86); groups never merge on their own. PH2.2 (DEC-0089): a spark knocked loose
 * by a hit (`Scattered`) drifts on its momentum for a while before it flies back (DEC-0090), and
 * one that went out (`SparkOut`) is gone. PH2.3 (DEC-0093): a waiting spark taken back into a
 * group is announced with `Gathered`, for the glint when found (UI-012). PH4.4 (DEC-0122): sparks
 * Home puts on a planet or buds (`PutOn`, `Budded`) are out of play (`HELD`); sparks it takes off
 * (`TakeOff`) join the group the `takeOff` command names, or a new one going where it says.
 * PH5.5: sparks it takes off to guard a planet from a raid (`Guarding`) make a new group standing
 * off it on the raid's side.
 */
export const groupsContract: SystemContract = {
  name: 'groups',
  summary: 'Splits, sends, stops, joins, merges, names and flies groups (CTL-16, FLK-86)',
  reads: ['sparkCount', 'seed', 'posX', 'posY', 'lateral', 'crystals', 'light', 'holds'],
  writes: ['group', 'groups', 'loose', 'led'],
  commands: [
    'send',
    'join',
    'split',
    'merge',
    'stop',
    'name',
    'colour',
    'debugLeave',
    'takeOff',
    'mode',
    'thrust',
    'attack',
  ],
  consumes: [
    EventType.Scattered,
    EventType.SparkOut,
    EventType.PutOn,
    EventType.TakeOff,
    EventType.Budded,
    EventType.MineOn,
    EventType.MineOff,
    EventType.Guarding,
  ],
  emits: [EventType.Gathered, EventType.Attacking],
  tuning: ['send', 'field', 'group', 'orbit', 'follow', 'flock', 'gloom'],
  content: ['rings.order', 'rings.toScreens'],
  optional: false,
};
