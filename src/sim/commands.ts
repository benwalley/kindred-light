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
 * - `cut`: a tap in Lead turns the leader's engine off (DEC-0069): the thrust it has on drops
 *   to zero and it coasts on. Pushes given after it in the same tick still count.
 * - `send`: go to world point `x`, `y` at the safe speed and mill there (CTL-15, FLK-81).
 *   `group` names the group (0, yours, when left out). With no `count` the whole group goes:
 *   yours with you in it (Input apply), a sent group as it is (Groups). With a `count`, that
 *   many of its sparks split off as a new group and go (the card, DEC-0067): for your group
 *   it counts the sparks that follow you, who stay; for a sent group its sparks, its leader
 *   last. A count of all of a sent group's sparks sends it whole (PH1.12, DEC-0068).
 * - `join`: call group `group` back to you (UI-003): it goes to your leader at the safe speed
 *   and joins your group there. With a `count`, only that many of it come (PH1.12).
 * - `mode`: the player switched (CTL-13). `send` stops the group where it is until it is sent;
 *   `lead` lets it coast on as it was going.
 *
 * Which group is selected is view state, not a command: it never changes what a step does, and
 * each `send` or `join` names its group (DEC-0068). Drawing a loop to `split` is gone (DEC-0066).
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
      readonly count?: number;
    }
  | { readonly t: 'join'; readonly tick: number; readonly group: number; readonly count?: number }
  | { readonly t: 'cut'; readonly tick: number }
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
