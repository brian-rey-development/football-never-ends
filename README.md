<p align="center">
	<img src="docs/brand/cover.svg" alt="FNE, Football Never Ends. A football front office and league simulation where seasons never stop" width="100%">
</p>

FNE, short for Football Never Ends, is a single-player American football management game that runs entirely in the browser, where you run one franchise as its general manager while an owner sets the objectives you are judged by and a head coach decides how your roster is used on Sundays. Every new league starts with the college league on, so each draft class comes out of a simulated college football world of real programs and is made of players you have followed through their college careers, while scouting reports show estimated ranges instead of exact ratings because what your staff knows about a player is always uncertain. Games play out snap by snap in a match center with play-by-play, win probability and team analytics, and the league keeps going season after season with no final whistle.

A written explanation of the whole project, with diagrams, is published as [FNE explained](https://claude.ai/artifact/PtY8jTYQMz4pubdhJk96Gi).

## Screenshots

<table>
	<tr>
		<td width="50%"><img src="docs/screenshots/league-dashboard.png" alt="League dashboard with the record, team stats, season objectives and the next game"><br><sub>The league dashboard, with your record, the next game and the playoff picture</sub></td>
		<td width="50%"><img src="docs/screenshots/match-center.png" alt="Match center during a live game, with the score, the field and the play-by-play"><br><sub>The match center during a live game, drawn snap by snap</sub></td>
	</tr>
	<tr>
		<td><img src="docs/screenshots/player.png" alt="Player page with scouted ability, contract and estimated attribute ranges"><br><sub>A player page, where every attribute is an estimated range</sub></td>
		<td><img src="docs/screenshots/game-log.png" alt="Game log with the score by quarter, the game flow chart and the scoring plays"><br><sub>The game log, with the game flow of a finished game</sub></td>
	</tr>
	<tr>
		<td><img src="docs/screenshots/college-programs.png" alt="College programs table with records, prestige, head coaches and the last five seasons"><br><sub>The college programs, whose players reach your draft board years later</sub></td>
		<td><img src="docs/screenshots/draft-class.png" alt="College draft class with the public board, projected picks and season production"><br><sub>The draft class, ranked before the prospects leave college</sub></td>
	</tr>
	<tr>
		<td><img src="docs/screenshots/staff.png" alt="Staff page with the owner's objectives and the head coach's assessment"><br><sub>The staff page, with the owner's objectives and your head coach</sub></td>
		<td><img src="docs/screenshots/depth-chart.png" alt="Depth chart with the quarterbacks and the starting lineup"><br><sub>The depth chart, with the starting lineup your head coach plays</sub></td>
	</tr>
</table>

## Getting started

FNE needs Node 24 and pnpm 12, the versions `engines` in `package.json` asks for.

```sh
pnpm install
pnpm dev
```

`pnpm install` also downloads the Playwright browsers that the smoke test and the brand export use. `pnpm dev` builds the game, rebuilds it on every change and serves it at <http://localhost:3000>, moving to the next free port when 3000 is taken, and from the start page you create a league and pick a team.

## Architecture

The game is a static web app whose league lives in a Web Worker and is saved in IndexedDB, so there is no server and the browser tab is the whole runtime. The code splits into five workspace packages that hold pure logic and an app at the repository root that holds everything with state, and dependencies only point downward, which `pnpm lint-deps` checks on every lint run.

```mermaid
flowchart TD
	subgraph app["App, the imperative shell"]
		ui["src/ui<br/>screens and routing"]
		worker["src/worker<br/>api, views, db, core"]
		common["src/common<br/>shared types, STORE_DEFS"]
	end
	contract["@fne/contract<br/>routes and registries"]
	uipkg["@fne/ui<br/>components and charts"]
	college["@fne/college<br/>college engine"]
	football["@fne/football<br/>root, ./sim, ./scouting"]
	kernel["@fne/kernel<br/>math, stats, seeded random"]

	ui <-.->|"messages typed by ViewPayloads, WorkerApi, UiApi"| worker
	ui --> common
	worker --> common
	ui --> contract
	ui --> uipkg
	ui -->|"root and ./scouting, never ./sim"| football
	worker --> contract
	worker --> college
	worker --> football
	common --> contract
	contract --> football
	college --> football
	uipkg --> kernel
	football --> kernel
	contract --> kernel
	college --> kernel
```

The app layers also import `@fne/kernel` directly, which the diagram leaves out to keep the arrows readable.

| Layer           | Owns                                                                                                                                                           | May import                                             |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `@fne/kernel`   | Statistics, math, formatting, ranges, seeded random generators and the stream registry `RandomPurpose`                                                         | nothing                                                |
| `@fne/football` | Positions, ratings, stats and models such as win probability and expected points, the game engine `GameSim` in `./sim`, the scouting estimator in `./scouting` | `@fne/kernel`                                          |
| `@fne/college`  | Recruiting, college rosters, seasons, awards and the path from college to the draft, as functions over plain data                                              | `@fne/football`, `@fne/kernel`                         |
| `@fne/contract` | The route table and the `ViewPayloads`, `WorkerApi`, `WorkerMainApi` and `UiApi` registries                                                                    | `@fne/football`, `@fne/kernel`                         |
| `@fne/ui`       | Presentational components, design tokens and charts that only render their props                                                                               | `@fne/kernel`                                          |
| `src/worker`    | League state and storage, commands in `api/`, one query per screen in `views/`, the league engine in `core/`                                                   | every package, `src/common`                            |
| `src/ui`        | Screens, routing, the app's own components and all copy in `copy.json`                                                                                         | every package except `@fne/football/sim`, `src/common` |
| `src/common`    | Types, constants and the store table that both sides share                                                                                                     | packages only, never `src/worker` or `src/ui`          |

The UI and the worker never import each other, even for types. A screen asks the worker for its data by view name and receives the payload typed by `ViewPayloads`, a button runs a command with `toWorker(category, name, param)` typed by `WorkerApi`, and the worker reaches back with `toUI(name, args)` typed by `UiApi`. Each registry is an empty interface in `@fne/contract` that the owning side fills with `declare module`, so the other side reads the full type without loading the implementation.

Randomness is injected. Every rule in the packages takes an `rng` argument and draws only from it, `GameSim` takes its stream as an option, and seeded streams are derived from the league seed and a purpose number in `RandomPurpose`, whose numbers never change because every saved league depends on them. Portraits follow the same rule, since the flat face engine in `src/ui/util/flatFace` draws from a kernel stream and `fromFace.ts` is the one adapter from a stored face to a portrait, so a player looks the same on every screen and in every session.

Each league is its own IndexedDB database. `STORE_DEFS` in `src/common/storeDefs.ts` is the single table of stores, and it drives the `LeagueDB` type, store creation, the cache and the export and import lists, while schema changes are numbered migrations in `src/worker/db/migrations/` that `connectLeague.ts` applies when an older league opens.

[ARCHITECTURE.md](ARCHITECTURE.md) covers the layers, the dependency rules and the step-by-step recipes in depth, and [docs/design.md](docs/design.md) is the design standard every screen follows, from its principles and six archetypes to the visual identity and the references the game learns from.

## Development

| Script              | What it does                                                                                                                                                                                                                                                                  |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`          | Builds, watches and serves the game on port 3000                                                                                                                                                                                                                              |
| `pnpm run build`    | Writes a production build to `build/`                                                                                                                                                                                                                                         |
| `pnpm lint`         | Runs ESLint, the TypeScript project build, `lint-deps` (dependency direction and cycles), `lint-dead` (knip), `health` and the generated-file input check together                                                                                                            |
| `pnpm health`       | Measures `any` casts, cycles, file and function sizes and dependency counts against `tools/health.baseline.json` and fails when one goes up                                                                                                                                   |
| `pnpm test:fast`    | Every test except the `*.sim.test.ts` files, for the edit and run loop                                                                                                                                                                                                        |
| `pnpm test:sim`     | Only the `*.sim.test.ts` files, the slow ones                                                                                                                                                                                                                                 |
| `pnpm golden`       | Plays three seeded seasons and compares the league fingerprint with `src/test/golden.json`                                                                                                                                                                                    |
| `pnpm bench`        | Plays 400 seeded games across worker threads in a few seconds and prints PASS or FAIL for each of the 174 rates against its nflverse target, exiting non-zero when any fails. `--full` plays 2,000 games, `--report` also writes the HTML report, `--seed=n` changes the seed |
| `pnpm bench:smoke`  | Runs the browser benchmark in `src/test/smoke.bench.browser.ts`                                                                                                                                                                                                               |
| `pnpm smoke`        | Builds the app, creates a league in a headless browser and opens every route, failing on any error not listed in `tools/smoke/known-failures.json`                                                                                                                            |
| `pnpm perf`         | Times a seeded one-season simulation and reports the gzipped size of the build                                                                                                                                                                                                |
| `pnpm gen:football` | Regenerates the tables in `packages/football/src/generated` from nflverse play-by-play                                                                                                                                                                                        |
| `pnpm move`         | Moves files or folders and rewrites every import that points at them, as in `pnpm move <from> <to>`                                                                                                                                                                           |
| `pnpm brand`        | Exports the marks and the cover in `docs/brand` from `src/ui/components/brandShapes.ts`                                                                                                                                                                                       |

Tests come in two tiers, since the files that build leagues or play hundreds of games take about 80 percent of the suite's time. `pnpm test:fast` leaves out the slow `*.sim.test.ts` files and is the one to run while editing, `pnpm test:sim` runs only those, and `pnpm test` runs both. A file that takes more than ten seconds in the fast tier fails it, with a message that names the file, until it is renamed to `*.sim.test.ts` or made faster. Test files share a worker for speed, so the fast tier runs the files, and the tests inside each file, in a new random order every time, which makes a test that leaks state into the next one or leans on an earlier one fail within a few runs. Each run prints its seed at the top, and a failed run repeats it at the bottom, so `pnpm test:fast --sequence.seed=<n>` replays the exact order that failed and `--sequence.shuffle=false` runs the files in vitest's default order. The simulation is deterministic for a given seed, and two checks hold it there. `src/test/golden.test.ts`, which stays in the fast tier as the guard every edit runs, pins a digest of seeded `GameSim` output together with the number of random draws, and `pnpm golden` compares a three-season league fingerprint, so a refactor that changes either one has changed the game and is wrong however clean it looks.

| To add              | Put it here                                                                                                                                                               |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A new screen        | A route in `packages/contract/src/routeInfos.ts`, a view in `src/worker/views/` exported from its `index.ts`, and a component in `src/ui/views/` listed in its `index.ts` |
| A new store         | One entry in `STORE_DEFS` in `src/common/storeDefs.ts` and one migration in `src/worker/db/migrations/`                                                                   |
| A new package       | `packages/<name>` with a `package.json` named `@fne/<name>`, a `README.md`, and its import rule in `.dependency-cruiser.cjs`                                              |
| A new random stream | The next free number in `RandomPurpose` in `packages/kernel/src/random.ts`, never a reused one                                                                            |

## Roadmap

The work ahead lives in [docs/roadmap.md](docs/roadmap.md). The next wave moves every screen onto one pattern from the design system, then improves the game engine with distributions fitted from nflverse play-by-play, each task sized for one agent run and checked against a fast calibration bench.

## Contributing

Commits follow Conventional Commits, as in `refactor(college): pass rng to the recruiting rules`, and each one carries a single idea. Every word a player reads lives in `src/ui/copy.json` and follows `docs/ux-writing.md`, so screens never hard-code text. TypeScript runs in strict mode and new code has no `any`. The health check is a ratchet, so a change may lower a number in `tools/health.baseline.json` with `pnpm health --update` but may raise one only with `--allow-increase` and a written reason.
