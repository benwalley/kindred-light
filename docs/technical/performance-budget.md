---
title: Performance budget
status: approved
owner: Lead developer
last_updated: 2026-12-27
decisions: [DEC-0025, DEC-0028, DEC-0031, DEC-0042, DEC-0048, DEC-0054, DEC-0055, DEC-0056, DEC-0076, DEC-0077, DEC-0079, DEC-0104]
---

# Performance budget

Target a mid-range phone (about iPhone 12 or Pixel 6 class) at 60 fps, with automatic fallback to 30 fps on weaker devices. The official test device is an **iPhone 17** (DEC-0031). It is much faster than the target phone, so a number that only just fits on it is over budget: leave headroom, and rely on the low-end check for the real floor.

## Budgets

| ID | Item | Budget |
|---|---|---|
| PERF-01 | Simulation per frame | 4 ms or less |
| PERF-02 | Rendering per frame | 8 ms or less |
| PERF-03 | Active simulated sparks | Thousands (DEC-0048): the flock is built for 4,000 within PERF-01; the launch number is set at the PH1 gate. Was 300 at launch, 1,000 as a stretch goal. The `orbits` look (DEC-0056), on a desktop with planets: 0.29 ms a step at 1,000 sparks, 1.29 ms at 4,000 (about half of it planet avoidance, pull and contact checks) |
| PERF-04 | Draw calls | Under 50 |
| PERF-05 | Bloom and light map | Half resolution or lower; light map at quarter resolution |
| PERF-06 | JavaScript bundle | Under 500 KB gzipped, excluding audio |
| PERF-07 | GPU texture memory | Under 64 MB |
| PERF-08 | Time to first interactive frame (installed, warm) | Under 2 s on the test device (target) |
| PERF-09 | Save write | Under 4 ms of main-thread time per autosave |
| PERF-10 | Journal open | Under 100 ms to show |
| PERF-11 | Growth with the world (DEC-0079) | None: a step's and a frame's cost stay within PERF-01 and PERF-02 however big the explored area, however far apart things are and however long the save has been played (WS-01) |

## Rules

- **Built for months of play in a huge world** ([DEC-0079](../decisions/DEC-0079-built-for-a-huge-world.md), WS-01 to WS-08). Assume one save played for months with sparks, groups and outposts spread over a huge area. Work per step depends only on what is near you and your groups, plus a fixed budget for the rest; things are found by place through a spatial index; things off screen or far away run at a cheaper simulation level.

- A feature that breaks a budget gets a cheaper version or a quality-tier fallback before it merges ([STD-D06](../process/development-standards.md)). Since PH3.3 the game picks the tier from measured frame time (DEC-0104, [rendering.md](rendering.md#quality-tiers)): a new pass's cheaper settings go into the tier caps (`quality.*`), and T3 stays the tuned look.
- Desktop numbers don't count. Every phase gate is measured on the real test phone.
- PixiJS's advice for slower mobiles: antialiasing off, opaque background, masks and filters are expensive ([PixiJS performance tips](https://pixijs.com/8.x/guides/concepts/performance-tips)).
- Mobile bloom takes real time even when optimized ([Arm](https://developer.arm.com/community/arm-community-blogs/b/mobile-graphics-and-gaming-blog/posts/post-processing-effects-for-mobile-at-gdc18)); measure it on its own.

## Device matrix

| Role | Device | Notes |
|---|---|---|
| Official test device | iPhone 17 (DEC-0031) | Gate measurements; faster than the target, so leave headroom |
| Low-end check | A budget Android phone (about 3–4 years old) | PH3 tiers and PH9 pass: with `?debug`, check the tier it settles at (the overlay, `klDebug.quality()`), that it doesn't flicker, and each forced tier's frame time; a steady 30 fps frame pace is EP-046 |
| iPhone check | The official device (iPhone 17) | Safari/WebKit behavior, no vibration |
| Tablet | Any recent iPad | Layout check only |
| Desktop | Chrome, Safari, Firefox | Must work; not a gate |

## How we measure

- The debug overlay (frame time, sim time, render time, spark count, draw calls, tier) is the first tool. Open the game with `?debug`; numbers over these budgets turn red ([rendering.md](rendering.md#measuring)).
- A sim micro-benchmark in CI steps 300 and 1,000 sparks for 1,200 ticks and fails if it is more than 15% slower than the commit before, on the same runner (`npm run bench`, DEC-0042, [testing-strategy.md](testing-strategy.md#performance)).
- Bundle size is checked in CI against PERF-06 (`npm run size`, DEC-0028).
- Nothing per spark may grow with how far the flock has spread (DEC-0076, DEC-0077): planets are gathered per patch of sparks, and a test (`ph1-12-field-local`) fails if groups far apart, or sparks left far behind, make any spark check more planets, or if a spark's list misses a planet within its reach. Play long enough to spread the flock out when checking performance (fly fast in one direction for a few minutes, crashing into planets); short runs in one place miss this.
- Phase gates record measured numbers in the playtest report ([templates/playtest-report.md](../templates/playtest-report.md)).
