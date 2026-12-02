# @fne/football

`@fne/football` owns the rules and models of the sport as functions that take data and return data, so the same code serves the worker, the screens, the college engine and the calibration scripts. It never reads league state, which means no `g`, `idb`, `local`, `toUI` or anything under `src/`, and the app hands it the teams, the settings and the random stream it needs.

## Entries

The `exports` field of `package.json` declares three entries, and no other path inside the package can be imported from outside it.

| Entry                    | File                    | Holds                                                                                                                                                                   |
| ------------------------ | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@fne/football`          | `src/index.ts`          | Types, constants, the play-by-play vocabulary, models such as win probability, expected points, drives, game prediction and schedule, player shapes and the stat tables |
| `@fne/football/sim`      | `src/sim/index.ts`      | The game engine `GameSim`, `Play`, `PlayObserver`, `GameSimSettings`, `PlayValuer` and the rule modules the app, the analysis scripts and `@fne/college` use            |
| `@fne/football/scouting` | `src/scouting/index.ts` | The scouting estimator, which turns true ratings and scouting reports into estimated ranges (`createEstimator`, `computeEstimate`, priors, noise and agreement)         |

`@fne/football/sim` is for the worker only, and the `ui-imports-football-sim` rule in `.dependency-cruiser.cjs` fails lint when `src/ui` imports it, even for a type, because the engine runs in the worker. Inside the package, modules import each other by relative path and never through an entry, and the root entry re-exports with `export *`, so two modules behind it may not export the same name.

| Folder       | What lives there                                                                                                                                                                     |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/`       | `types.ts` (positions, ratings, stat rows), `constants.ts` (composite weights, positions, game stat tables), `playByPlay.ts` (the play-by-play event vocabulary)                     |
| `sim/`       | Pure rule modules that take an injected `rng` (play calling, pass and run yardage, clock, penalties, fourth down, formations) and `sim/game/`, where `GameSim` runs a game over them |
| `model/`     | Win probability, expected points, play value, drives, game prediction, schedule and analytics shapes                                                                                 |
| `stats/`     | Which stats exist, per player and per team, advanced stats and the passer rating (`qbRat.ts`)                                                                                        |
| `players/`   | Roster, depth, draft, trade and watch shapes, archetypes, ovr, scouting grades, and `profile/` for the player profile metrics                                                        |
| `scouting/`  | The estimator behind `@fne/football/scouting`                                                                                                                                        |
| `generated/` | Tables fitted to nflverse play-by-play or measured from generated leagues, written by `pnpm gen:football` and never edited by hand                                                   |

## Imports

The package imports only `@fne/kernel` and the `facesjs` library, which the `leaf-imports-beyond-kernel` and `package-cycle` rules in `.dependency-cruiser.cjs` enforce.

## Example

`GameSim` takes everything it reads as options, so a test or a script can play a game without a league. The fixture teams in `src/sim/game/testing/` are the shortest way to build one, and a test beside `GameSim.ts` would read as follows, printing `21 14` for seed 7.

```ts
import { makeSeededRandom } from "@fne/kernel";
import { GameSim } from "./GameSim.ts";
import { makeTeams, TEST_SETTINGS } from "./testing/fixtures.ts";

const result = new GameSim({
	gid: 0,
	teams: makeTeams(),
	doPlayByPlay: false,
	homeCourtFactor: 1,
	neutralSite: false,
	allStarGame: false,
	baseInjuryRate: 0,
	settings: TEST_SETTINGS,
	rng: makeSeededRandom(7),
}).run();

console.log(result.team[0].stat.pts, result.team[1].stat.pts);
```

The `rules` option replaces any member of `GameRules` (in `src/sim/game/host.ts`), which is how a test pins one outcome, such as a fumble probability of zero, without touching the rest of the engine.

## Generated tables

`pnpm gen:football` runs every generator listed in `tools/genFootball.ts` and rewrites `generated/`, except the frozen scouting prior `scoutingPriorTable.ts`, which only `--include-frozen` rewrites because regenerating it moves the seeded league fingerprint. `pnpm gen:football --check` writes into a scratch directory and fails on every differing or orphaned file at once. The calibration generators need the nflverse files in `analysis/calibration-football/.cache`, which `analysis/calibration-football/build-targets.ts` downloads, and `pnpm gen:football --verify-inputs`, part of `pnpm lint`, only compares the input checksums in each file header with that cache.

## Tests

Tests sit beside the modules as `*.test.ts` and run in the `packages` project of `vitest.config.ts`, which skips the worker setup. Engine tests play games between the fixture teams of `src/sim/game/testing/`, and engine tests that need a whole generated league live in `src/test/engine/` instead. `src/test/golden.test.ts` pins a digest of seeded `GameSim` output, so any change to what the engine draws or decides fails there first.
