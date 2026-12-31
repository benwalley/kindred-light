/**
 * Commands: the only way the player changes the simulation (TEC-03). Input gestures become
 * commands outside the sim (app/, input/); each command names the tick it applies to, so a
 * logged list of commands replays a session exactly (SIM-02).
 *
 * The shapes follow docs/technical/simulation.md#commands. Systems name the command types
 * they act on in their contract (MOD-01) and only see those types in their step context.
 *
 * Slow motion, moving the camera and zooming are not commands: they never change what a step
 * does (SIM-04, CTL-08), so the app applies them and the sim never sees them (DEC-0033,
 * DEC-0039). Switching mode is a command (`mode`), because Lead and Send move the leader
 * differently: in Send it brakes to the safe speed (DEC-0043).
 *
 * - `thrust`: a push in Lead. `angle` is in radians, screen convention (0 = right, π/2 =
 *   down); `strength` is 0 to 1 (CTL-14). A push also puts the group you fly (`led`) back in
 *   Lead.
 *   Each push kicks the leader's speed a little at once (DEC-0080). The `cut` command (a tap
 *   turned the engine off, DEC-0069) went with DEC-0080: there is no engine left on to cut.
 * - `brake`: in Lead, a finger held still brakes the leader until it lifts or moves (`on`
 *   false; CTL-21, DEC-0082). Ignored in Send; switching mode ends it.
 * - `send`: group `group` (0 when left out) goes to world point `x`, `y` at the safe speed and
 *   mills there (CTL-15, FLK-81). No group is yours (DEC-0131): a send to the group you fly
 *   takes it out of Lead. Sending several groups at once is one `send` each, in the same tick: they go
 *   to the same point and overlap there (DEC-0072).
 * - `join`: call group `group` to group `into` (DEC-0131; was back to you, UI-003): it goes to
 *   that group's leader at the safe speed and joins it there.
 * - `split`: `count` sparks of group `group` split off as a new group, which goes to world
 *   point `x`, `y` (a clear place beside it, chosen by the app). Never the group's leader
 *   (DEC-0072).
 * - `merge`: groups `groups` become one: the others fly to the biggest and join it there. That
 *   group is named "Merged Vega and Lyra" (DEC-0072; no group is yours to keep its name,
 *   DEC-0131).
 * - `stop`: group `group` stops where it is, its send or call back cancelled (DEC-0072).
 * - `name`, `colour`: rename or recolour group `group` (its info popup, DEC-0072).
 * - `mode`: the player switched (CTL-13). `send` stops the group you were flying where it is
 *   until it is sent; `lead` flies group `group` (DEC-0131; the one you flew last when left
 *   out), which coasts on as it was going.
 *
 * - `debugLight` (debug builds only, PH2.1, DEC-0086): every spark within `radius` px of world
 *   point `x`, `y` gains `amount` light (negative loses it), `falloff` of it less at the edge
 *   (0 the same everywhere, 1 nothing at the edge). The tuning panel's Hit and Heal send it, so
 *   light can be tried on the phone before impacts (PH2.2) and healing (PH2.4) change it.
 * - `debugLeave` (debug builds only, PH2.3, DEC-0093): the `count` sparks of the group you fly
 *   nearest world point `x`, `y` (never its leader) are left behind where they are, as if they had fallen
 *   `group.leaveDistance` behind (FLK-14). The tuning panel's Leave some behind sends it, so the
 *   glint when found (UI-012) can be tried on the phone without flying 1,500 px away.
 * - `debugJump` (debug builds only, PH4.3, DEC-0118): the group you fly moves, as it is, so its
 *   leader is at world point `x`, `y`, at rest. The tuning panel's Jump to a beacon sends it.
 *
 * - `putOn` (PH4.4, DEC-0119, DEC-0122): from the planet card (CTL-23), `count` sparks of group
 *   `group` (never its leader) fly down onto planet `rockId` and join its
 *   ring, as many as it has room for (`home.holds`, by its size, `holdsOf`). Home, the start
 *   planet, or any planet nobody holds (PH5.4, DEC-0152): not a Gloom planet, nor a freed one
 *   whose Held live there. `x`, `y` say where a planet not yet yours is (its middle, from the
 *   app); the sim checks a planet with that ID is there. Replaces OUT-01's old `leave`.
 * - `takeOff` (PH4.4): `count` of planet `rockId`'s sparks come off it into group `into`, if
 *   that group is in use, or else a new group going to world point `x`, `y` (a clear place beside
 *   it, chosen by the app). Replaces OUT-01's old `recall`.
 *
 * - `mine` (PH4.7, DEC-0127): groups `groups` mine the group of glowing rocks `site` (its ID):
 *   each group's sparks but its leader split up `crystals.perRock` to a rock once its leader is
 *   within `crystals.reach` of the rocks. The app sends the groups there too (`send`); in Lead,
 *   the group you fly is already beside them (DEC-0128).
 * - `setCrystal` (PH4.7): the crystal at `index` in your stores is set into planet `rockId`, a
 *   planet you hold (for now only home, once settled), for good.
 * - `debugCrystal` (debug builds only, PH4.7): a crystal of kind `kind` from ring `ring` goes into
 *   your stores, so the planet card's crystal row can be tried on the phone.
 * - `attack` (PH5.4, GLM-10, DEC-0153): from a Gloom planet's card, the brightest `count` sparks
 *   of group `group` attack planet `rockId`, whose middle is at `x`, `y`. With fewer than all of
 *   them, they split off as a new group; the attackers go to stand off the planet on the side
 *   they come from, and the rest, if the group is not there already, go to it too.
 * - `give` (PH5.4, GLM-42): your sparks orbiting freed planet `rockId` (at `x`, `y`) give its Held
 *   `amount` light, the fullest first, each keeping some (`gloom.giveKeep`).
 * - `held` (PH5.4, GLM-41): at freed planet `rockId` (at `x`, `y`), `take` its Held (they go out,
 *   the planet is yours, a third join you on its ring) or `leave` them.
 * - `debugGloom` (debug builds only, PH5.2): the Gloom planet nearest world point `x`, `y`, within
 *   `gloom.debugReach` screens, is left with one shade, so it can be watched filling up again.
 * - `debugSwarm` (debug builds only, PH5.3): the Gloom planet nearest world point `x`, `y`, within
 *   `gloom.debugReach` screens, sends a swarm of `gloom.swarmMax` shades (as many as it holds)
 *   after the group you fly, so a fight can be tried on the phone whenever you like.
 * - `debugRaid` (debug builds only, PH5.5): the planet you hold nearest world point `x`, `y`
 *   draws a raid of `gloom.raidMax` shades from the nearest Gloom planet within
 *   `gloom.debugReach` screens, so the warning and a planet defending itself can be tried.
 *
 * Which groups are selected is view state, not a command: it never changes what a step does,
 * and each command names its groups (DEC-0068, DEC-0072). The how-many card's `count` on `send`
 * and `join` went with DEC-0072: you split first, then send.
 */
