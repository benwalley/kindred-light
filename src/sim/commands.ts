/**
 * Commands: the only way the player changes the simulation (TEC-03). Input gestures become
 * commands outside the sim (app/, input/); each command names the tick it applies to, so a
 * logged list of commands replays a session exactly (SIM-02).
 *
 * The shapes follow docs/technical/simulation.md#commands. Systems name the command types
 * they act on in their contract (MOD-01) and only see those types in their step context.
 *
 * Slow motion, switching mode, moving the camera and zooming are not commands: they never
 * change what a step does (SIM-04, CTL-08), so the app applies them and the sim never sees
 * them (DEC-0033, DEC-0039).
 *
 * `angle` is in radians, screen convention (0 = right, π/2 = down); `strength` is 0 to 1
 * (CTL-14). `send`, `select` and `split` arrive with PH1.9 and PH1.12.
 */
export type Command =
  | {
      readonly t: 'thrust';
      readonly tick: number;
      readonly angle: number;
      readonly strength: number;
    }
  | { readonly t: 'give'; readonly tick: number; readonly rockId: number; readonly amount: number }
  | { readonly t: 'attack'; readonly tick: number; readonly rockId: number }
  | {
      readonly t: 'leave' | 'recall';
      readonly tick: number;
      readonly rockId: number;
      readonly count: number;
    };

export type CommandType = Command['t'];

/** A shared empty command list, so a tick without input allocates nothing. */
export const NO_COMMANDS: readonly Command[] = Object.freeze([]);
