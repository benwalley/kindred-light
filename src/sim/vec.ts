/**
 * The length of the vector (`x`, `y`). The sim uses this, never `Math.hypot` (lint rule in
 * eslint.config.js, DEC-0045): `Math.sqrt` is exactly rounded on every engine, so the result is
 * the same on every phone (SIM-02), while `Math.hypot` is only approximated and about ten times
 * slower in V8, which made it a large share of each step (PERF-01). Sim values are far below
 * where squaring could overflow.
 */
export function len(x: number, y: number): number {
  return Math.sqrt(x * x + y * y);
}
