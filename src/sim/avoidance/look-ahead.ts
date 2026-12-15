import type { AvoidanceModel } from './model';
import { ROOM_SHARE, roomAround } from '../rocks';
import { len } from '../vec';

/**
 * Only planets reaching at least this far behind the spark, as a share of their radius, count
 * as ahead (UI-003 rev 2): the shape of the rule, not a feel number.
 */
const BEHIND = 0.3;
/** The sideways part grows from this share to 1 as the planet comes dead ahead (UI-003). */
const SIDE_MIN = 0.4;

/**
 * The `lookAhead` model (FLK-82, `avoid.model` 0), ported from the approved mockup UI-003 rev 2.
 * Replaced as the default by `flow` (DEC-0071), whose sparks keep their speed.
 *
 * A spark looks `avoid.lookTime` seconds of its speed ahead, plus `avoid.lookMin`, up to
 * `avoid.lookAhead`. Of the planets in that corridor (its path widened to each planet's radius
 * plus `avoid.clearance`, less in a gap between two planets too narrow for twice that: then
 * `ROOM_SHARE` of the gap, so sparks thread it down the middle, `roomAround`), it turns from
 * the most urgent: the one whose surface is nearest along its path. It turns to the side the
 * planet is not on, harder the more squarely it is ahead, and brakes a little (`avoid.brake`). The turn grows with urgency, by `avoid.urgency`,
 * up to the full `avoid.agility`. A spark slower than `avoid.minSpeed` is milling and doesn't
 * look.
 */
export const lookAheadModel: AvoidanceModel = {
  id: 'lookAhead',
  steer(x, y, vx, vy, rocks, avoid, out) {
    out.x = 0;
    out.y = 0;
    const speed = len(vx, vy);
    if (!(speed >= avoid.minSpeed) || speed === 0) return out;
    const ux = vx / speed;
    const uy = vy / speed;
    const look = Math.min(speed * avoid.lookTime + avoid.lookMin, avoid.lookAhead);
    if (!(look > 0)) return out;
    let best = 0;
    let bx = 0;
    let by = 0;
    for (let k = 0; k < rocks.count; k++) {
      const r = rocks.r[k] ?? 0;
      const dx = (rocks.x[k] ?? 0) - x;
      const dy = (rocks.y[k] ?? 0) - y;
      const reach = look + r + avoid.clearance;
      if (dx > reach || dx < -reach || dy > reach || dy < -reach) continue;
      const along = dx * ux + dy * uy;
      if (along < -r * BEHIND || along > look + r) continue;
      // Which side of the path the planet's centre is on, and how far.
      const side = dx * -uy + dy * ux;
      if (Math.abs(side) >= r + avoid.clearance) continue;
      const clear = r + roomAround(k, rocks, avoid.clearance, ROOM_SHARE);
      if (Math.abs(side) >= clear) continue;
      const urgency = 1 - Math.max(0, along - r) / look;
      if (urgency <= best) continue;
      best = urgency;
      const away = side > 0 ? -1 : 1;
      const sideways = (1 - Math.abs(side) / clear) * (1 - SIDE_MIN) + SIDE_MIN;
      bx = (-uy * away * sideways - ux * avoid.brake) * urgency;
      by = (ux * away * sideways - uy * avoid.brake) * urgency;
    }
    const m = len(bx, by);
    if (m > 0) {
      const a = avoid.agility * Math.min(1, m * avoid.urgency);
      out.x = (bx / m) * a;
      out.y = (by / m) * a;
    }
    return out;
  },
};