export type Command =
  | {
      readonly t: 'thrust';
      readonly tick: number;
      readonly angle: number;
      readonly strength: number;
    }
  | {
      readonly t: 'send';
      readonly tick: number;
      readonly x: number;
      readonly y: number;
      readonly group?: number;
    }
  | { readonly t: 'join'; readonly tick: number; readonly group: number; readonly into: number }
  | { readonly t: 'stop'; readonly tick: number; readonly group: number }
  | {
      readonly t: 'split';
      readonly tick: number;
      readonly group: number;
      readonly count: number;
      readonly x: number;
      readonly y: number;
    }
  | { readonly t: 'merge'; readonly tick: number; readonly groups: readonly number[] }
  | { readonly t: 'name'; readonly tick: number; readonly group: number; readonly name: string }
  | { readonly t: 'colour'; readonly tick: number; readonly group: number; readonly colour: number }
  | { readonly t: 'brake'; readonly tick: number; readonly on: boolean }
  | { readonly t: 'mode'; readonly tick: number; readonly mode: PlayMode; readonly group?: number }
  | {
      readonly t: 'debugLight';
      readonly tick: number;
      readonly x: number;
      readonly y: number;
      readonly radius: number;
      readonly amount: number;
      readonly falloff: number;
    }
  | {
      readonly t: 'debugLeave';
      readonly tick: number;
      readonly x: number;
      readonly y: number;
      readonly count: number;
    }
  | { readonly t: 'debugJump'; readonly tick: number; readonly x: number; readonly y: number }
  | {
      readonly t: 'give';
      readonly tick: number;
      readonly rockId: number;
      readonly x: number;
      readonly y: number;
      readonly amount: number;
    }
  | {
      readonly t: 'attack';
      readonly tick: number;
      readonly rockId: number;
      readonly x: number;
      readonly y: number;
      readonly group: number;
      readonly count: number;
    }
  | {
      readonly t: 'held';
      readonly tick: number;
      readonly rockId: number;
      readonly x: number;
      readonly y: number;
      readonly choice: 'take' | 'leave';
    }
  | {
      readonly t: 'putOn';
      readonly tick: number;
      readonly rockId: number;
      readonly group: number;
      readonly count: number;
      readonly x?: number;
      readonly y?: number;
    }
  | {
      readonly t: 'mine';
      readonly tick: number;
      readonly site: number;
      readonly groups: readonly number[];
    }
  | {
      readonly t: 'setCrystal';
      readonly tick: number;
      readonly index: number;
      readonly rockId: number;
    }
  | {
      readonly t: 'debugCrystal';
      readonly tick: number;
      readonly kind: number;
      readonly ring: number;
    }
  | {
      readonly t: 'debugGloom';
      readonly tick: number;
      readonly x: number;
      readonly y: number;
    }
  | {
      readonly t: 'debugSwarm';
      readonly tick: number;
      readonly x: number;
      readonly y: number;
    }
  | {
      readonly t: 'debugRaid';
      readonly tick: number;
      readonly x: number;
      readonly y: number;
    }
  | {
      readonly t: 'takeOff';
      readonly tick: number;
      readonly rockId: number;
      readonly count: number;
      readonly into: number;
      readonly x: number;
      readonly y: number;
    };

export type CommandType = Command['t'];

/** How you move the flock (DEC-0035): fly it (Lead) or send it with a tap (Send). */
export type PlayMode = 'lead' | 'send';

/** A shared empty command list, so a tick without input allocates nothing. */
export const NO_COMMANDS: readonly Command[] = Object.freeze([]);
