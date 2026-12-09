/** Entry `i` of an array, or a test failure if there is none (no `!` in tests, lint). */
export function at(values: ArrayLike<number>, i: number): number {
  const value = values[i];
  if (value === undefined) throw new Error(`No entry ${i} (length ${values.length})`);
  return value;
}
