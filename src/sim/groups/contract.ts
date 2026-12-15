import type { SystemContract } from '../system';

/**
 * Groups (PH1.12, DEC-0068, DEC-0072): owns which group each spark is in and every group's
 * order, name and colour. `split` makes a new group from some of a group's sparks, led by the
 * one nearest where it goes; `send` and `stop` move or stop a group you sent; `join` calls one
 * back to you; `merge` makes several into one; `name` and `colour` restyle one. A group joining
 * another becomes part of it when it reaches it (FLK-86); groups never merge on their own.
 * Your own group's `send` and `stop` stay Input apply's.
 */
export const groupsContract: SystemContract = {
  name: 'groups',
  summary: 'Splits, sends, stops, calls back, merges and names groups (CTL-16, FLK-86)',
  reads: ['sparkCount', 'leader', 'seed', 'posX', 'posY', 'lateral'],
  writes: ['group', 'groups'],
  commands: ['send', 'join', 'split', 'merge', 'stop', 'name', 'colour'],
  consumes: [],
  emits: [],
  tuning: ['send', 'field', 'group', 'orbit', 'follow', 'flock'],
  content: [],
  optional: false,
};
