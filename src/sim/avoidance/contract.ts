import type { SystemContract } from '../system';

/**
 * Avoidance (PH1.10, FLK-82, DEC-0044): each spark looks ahead along its path and turns away
 * from planets, by the swappable avoidance model (`lookAhead`), no harder than its agility.
 * Steering then gets what agility is left. The leader avoids only in Send: in Lead you fly it
 * yourself (UI-003). Above the safe speed avoidance can fail (FLK-83).
 */
export const avoidanceContract: SystemContract = {
  name: 'avoidance',
  summary: 'Turns sparks away from planets ahead, within their agility',
  reads: ['sparkCount', 'leader', 'posX', 'posY', 'velX', 'velY', 'rocks', 'rockSlot', 'order'],
  writes: ['avoidX', 'avoidY'],
  commands: [],
  consumes: [],
  emits: [],
  tuning: ['avoid'],
  content: [],
  optional: false,
};
