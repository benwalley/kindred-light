import { EventType } from '../events';
import type { SystemContract } from '../system';

/**
 * Impact (PH2.2, DEC-0089): turns each `Contact` into what the hit does (LGT-01 to LGT-03). It
 * owns no state: a hit past `impact.soft` asks Groups to knock the spark loose (`Scattered`), a
 * hit past `impact.hard` also asks Light for the light it costs (`LightDelta`, MOD-02), and both
 * say so with `Impact`. Optional (MOD-07): without it, planets only bounce sparks, as in PH1.
 */
export const impactContract: SystemContract = {
  name: 'impact',
  summary: 'Turns hits into scattering and light loss (LGT-01 to LGT-03)',
  reads: [],
  writes: [],
  commands: [],
  consumes: [EventType.Contact],
  emits: [EventType.Impact, EventType.Scattered, EventType.LightDelta],
  tuning: ['impact'],
  content: [],
  optional: true,
};
