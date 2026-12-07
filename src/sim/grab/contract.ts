import type { SystemContract } from '../system';

/**
 * Grab and groups (modularity.md#system-contracts-first-version). PH1.1 holds every spark
 * fully, so each spark's own pull turns toward the latest command at `grab.pullRate`. PH1.2
 * adds `held`, groups and the swappable grab models (`uniform`, then `touch` in PH1.2b).
 */
export const grabContract: SystemContract = {
  name: 'grab',
  summary: "Turns each held spark's own pull toward the latest command (FLK-43)",
  reads: ['sparkCount', 'command'],
  writes: ['gravX', 'gravY'],
  commands: [],
  consumes: [],
  emits: [],
  tuning: ['grab'],
  content: [],
  optional: false,
};
