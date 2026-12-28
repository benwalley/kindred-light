import { createRegistry, type ContentEntry } from './registry';

/**
 * Planet kinds (world.md#planet-kinds, DEC-0107). Rings no longer change how a surface behaves,
 * so a kind says only how a planet looks and whether it heals; its size and pull come from its
 * ring and the tuning (`rock.*`). The sim reads these parameters and never branches on an ID
 * (TEC-05).
 */
export type PlanetLook = 'cool' | 'warm' | 'hearth';

export interface PlanetKind extends ContentEntry {
  /** Its display name's key in the strings table (CNT-05). */
  readonly name: string;
  /** How it is drawn: a cool planet, the warm start planet (UI-003) or a hearth's glow (UI-013). */
  readonly look: PlanetLook;
  /** Whether it heals sparks near it (LGT-10). */
  readonly heals: boolean;
}

export const PLANET_KINDS = createRegistry<PlanetKind>('planetKinds', [
  { id: 'planet', name: 'planetKind.planet', look: 'cool', heals: false },
  { id: 'hearth', name: 'planetKind.hearth', look: 'hearth', heals: true },
  { id: 'home', name: 'planetKind.home', look: 'warm', heals: true },
]);
