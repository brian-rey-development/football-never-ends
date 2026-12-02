# @fne/college

`@fne/college` is the college football engine written as functions over plain data, covering recruiting, rosters, schedules, standings, rankings, awards, stat leaders and the path from college to the pro draft. It reads no storage and keeps no state, so the app in `src/worker/core/college` loads the rows, calls these rules and saves what they return.

## Entry and folders

The package has one entry, `@fne/college` (`src/index.ts`), which re-exports every folder. Each folder does one job.

| Folder        | Holds                                                                                                     |
| ------------- | --------------------------------------------------------------------------------------------------------- |
| `season/`     | Standings, the weekly ranking, the postseason, week records, stat lines and the plan for closing a season |
| `schedule/`   | The regular-season schedule of a college season                                                           |
| `stats/`      | Production, game context, surprise, leaders and person lines                                              |
| `awards/`     | The college awards of a season                                                                            |
| `roster/`     | The position plan, depth, injuries and the engine view that turns a college roster into a `GameSim` team  |
| `recruiting/` | Program families, coaching regimes, recruit classes, recruit matching and transfers                       |
| `draft/`      | Who leaves college and when (`departure.ts`), the draft pool (`draftPool.ts`) and draft eligibility       |
| `streams/`    | `withSeededStream`, which runs a rule with a seeded `rng`                                                 |

`types.ts` holds the stored shapes, such as `CollegeTeam`, `CollegeStanding` and `CollegeRanking`.

Anything that belongs to the pro league reaches the engine as an injected port, such as the name of a new regime's coach, the player generator and rater of a recruit class, and the injury kinds. The ports are implemented in `src/worker/core/college/ports/`.

## Imports

The package imports `@fne/football` and `@fne/kernel` and nothing from `src/`, which the `package-imports-app` and `college-imports-beyond-football` rules in `.dependency-cruiser.cjs` enforce. App code reaches college storage only through `src/worker/core/college/index.ts`, which the `college-deep-import` rule and the college storage rule in `eslint.config.js` enforce.

## Example

Every rule that draws takes an `rng` and draws only from it, so the order of draws is part of its contract and the same seed replays the same season.

```ts
import { buildStandings, rankTeams, withSeededStream } from "@fne/college";

const standings = buildStandings(teams, playedGames);
const ranking = rankTeams(teams, playedGames, week);

// A rule that draws runs inside a seeded stream, never on Math.random
const departures = withSeededStream(seed, (rng) => decideDepartures(rng));
```

Here `teams`, `playedGames`, `week` and `seed` come from the caller, and `decideDepartures` stands for any rule that takes an `rng`. The app derives `seed` with `deriveSeed` from `@fne/kernel` and a name in `CollegeStream`, so each kind of college draw has its own stream.

## Tests

Tests sit beside the modules as `*.test.ts` and run in the `packages` project of `vitest.config.ts` without the worker. Tests that need stored college rows or a generated world live in `src/worker/core/college/` and `src/test/`, with builders such as `teamOf`, `standingOf` and `gameOf` in `src/test/fixtures/college.ts`.
