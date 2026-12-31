import { indexOfRock, RockSites, siteOfRock, createRockSite } from '../crystals/sites';
import { EventType } from '../events';
import { moveSpark } from '../motion';
import { NO_ROCKS, START_PLANET_ID, touchRocks, type Touch } from '../rocks';
import { ledLeader, outOfPlay, type SimState } from '../state';
import type { SimSystem } from '../system';
import { integrateContract } from './contract';

/**
 * Integrate: each spark's accelerations, added in one fixed order (the heading line adds the
 * leader's the same way), move it; then it touches any planet it reached (rocks.ts) and a
 * `Contact` event says how fast it was going into the surface. A spark that went out (`GONE`,
 * DEC-0089) or is on a planet (`HELD`, PH4.4) doesn't move. A spark taken off home (`TakeOff`,
 * DEC-0122) first sets off from its place on home's ring, just above the surface, outward at
 * `home.takeOffSpeed`.
 */
/**
 * The debug `debugJump` command (PH4.3, DEC-0118): the group you fly moves as it is, so its
 * leader is at (`x`, `y`), every spark of it at rest. A debug press: it looks at every spark once.
 */
function jump(state: SimState, x: number, y: number): void {
  const you = ledLeader(state);
  if (you < 0) return;
  const dx = x - (state.posX[you] ?? 0);
  const dy = y - (state.posY[you] ?? 0);
  for (let i = 0; i < state.sparkCount; i++) {
    if (state.group[i] !== state.led) continue;
    state.posX[i] = (state.posX[i] ?? 0) + dx;
    state.posY[i] = (state.posY[i] ?? 0) + dy;
    state.velX[i] = 0;
    state.velY[i] = 0;
  }
}

export function createIntegrate(): SimSystem {
  const touch: Touch = { rock: -1, speed: 0 };
  const sites = new RockSites();
  const site = createRockSite();
  return {
    contract: integrateContract,
    step(state: SimState, ctx) {
      const { posX, posY, velX, velY, steerX, steerY, avoidX, avoidY } = state;
      const { forceX, forceY, flockX, flockY, rocks: rocksOf, rockSlot, group } = state;
      const maxSpeed = ctx.tuning.flock.maxSpeed;
      const rock = ctx.tuning.rock;
      for (const command of ctx.commands)
        if (command.t === 'debugJump') jump(state, command.x, command.y);
      const { events } = ctx;
      while (events.next()) {
        // Taken off home (PH4.4): from its place on the ring, outward.
        const i = events.sparkId;
        if (i < 0 || i >= state.sparkCount) continue;
        if (events.type === EventType.MineOff) {
          // Back from mining (PH4.7): from just outside its rock, outward, each at its own angle.
          sites.siteById(state.seed, ctx.tuning, siteOfRock(events.rockId), site);
          const k = indexOfRock(events.rockId);
          const turn = ((i * 0.618034) % 1) * 2 - 1;
          // A direction without trigonometry (SIM-03): a point on the square's edge, scaled to 1.
          const ex = turn;
          const ey = (i & 1) === 0 ? 1 - Math.abs(turn) : Math.abs(turn) - 1;
          const n = Math.sqrt(ex * ex + ey * ey) || 1;
          const r = (site.rr[k] ?? 0) + ctx.tuning.home.ringGap;
          posX[i] = (site.rx[k] ?? 0) + (ex / n) * r;
          posY[i] = (site.ry[k] ?? 0) + (ey / n) * r;
          velX[i] = (ex / n) * ctx.tuning.crystals.takeOffSpeed;
          velY[i] = (ey / n) * ctx.tuning.crystals.takeOffSpeed;
          continue;
        }
        if (events.type !== EventType.TakeOff) continue;
        const { field, home } = ctx.tuning;
        const ux = Math.cos(events.value);
        const uy = Math.sin(events.value);
        // Home, or another planet you hold (PH5.4).
        const hold = events.rockId === START_PLANET_ID ? undefined : state.holds.get(events.rockId);
        const r = (hold ? hold.r : field.startPlanetRadius) + home.ringGap;
        posX[i] = (hold ? hold.x : field.startPlanetX) + ux * r;
        posY[i] = (hold ? hold.y : field.startPlanetY) + uy * r;
        velX[i] = ux * home.takeOffSpeed;
        velY[i] = uy * home.takeOffSpeed;
      }
      for (let i = 0; i < state.sparkCount; i++) {
        // A spark that went out, or is on a planet, stays where it was, still, out of play.
        if (outOfPlay(group[i] ?? 0)) {
          velX[i] = 0;
          velY[i] = 0;
          continue;
        }
        const ax = (steerX[i] ?? 0) + (avoidX[i] ?? 0) + (forceX[i] ?? 0) + (flockX[i] ?? 0);
        const ay = (steerY[i] ?? 0) + (avoidY[i] ?? 0) + (forceY[i] ?? 0) + (flockY[i] ?? 0);
        moveSpark(posX, posY, velX, velY, i, ax, ay, maxSpeed, ctx.dt);
        const rocks = rocksOf[rockSlot[i] ?? 0] ?? NO_ROCKS;
        if (rocks.count === 0) continue;
        touchRocks(posX, posY, velX, velY, i, rocks, rock, touch);
        if (touch.rock >= 0) {
          ctx.emit(EventType.Contact, i, rocks.id[touch.rock] ?? 0, touch.speed);
        }
      }
    },
  };
}

export const integrate: SimSystem = createIntegrate();
