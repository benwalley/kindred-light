import { describe, it } from 'vitest';

/**
 * Shared contract suites (MOD-04, testing-strategy.md#contract-tests). One suite per swappable
 * interface, run against every registered implementation: registering an implementation runs
 * it through the suite automatically, and one that passes is safe to plug in.
 *
 * Suites live in `tests/contracts/<interface>.contract.ts`.
 */
export function contractSuite<T>(
  interfaceName: string,
  implementations: Readonly<Record<string, () => T>>,
  checks: (make: () => T, id: string) => void,
): void {
  describe(`${interfaceName} contract (MOD-04)`, () => {
    const entries = Object.entries(implementations);
    if (entries.length === 0) {
      it.todo(`no ${interfaceName} implementations registered yet`);
      return;
    }
    for (const [id, make] of entries) describe(id, () => checks(make, id));
  });
}
