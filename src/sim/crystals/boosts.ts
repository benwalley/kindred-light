import type { Tuning } from '../../config/tuning';
import { START_PLANET_ID } from '../rocks';
import { CrystalKind, type Boosts, type Crystal, type SetCrystal } from '../state';

/**
 * What crystals give (PH4.7, PRG-09, DEC-0127). A ring 1 Speed, Toughness, Sight or Light crystal
 * adds `crystals.first` % to its value; a Holds more crystal `crystals.holdsFirst` sparks to its
 * planet's limit; a Makes faster crystal `crystals.budsFirst` % to how fast it buds. Each ring out
 * gives `crystals.farther` times more, with no ceiling by design: the enemies farther out are
 * stronger too. Crystals of a kind add up.
 */

/** What crystal `c` gives: a share (0.05 is 5%), or for Holds more a number of sparks. */
export function crystalGives(c: Crystal, crystals: Tuning['crystals']): number {
  const more = Math.max(1, crystals.farther) ** Math.max(0, c.ring - 1);
  if (c.kind === CrystalKind.holds) return Math.round(Math.max(0, crystals.holdsFirst) * more);
  if (c.kind === CrystalKind.buds) return (Math.max(0, crystals.budsFirst) / 100) * more;
  return (Math.max(0, crystals.first) / 100) * more;
}

/**
 * Adds up what the crystals set give, into `out`. Swarm crystals count wherever they are set;
 * planet crystals count for home, the one planet you hold for now (OUT-16).
 */
export function sumBoosts(
  set: readonly SetCrystal[],
  crystals: Tuning['crystals'],
  out: Boosts,
): Boosts {
  out.speed = 0;
  out.tough = 0;
  out.sight = 0;
  out.light = 0;
  out.holds = 0;
  out.buds = 0;
  for (const c of set) {
    const v = crystalGives(c, crystals);
    if (c.kind === CrystalKind.speed) out.speed += v;
    else if (c.kind === CrystalKind.tough) out.tough += v;
    else if (c.kind === CrystalKind.sight) out.sight += v;
    else if (c.kind === CrystalKind.light) out.light += v;
    else if (c.planet === START_PLANET_ID && c.kind === CrystalKind.holds) out.holds += v;
    else if (c.planet === START_PLANET_ID && c.kind === CrystalKind.buds) out.buds += v;
  }
  return out;
}

/** Whether boosts `b` change nothing. */
export function noBoost(b: Boosts): boolean {
  return (
    b.speed === 0 &&
    b.tough === 0 &&
    b.sight === 0 &&
    b.light === 0 &&
    b.holds === 0 &&
    b.buds === 0
  );
}

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

/**
 * The tuning every system sees, with the crystals' boosts in it (DEC-0127): Speed raises
 * `lead.topSpeed` and `lead.kick` (so the swipes to top speed stay the same); Toughness raises
 * `send.safeSpeed` and the hits that cost light, `impact.soft` and `impact.hard`; Sight raises
 * `sight.reach`; Light raises `light.limit`, so every spark holds more (DEC-0132; until then it
 * made each hit take less light, as if every spark held more); Holds more adds to `home.holds`; Makes faster shortens `home.every`.
 *
 * With nothing set it is the live tuning itself. Otherwise it is one view, made once and refreshed
 * from the live tuning each call, so tuning changed on the panel still shows at once and a step
 * allocates nothing (SIM-05). The renderer and app see the same through `getTuning`.
 */
export class BoostedTuning {
  private base: Tuning | undefined;
  private keys: readonly string[] = [];
  private view: Mutable<Tuning> | undefined;
  private lead: Mutable<Tuning['lead']> | undefined;
  private send: Mutable<Tuning['send']> | undefined;
  private impact: Mutable<Tuning['impact']> | undefined;
  private sight: Mutable<Tuning['sight']> | undefined;
  private light: Mutable<Tuning['light']> | undefined;
  private home: Mutable<Tuning['home']> | undefined;

  get(tuning: Tuning, b: Boosts): Tuning {
    if (noBoost(b)) return tuning;
    if (this.base !== tuning || !this.view) {
      this.base = tuning;
      this.keys = Object.keys(tuning);
      this.lead = { ...tuning.lead };
      this.send = { ...tuning.send };
      this.impact = { ...tuning.impact };
      this.sight = { ...tuning.sight };
      this.light = { ...tuning.light };
      this.home = { ...tuning.home };
      this.view = { ...tuning } as Mutable<Tuning>;
    }
    const view = this.view as unknown as Record<string, unknown>;
    for (const key of this.keys) {
      view[key] = (tuning as unknown as Record<string, unknown>)[key];
    }
    const lead = Object.assign(this.lead as Mutable<Tuning['lead']>, tuning.lead);
    const send = Object.assign(this.send as Mutable<Tuning['send']>, tuning.send);
    const impact = Object.assign(this.impact as Mutable<Tuning['impact']>, tuning.impact);
    const sight = Object.assign(this.sight as Mutable<Tuning['sight']>, tuning.sight);
    const light = Object.assign(this.light as Mutable<Tuning['light']>, tuning.light);
    const home = Object.assign(this.home as Mutable<Tuning['home']>, tuning.home);
    lead.topSpeed *= 1 + b.speed;
    lead.kick *= 1 + b.speed;
    send.safeSpeed *= 1 + b.tough;
    impact.soft *= 1 + b.tough;
    impact.hard *= 1 + b.tough;
    light.limit *= 1 + b.light;
    sight.reach *= 1 + b.sight;
    home.holds += b.holds;
    home.every /= 1 + b.buds;
    view['lead'] = lead;
    view['send'] = send;
    view['impact'] = impact;
    view['sight'] = sight;
    view['light'] = light;
    view['home'] = home;
    return this.view as Tuning;
  }
}
