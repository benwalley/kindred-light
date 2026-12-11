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
 *   down); `strength` is 0 to 1 (CTL-14). A push also puts the group back in Lead.
 * - `send`: go to world point `x`, `y` at the safe speed and mill there (CTL-15, FLK-81).
 * - `mode`: the player switched (CTL-13). `send` stops the group where it is until it is sent;
 *   `lead` lets it coast on as it was going.
 *
 * `select` and `split` arrive with PH1.12.
 */
export type Command =
  | {
      readonly t: 'thrust';
      readonly tick: number;
      readonly angle: number;
      readonly strength: number;
    }
  | { readonly t: 'send'; readonly tick: number; readonly x: number; readonly y: number }
  | { readonly t: 'mode'; readonly tick: number; readonly mode: PlayMode }
  | { readonly t: 'give'; readonly tick: number; readonly rockId: number; readonly amount: number }
  | { readonly t: 'attack'; readonly tick: number; readonly rockId: number }
  | {
      readonly t: 'leave' | 'recall';
      readonly tick: number;
      readonly rockId: number;
      readonly count: number;
    };

export type CommandType = Command['t'];

/** How you move the flock (DEC-0035): fly it (Lead) or send it with a tap (Send). */
export type PlayMode = 'lead' | 'send';

/** A shared empty command list, so a tick without input allocates nothing. */
export const NO_COMMANDS: readonly Command[] = Object.freeze([]);
