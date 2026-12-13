/**
 * Which sparks a `send` or `join` with a count takes from a group (DEC-0067, DEC-0068): a
 * spread through the group, by each spark's own `lateral` number, lowest first (ties by
 * index), so the group thins evenly wherever it is sent and the card can show beforehand
 * exactly who would go (UI-006). Never the group's leader.
 *
 * Writes the chosen spark indices into `out` (room for `sparkCount`) and returns how many: at
 * most `count`, fewer if the group has fewer. Sorting allocates a little, but it runs only for
 * a command or for the card's preview, never every step.
 */
export function pickSpread(
  group: Readonly<Uint8Array>,
  lateral: Readonly<Float32Array>,
  sparkCount: number,
  id: number,
  leader: number,
  count: number,
  out: Int32Array,
): number {
  const want = Math.floor(count);
  if (!(want > 0)) return 0;
  let m = 0;
  for (let i = 0; i < sparkCount; i++) {
    if (group[i] !== id || i === leader) continue;
    out[m++] = i;
  }
  if (m === 0) return 0;
  const members = out.subarray(0, m);
  if (want < m) members.sort((a, b) => (lateral[a] ?? 0) - (lateral[b] ?? 0) || a - b);
  return Math.min(want, m);
}
