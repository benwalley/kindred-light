import type { SystemContract } from '../system';

/**
 * The Gloom (PH5.2, GLM-30, GLM-39, DEC-0110, DEC-0134): the only enemy, holding planets from the
 * seed (sites.ts). It owns `gloom`: the Gloom planets whose shades have changed, each with when.
 * A Gloom planet below its limit makes a shade every `gloom.refill` seconds of play, worked out
 * when asked (sites.ts `shadesAt`), so it costs nothing per step. Fighting, swarms and taking
 * planets come in PH5.3 to PH5.5 and will grow this contract.
 *
 * `debugGloom` leaves the Gloom planet nearest a point with one shade, so filling up again can be
 * watched on the phone.
 *
 * Optional (MOD-07): without it the Gloom holds no planet.
 */
export const gloomContract: SystemContract = {
  name: 'gloom',
  summary: 'Gloom planets from the seed, each making shades up to its limit (GLM-30)',
  reads: ['tick', 'seed'],
  writes: ['gloom'],
  commands: ['debugGloom'],
  consumes: [],
  emits: [],
  tuning: ['gloom', 'field', 'sim'],
  content: [],
  optional: true,
};
