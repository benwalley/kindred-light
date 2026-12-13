import type { SystemContract } from '../system';

/**
 * Groups (PH1.12, DEC-0066 to DEC-0068): owns which group each spark is in and the groups you
 * sent. A `send` with a count splits that many sparks off a group as a new group, led by the
 * one nearest where it goes; a `send` naming a sent group moves it; `join` calls a group back
 * to you. A sent group that arrives near a resting one (or near you) joins it, and a group
 * called back joins yours when it reaches you (FLK-86). Your whole group's `send` stays Input
 * apply's.
 */
export const groupsContract: SystemContract = {
  name: 'groups',
  summary: 'Splits, sends, calls back and merges groups (CTL-16, FLK-86)',
  reads: ['sparkCount', 'leader', 'seed', 'posX', 'posY', 'lateral', 'order'],
  writes: ['group', 'groups'],
  commands: ['send', 'join'],
  consumes: [],
  emits: [],
  tuning: ['send', 'field', 'group', 'orbit'],
  content: [],
  optional: false,
};
