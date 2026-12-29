import type { SystemContract } from '../system';

/**
 * Sight (PH4.3, WLD-14 to WLD-17, DEC-0114, DEC-0116, DEC-0118): owns where you have been
 * (`explored`, MOD-02). Every `sight.markEvery` seconds it adds what each of your groups can
 * see, `sight.reach` round its middle and farther for a spread-out group. It never forgets. Home's
 * light is drawn, not marked, as a lit beacon's is (PH4.4, DEC-0122). Optional (MOD-07): without it nothing new is explored
 * and the renderer shows only what is round your groups now.
 */
export const sightContract: SystemContract = {
  name: 'sight',
  summary: 'Remembers where your groups have seen, for good: the dark lifts there (WLD-15)',
  reads: ['tick', 'sparkCount', 'posX', 'posY', 'group', 'groups'],
  writes: ['explored'],
  commands: [],
  consumes: [],
  emits: [],
  tuning: ['sight'],
  content: [],
  optional: true,
};
