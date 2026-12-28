import { createRegistry, type ContentEntry } from './registry';

/**
 * The rings outward from home (world.md#rings-outward-from-home, DEC-0107). Rings take turns:
 * odd rings bring a new species to meet, even rings a new monster to fight, exactly one new
 * encounter each (WLD-01); the outermost mixes them. Until its encounter is built, a ring differs
 * from its neighbours only by its planets (PH4.2).
 *
 * Distances are in screens from home, starting guesses for tuning; the world's scale in px is a
 * tuning value (PH4.2), so every ring can be tuned at once.
 */
export type RingEncounter = 'species' | 'monster' | 'mixed';

export interface Ring extends ContentEntry {
  /** 1 is round home; each next ring lies outside the one before. */
  readonly order: number;
  /** Where it starts, in screens from home: where the ring before ends. */
  readonly fromScreens: number;
  /** Where it ends, in screens from home; Infinity for the outermost. */
  readonly toScreens: number;
  /** What kind of new encounter it brings (DEC-0107). */
  readonly encounter: RingEncounter;
  /** The species or monster it brings, once built (PH6, OQ-38, OQ-39); null until then. */
  readonly encounterId: string | null;
  /** Planet kinds its planets are drawn from, by weight (GEN pipeline step 2). */
  readonly planetKinds: Readonly<Record<string, number>>;
  /** Its display name's key in the strings table (CNT-05), or null while it has no name (OQ-01). */
  readonly name: string | null;
}

const PLAIN = { planet: 1 } as const;

export const RINGS = createRegistry<Ring>('rings', [
  {
    id: 'ring1',
    order: 1,
    fromScreens: 0,
    toScreens: 3,
    encounter: 'species',
    encounterId: null,
    planetKinds: PLAIN,
    name: 'ring.hearthfield',
  },
  {
    id: 'ring2',
    order: 2,
    fromScreens: 3,
    toScreens: 8,
    encounter: 'monster',
    encounterId: null,
    planetKinds: PLAIN,
    name: null,
  },
  {
    id: 'ring3',
    order: 3,
    fromScreens: 8,
    toScreens: 15,
    encounter: 'species',
    encounterId: null,
    planetKinds: PLAIN,
    name: null,
  },
  {
    id: 'ring4',
    order: 4,
    fromScreens: 15,
    toScreens: 25,
    encounter: 'monster',
    encounterId: null,
    planetKinds: PLAIN,
    name: null,
  },
  {
    id: 'ring5',
    order: 5,
    fromScreens: 25,
    toScreens: 40,
    encounter: 'species',
    encounterId: null,
    planetKinds: PLAIN,
    name: null,
  },
  {
    id: 'ring6',
    order: 6,
    fromScreens: 40,
    toScreens: 60,
    encounter: 'monster',
    encounterId: null,
    planetKinds: PLAIN,
    name: null,
  },
  {
    id: 'ring7',
    order: 7,
    fromScreens: 60,
    toScreens: Infinity,
    encounter: 'mixed',
    encounterId: null,
    planetKinds: PLAIN,
    name: null,
  },
]);
