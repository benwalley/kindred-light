/**
 * The pure, deterministic simulation (DEC-0003).
 *
 * Nothing in src/sim may import rendering, DOM, browser or Node APIs, `Date`,
 * `performance` or `Math.random` (SIM-01, STD-01, TEC-01). This is enforced twice:
 * by ESLint (eslint.config.js) and by type-checking this folder alone with no DOM
 * or Node types (tsconfig.sim.json).
 *
 * Systems, the pipeline, events and queries arrive in PH0.4.
 */
export {};
