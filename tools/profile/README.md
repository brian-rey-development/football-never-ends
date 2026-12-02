# Simulation profiling

The profile test creates a league in Node with `fake-indexeddb`, auto plays a few seasons and prints how long the main subsystems took. It is skipped unless `PROFILE_SIM` is set, so it never slows down `node --run test`.

    PROFILE_SIM=1 pnpm exec vitest --run --project football --silent=false src/test/simProfile.test.ts

`Math.random` is seeded for the run, so the same seed always plays the same seasons. The last line prints a fingerprint of standings, rosters and ratings. A change that is only meant to make things faster must keep the fingerprint the same for the same seed and number of seasons, with the default `PROFILE_TRAITS=neutral`.

Optional variables

| Variable             | Effect                                                                                                                                                           |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PROFILE_SEASONS`    | Number of seasons to simulate, 3 by default                                                                                                                      |
| `PROFILE_SEED`       | Integer seed for `Math.random`, 1 by default                                                                                                                     |
| `PROFILE_FORMAT_ALL` | Attributes time in `player.formatAll` to the line that called it                                                                                                 |
| `PROFILE_CPU`        | Absolute path where a V8 CPU profile is written, which Chrome DevTools can open                                                                                  |
| `PROFILE_TRAITS`     | `neutral` (default), `drawn` or `off`. General managers act on their drawn traits only in `drawn`, and a `neutral` or `off` run keeps the pre-trait fingerprints |

To summarize a CPU profile in the terminal

    node tools/profile/analyzeCpuProfile.ts /path/to/sim.cpuprofile 40

College league interference

    COLLEGE_SIM=1 pnpm exec vitest --run --project football --silent=false src/test/collegeInterference.test.ts

This test plays the same seeded season three times, twice as it is and once with the college league on and college players in the database. It fails if the fingerprint changes, or if any pro view in its list returns something different, which means a college row leaked into it. `COLLEGE_SIM_ROWS` sets how many college players are added (2000 by default) and `COLLEGE_SIM_SEED` sets the seed (1 by default). It takes about three minutes.

College world over thirty years

    COLLEGE_SIM=1 pnpm exec vitest --run --project football --silent=false src/test/collegeWorld.test.ts

This test builds the full college world of 130 programs and runs thirty offseasons without saving. It fails if a program leaves the position plan in any year, if mean age or mean overall in the last five years differs from the first five by more than the tolerances written beside the test, if the rank correlation between prestige and starter overall falls to 0.4, or if a recruiting class leaves the range of 1,400 to 2,000 players. It prints a table with one row for each year, the wall time and the largest number of unsaved changes it held. `COLLEGE_SIM_SEED` sets the league seed. It takes about ten seconds.

Three college seasons against the targets

    COLLEGE_SIM=1 pnpm exec vitest --run --project football --silent=false src/test/collegeGames.test.ts

This test builds the full college world, plays three seasons of 780 games in memory and prints every measure beside its target from `analysis/calibration-college/targets.json`. It fails if points, plays or points per play leave 5% of the target, if the mean pass share leaves 0.02 of it or its deviation between programs falls under 0.065, if the mean margin falls under 14.5 or fewer than 27% of games are decided by 21 or more, if the completion rate leaves 0.58 to 0.66, if any game is tied, or if a season costs over 30% more than its engine games alone. `COLLEGE_SIM_SEED` sets the league seed, and the constants it tunes are `COLLEGE_VIEW` in `engineView.ts`, the pace in `settings.ts` and the pass leans in `families.ts`.

Caveats

- Time spent inside `fake-indexeddb` is an artifact of running in Node, since browsers implement IndexedDB natively. Use `src/test/smoke.bench.browser.ts` for totals measured against a real browser.
- The timing table only sees calls made through the exported core objects (`trade.betweenAiTeams`, `player.develop` and so on). Code that imports one of those functions directly is not counted.
- Async boundaries cut call stacks, so inclusive times in the CPU profile can be attributed to the wrong caller. Prefer the timing table, which measures wall time directly, when deciding what to optimize.
