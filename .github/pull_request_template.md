## What changed

<!-- One feature or fix. Name the IDs it touches: PHn.n, rule IDs (LGT-03), DEC-nnnn, EP-nnn. -->

## How to test it on a phone

<!-- Preview link and 2–5 things to try. -->

## Checklist (definition of done)

- [ ] Works on the test phone at 60 fps (or within the agreed fallback)
- [ ] New numbers live in `src/config/tuning.ts`
- [ ] Simulation changes have tests named by rule ID; all tests pass
- [ ] Saves from the previous build still load (migration + golden save if the schema changed)
- [ ] `docs/CHANGELOG.md` updated
- [ ] Docs updated for any change in behavior (STD-14); decision logged in `docs/DECISIONS.md` if needed
- [ ] Performance budget respected (or a fallback added)
- [ ] Visible changes match an approved mockup (link it), or no visible change
- [ ] System contracts respected; contract, knockout and invariant checks pass
- [ ] Accessibility baseline met (reduced motion, 44 px targets, no color-only meaning)
