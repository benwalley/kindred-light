import type { MapMark } from '../render/map/map-marks';
import type { MapCardAction, MapCardView } from '../render/map-card';
import { PLANET_RINGS, RING_HUES, RING_LOOK0 } from '../sim';

/**
 * What a map card says (PH4.6, INF-02, INF-07, mockup UI-020 rev 2): words, never numbers in play.
 * Pure, so it is tested on its own; play gives it the mark tapped and what it needs to know.
 */
export interface MapCardContext {
  readonly send: boolean;
  /** The groups selected in Send. */
  readonly selected: readonly number[];
  readonly homeSettled: boolean;
  /** The group you fly, or flew last (DEC-0131), or -1. */
  readonly led: number;
  groupName(id: number): string;
  /** A group's colour, CSS. */
  groupCss(id: number): string;
  /** What a group is doing: on its way, joining, or waiting where it is. */
  groupDoing(id: number): 'moving' | 'joining' | 'waiting';
  /** A planet look's colour, CSS. */
  planetCss(look: number): string;
}

export const GOLD_CSS = '#ffd89a';
const DIM_CSS = '#8f8ca8';

/** Which ring (0 round home) a planet with look `look` is in, or -1 for any other planet. */
export function ringOfLook(look: number): number {
  const ring = Math.floor((look - RING_LOOK0) / RING_HUES);
  return look >= RING_LOOK0 && ring < PLANET_RINGS ? ring : -1;
}

/** A beacon `fill` full, in words. */
export function fullnessWords(fill: number): string {
  return fill < 0.34 ? 'a little light in it' : fill < 0.67 ? 'half full' : 'nearly full';
}

const RING_WORDS = [
  'Near home, in Hearthfield.',
  'Out in the second ring.',
  'Far out, in the third ring.',
];

export function mapCardView(mark: MapMark, ctx: MapCardContext): MapCardView {
  const actions: MapCardAction[] = [];
  /** In Send with groups selected, they can be sent here. */
  const sendHere = (): void => {
    if (ctx.send && ctx.selected.length > 0)
      actions.push({ id: 'send', label: 'Send here', main: true });
  };
  const show = (): void => {
    actions.push({ id: 'show', label: 'Show', main: actions.length === 0 });
  };
  switch (mark.kind) {
    case 'home':
      show();
      return ctx.homeSettled
        ? {
            title: 'Home',
            line: 'Your first planet. It lights round it, heals your sparks and makes new ones while there is room.',
            colour: GOLD_CSS,
            actions,
          }
        : {
            title: 'Your first planet',
            line: 'Empty. Put a spark on it to make it home.',
            colour: GOLD_CSS,
            actions,
          };
    case 'lit':
      show();
      return {
        title: 'A lit beacon',
        line: 'Its light is yours for good. Your sparks heal in it.',
        colour: GOLD_CSS,
        actions,
      };
    case 'started':
      sendHere();
      show();
      return {
        title: 'A dark beacon',
        line: `It has ${fullnessWords(mark.n)}. Stop a group beside it and its sparks pour their light in, and its light is yours for good.`,
        colour: GOLD_CSS,
        actions,
      };
    case 'waiting': {
      const one = mark.n <= 1;
      sendHere();
      show();
      return {
        title: one ? 'A spark waiting' : 'Sparks waiting',
        line: one
          ? 'Knocked loose, it waits here until a group comes by to take it back.'
          : 'Knocked loose, they wait here until a group comes by to take them back.',
        colour: GOLD_CSS,
        actions,
      };
    }
    case 'group': {
      if (mark.id === ctx.led && !ctx.send) {
        // The group you fly (DEC-0131; was "Your flock").
        actions.push({ id: 'back', label: 'Back to you', main: true });
        return {
          title: ctx.groupName(mark.id),
          line: 'The group you fly.',
          colour: ctx.groupCss(mark.id),
          actions,
        };
      }
      if (ctx.send) {
        const on = ctx.selected.includes(mark.id);
        actions.push({ id: 'select', label: on ? 'Deselect' : 'Select', main: true });
      }
      show();
      const doing = ctx.groupDoing(mark.id);
      return {
        title: ctx.groupName(mark.id),
        line:
          doing === 'moving'
            ? 'On its way where you sent it.'
            : doing === 'joining'
              ? 'On its way to join another group.'
              : 'Waiting where you sent it.',
        colour: ctx.groupCss(mark.id),
        actions,
      };
    }
    case 'planet': {
      const ring = ringOfLook(mark.n);
      sendHere();
      show();
      return {
        title: 'A planet',
        line: `${ring >= 0 ? (RING_WORDS[ring] ?? '') + ' ' : ''}Nobody lives here yet.`,
        colour: ring >= 0 ? ctx.planetCss(mark.n) : DIM_CSS,
        actions,
      };
    }
  }
}
