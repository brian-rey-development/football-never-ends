# FNE architecture

FNE is a static web app in which the whole league lives in a Web Worker and is saved in the browser's IndexedDB, so there is no server and every rule of the game runs on the player's machine. The code is split so that pure logic sits in five workspace packages that take data and return data, while everything with state, storage or a screen sits in an app at the repository root, and every dependency points from the app down into the packages, never back up. Tooling enforces each boundary named here, which is why a misplaced file fails `pnpm lint` instead of waiting for review.

## The runtime

A browser tab loads the UI bundle from `src/ui/index.tsx`, and that bundle starts the worker bundle built from `src/worker/index.ts`. `src/ui/util/promiseWorker.ts` starts it as a `SharedWorker` where the browser has one, so several tabs share one league, and as a dedicated `Worker` otherwise, in which case `src/worker/util/beforeView.ts` keeps a league open in one tab at a time. A second instance of the worker bundle, started from `src/ui/util/collegeCompute.ts`, plays college weeks ahead of the pro calendar so the main worker does not wait for them.

The worker owns all league state. Each league is its own IndexedDB database named `league<lid>`, opened by `src/worker/db/connectLeague.ts`, and a separate meta database opened by `src/worker/db/connectMeta.ts` lists the leagues. The UI thread holds only what it renders, and it asks the worker for everything else, which keeps long simulations from freezing the page.

`pnpm dev` builds both bundles with the rolldown setup in `tools/build/` and `tools/watch/` and serves them on port 3000, and `pnpm run build` writes a production build to `build/`. Workspace packages export their TypeScript source and have no build step of their own, since the bundler, the type checker and vitest all resolve them through the pnpm workspace.

## Packages and layers

```mermaid
flowchart TD
	subgraph app["App at the repository root"]
		ui["src/ui<br/>screens, routing, copy"]
		worker["src/worker<br/>api, views, core, db"]
		common["src/common<br/>shared types, constants, STORE_DEFS"]
	end
	contract["@fne/contract<br/>routes and registries"]
	uipkg["@fne/ui<br/>components, tokens, charts"]
	college["@fne/college<br/>college engine"]
	football["@fne/football<br/>root, ./sim, ./scouting"]
	kernel["@fne/kernel<br/>math, stats, seeded random"]

	ui -. "messages typed by the registries" .- worker
	ui --> common
	worker --> common
	ui --> contract
	ui --> uipkg
	ui -->|"root and ./scouting only"| football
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

| Layer           | Owns                                                                                                                                     | May import                                             |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `@fne/kernel`   | Statistics, math, formatting, ranges, hashes, promise queues, seeded random generators and the stream registry `RandomPurpose`           | nothing                                                |
| `@fne/football` | Positions, ratings, stats and models, the game engine `GameSim` in `./sim` and the scouting estimator in `./scouting`                    | `@fne/kernel`                                          |
| `@fne/college`  | Recruiting, college rosters, schedules, standings, rankings, awards and the path from college to the draft, as functions over plain data | `@fne/football`, `@fne/kernel`                         |
| `@fne/contract` | The route table and the `ViewPayloads`, `WorkerApi`, `WorkerMainApi` and `UiApi` registries                                              | `@fne/football`, `@fne/kernel`                         |
| `@fne/ui`       | Presentational components, design tokens and chart marks that render only their props                                                    | `@fne/kernel`                                          |
| `src/worker`    | League state and storage, commands in `api/`, one query per screen in `views/`, the league engine in `core/`, storage in `db/`           | every package, `src/common`                            |
| `src/ui`        | Screens, routing, the app's own components and all screen copy in `copy.json`                                                            | every package except `@fne/football/sim`, `src/common` |
| `src/common`    | Types, constants and the store table that both halves of the app share                                                                   | packages only, never `src/worker` or `src/ui`          |

Each package has a `README.md` that lists its entries, what it may import, a usage example and where its tests are. A package exposes only the entries in the `exports` field of its `package.json`, so a path such as `@fne/football/src/sim/game/Play.ts` cannot be imported from outside it.

### How the direction is enforced

`pnpm lint-deps` runs `tools/lintDeps.ts`, which checks every import in `packages/` and `src/` against the rules in `.dependency-cruiser.cjs`. Rules at severity `error` fail at once. The one `warn` rule, `src-cycle`, counts import cycles inside `src` and fails only when the count rises above `tools/lintDeps.baseline.json`, so cycles that already exist are tolerated while their number can only fall.

| Rule                                                                                                                          | What it stops                                                                                                                   |
| ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `package-imports-app`                                                                                                         | A package importing `src/`, `tools/` or `analysis/`                                                                             |
| `kernel-imports-package`, `leaf-imports-beyond-kernel`, `contract-imports-beyond-football`, `college-imports-beyond-football` | A package importing a package above it in the graph                                                                             |
| `package-cycle`                                                                                                               | Any import cycle inside or between packages                                                                                     |
| `common-imports-worker-or-ui`                                                                                                 | `src/common` importing either half of the app                                                                                   |
| `ui-imports-worker`, `worker-imports-ui`                                                                                      | The UI and the worker importing each other, even for a type                                                                     |
| `ui-imports-football-sim`                                                                                                     | The UI importing the game engine, which runs only in the worker                                                                 |
| `executive-deep-import`, `executive-imports-own-entry`, `executive-testing-in-production`, `executive-tool-deep-import`       | Code outside `src/worker/core/executive` reaching past its six entry points, and production code importing its test kits        |
| `college-deep-import`, `draft-deep-import-college`, `college-imports-draft`                                                   | Code outside `src/worker/core/college` reaching past `core/college/index.ts`, and the college module depending on the pro draft |

Inside the app, code imports from the module that owns what it needs, such as `src/worker/core/draft/selectPlayer.ts` or `src/worker/util/g.ts`, and never through a folder that only re-exports other folders. A domain folder may still have one entry that is its public face, as `core/college/index.ts` and the executive entries do, because that entry is part of the domain and not a shortcut across domains.

`eslint.config.js` adds the rules that an import graph cannot see.

| Rule                    | Where it applies                                                                                     | What it stops                                                                                                                                                          |
| ----------------------- | ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Math.random` write ban | All production code except `src/worker/util/generateFaceWith.ts`                                     | Assigning `Math.random`, since every rule takes an `rng` instead and only the face adapter swaps the global, because facesjs has no `rng` option                       |
| `Math.random` read ban  | `src/worker/core/executive/hooks/`, `kernel/memory.ts`, `gm/seasonReview.ts`, `owner/jobSecurity.ts` | Executive code drawing from the shared stream, which would make league results depend on whether the executives were consulted                                         |
| College storage         | All of `src/` outside `COLLEGE_STORE_ALLOWED`                                                        | Naming a college store (`collegeTeams`, `collegeSeasons`, `collegeWeeks`, `collegeRosters`) or `PLAYER.COLLEGE`, since only the college module touches college storage |
| Players store           | All of `src/` outside `PLAYERS_STORE_CHECKED`                                                        | Opening the `players` store by name, which goes around the cache and the merged stores that hide college rows                                                          |
| Inline copy             | `packages/ui/src`, the screens in `COPY_FROM_CATALOG`                                                | A literal `label`, `title`, `tip`, `note`, `placeholder` or `aria-label`, since screen copy lives in `src/ui/copy.json`                                                |
| `no-explicit-any`       | Production code                                                                                      | `any`, which is an error outside tests                                                                                                                                 |

A file that must break one of these rules for a reason, such as a module that has been checked to skip college rows, is added to the named allow list in `eslint.config.js` with that reason, never silenced inline.

### Where a new file goes

| The new code                                                   | Goes in                                                                                      |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| A pure function with no game knowledge                         | `packages/kernel/src/`                                                                       |
| A football rule or model that takes data and returns data      | `packages/football/src/` under `model/`, `players/`, `stats/` or `sim/`                      |
| A change to how a play is simulated                            | `packages/football/src/sim/` or `sim/game/`                                                  |
| A pure college rule                                            | `packages/college/src/<job>/`                                                                |
| A college rule that reads or writes storage                    | `src/worker/core/college/io/` or `runtime/`, with pro adapters in `ports/`                   |
| A league rule that reads `g` or the database                   | `src/worker/core/<domain>/`                                                                  |
| A command the UI runs                                          | `src/worker/api/<domain>.ts`                                                                 |
| The data of one screen                                         | `src/worker/views/<viewId>.ts`, or a folder of that name when it has sections                |
| A screen                                                       | `src/ui/views/<ViewId>/index.tsx`                                                            |
| A product component that knows FNE data, such as an avatar     | `src/ui/components/domain/`                                                                  |
| A component that renders only props and could serve any screen | `packages/ui/src/<layout, text, controls, data, charts or identity>/`                        |
| A type both the UI and the worker read                         | `src/common/`, in a file named after what it describes, or the package that owns the concept |
| A route or a registry type                                     | `packages/contract/src/`                                                                     |
| Words a player reads                                           | `src/ui/copy.json`                                                                           |
| A test helper or fixture builder                               | `src/test/` and `src/test/fixtures/`, never the production tree                              |
| A dev tool or generator                                        | `tools/`, and calibration scripts in `analysis/`                                             |

## The contract between the UI and the worker

The UI and the worker exchange messages through `promise-worker-bi`, and `@fne/contract` gives each message a type without either side importing the other. The four registries in `packages/contract/src/registry.ts` start as empty interfaces, and the side that owns each implementation fills its registry with `declare module "@fne/contract"` next to that implementation.

| Registry        | Filled by                                                                              | Used by                                 |
| --------------- | -------------------------------------------------------------------------------------- | --------------------------------------- |
| `ViewPayloads`  | `src/worker/views/viewPayloads.ts`, from the return type of every worker view's `load` | Screens, through `View<"viewId">`       |
| `WorkerApi`     | `src/worker/api/index.ts`, from its `api` object                                       | `toWorker` in `src/ui/util/toWorker.ts` |
| `WorkerMainApi` | Every domain file in `src/worker/api/`                                                 | The `main` category of `WorkerApi`      |
| `UiApi`         | `src/ui/api/index.ts`, from its `api` object                                           | `toUI` in `src/worker/util/toUI.ts`     |

A screen loads its data through the view manager in `src/ui/util/viewManager.tsx`, which sends the view id, the URL parameters and the update events to `runBeforeLeague` (or `runBeforeGlobal` outside a league) in `src/worker/api/session.ts`. That handler finds the worker view of the same id, runs its `processInputs` and `load`, and returns the payload, which the screen reads with the type `View<"viewId">`. A button runs a command with `toWorker("main", name, param)`, and a command that changes data tells every open screen with `toUI("realtimeUpdate", [updateEvents])`, after which each screen asks its view again and the view's `load` decides from the events whether anything changed.

```mermaid
sequenceDiagram
	participant Screen as Screen in src/ui/views
	participant VM as viewManager.tsx
	participant Session as api/session.ts
	participant View as worker view
	participant Api as api domain file
	participant Core as core and db

	Screen->>VM: route changes
	VM->>Session: toWorker main runBeforeLeague
	Session->>View: processInputs, then load
	View->>Core: read through idb.cache and idb.merged
	View-->>Screen: payload typed by ViewPayloads
	Screen->>Api: toWorker main setNote
	Api->>Core: write through idb.cache
	Api-->>VM: toUI realtimeUpdate with update events
	VM->>Session: runBeforeLeague again with the events
	Session->>View: load decides whether to return new data
	View-->>Screen: new payload, or nothing when unchanged
```

### How a worker API domain registers

The worker's commands are grouped by domain into files such as `src/worker/api/notes.ts`, each of which exports one handler object and adds its type to `WorkerMainApi`.

```ts
export const notesApi = {
	clearNotes,
	setNote,
};

type NotesApi = typeof notesApi;

declare module "@fne/contract" {
	interface WorkerMainApi extends NotesApi {}
}
```

`src/worker/api/index.ts` merges every domain with `assembleDomains` from `src/worker/api/assemble.ts` and assigns the result to a constant typed `WorkerMainApi`. The compiler checks the merge from both sides. When two domains define the same handler name, `assembleDomains` fails to compile with a `definedTwice` error that names the handler, because `Object.assign` would otherwise keep only the last one in silence. When a domain file adds its type to `WorkerMainApi` but is left out of the call, the merged object lacks its handlers and the typed assignment fails. `src/worker/index.ts` dispatches each incoming `[category, name, param]` message to `api[category][name]`, and throws when the name does not exist.

## Inside the worker

| Folder              | Holds                                                                                                                                                                                                                 |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/worker/api/`   | Commands, one file per domain, each a handler object registered as described above. Handlers take one parameter and the `Conditions` of the calling tab                                                               |
| `src/worker/views/` | One query per screen, each a `defineView({ id, processInputs, load })` from `src/worker/util/defineView.ts`, named after its view id in `routeInfos`                                                                  |
| `src/worker/core/`  | The league engine by domain, such as `game`, `phase`, `season`, `draft`, `player`, `team`, `trade`, `freeAgents`, `finances`, `scouting`, `college` and `executive`. This is the code that reads `g` and the database |
| `src/worker/db/`    | The connection, the cache, the merged stores and the migrations                                                                                                                                                       |
| `src/worker/util/`  | Worker-wide state and helpers, such as `g.ts` (the league's settings and state), `local.ts` (session state), `toUI.ts`, `lock.ts` and `sim.ts` (the run loop state)                                                   |
| `src/worker/data/`  | Static tables the worker loads, such as default colleges and countries                                                                                                                                                |

### Storage and the cache

`STORE_DEFS` in `src/common/storeDefs.ts` is the only table of the league's object stores. Each entry gives the row type, the key path, the IndexedDB indexes, how the cache holds the store and which export sections carry it in a league file, and from that one table come the `LeagueDB` type in `src/common/leagueDb.ts`, store creation in `src/worker/db/createStores.ts`, the cache's store and index lists and the export and import lists. The table lives in `src/common` because the export screen in the UI needs the store names too.

Game code reads and writes through `idb.cache`, an in-memory copy of the rows a running season touches (`src/worker/db/Cache.ts`), and the cache flushes its dirty rows to IndexedDB at phase changes and on auto save. The class is one chain in which each file extends the one before it, `CacheBase.ts` (fill status), `CacheIndexes.ts` (index upkeep), `CacheRecords.ts` (reads, writes and dirty tracking) and `CacheFlush.ts` (writing to IndexedDB), and `idb.ts` creates the cache on first use because the flush imports `idb.ts` back. `GET_DATA` in `src/worker/db/cacheLoaders.ts` says which rows of each cached store load when a league opens, such as only the current season's schedule. History that the cache does not hold is read through `idb.merged` (`src/worker/db/merged/`), whose stores merge the cache with `idb.league` and prefer the cached row, so a view never has to know where a row lives. College rows sit in the same `players` store with `tid` equal to `PLAYER.COLLEGE`, and both the cache and the merged stores leave them out of pro reads, which is why the players store rule in `eslint.config.js` exists.

### Migrations

FNE is a new game with no leagues from before it, so a new league database is created whole from `STORE_DEFS` by `createStores.ts`, at `LEAGUE_DATABASE_VERSION` from `src/common/constants.ts`. That version starts at 80 (`FIRST_LEAGUE_DATABASE_VERSION`) rather than 1, because the schema grew from a database that already stood at 80 and IndexedDB refuses to open a database at a lower version than the one stored, which would lock out every league created before the reset. When a league is opened whose stored version is older than `LEAGUE_DATABASE_VERSION`, `connectLeague.ts` calls `upgradeLeagueDatabase` in `src/worker/db/migrations/index.ts`, which refuses anything older than `FIRST_LEAGUE_DATABASE_VERSION` and runs every migration in `MIGRATIONS` newer than the stored version, oldest first, inside the upgrade transaction. The list is empty until FNE changes its own schema. `index.test.ts` checks that it is sorted and ends at `LEAGUE_DATABASE_VERSION`, and `src/worker/db/createStores.test.ts` checks that a new database has every store and index of `STORE_DEFS`. League files import only in the current format, which `build/files/league-schema.json` describes and which carries `LEAGUE_DATABASE_VERSION` in its `version` field.

## The game loop

### Phases

A season is a cycle of phases, the `PHASE` constant in `src/common/constants.ts`. `newPhase` in `src/worker/core/phase/newPhase.ts` moves the league from one phase to the next by running the handler for the new phase and then `finalize.ts`, which records the phase, advances scouting, flushes the cache, runs scheduled events and refreshes the open screens.

```mermaid
stateDiagram-v2
	direction LR
	PRESEASON --> REGULAR_SEASON
	REGULAR_SEASON --> AFTER_TRADE_DEADLINE
	AFTER_TRADE_DEADLINE --> PLAYOFFS
	PLAYOFFS --> DRAFT_LOTTERY
	DRAFT_LOTTERY --> DRAFT
	DRAFT --> AFTER_DRAFT
	AFTER_DRAFT --> RESIGN_PLAYERS
	RESIGN_PLAYERS --> FREE_AGENCY
	FREE_AGENCY --> PRESEASON
```

| Phase                      | Handler in `src/worker/core/phase/` | What it does                                                                                                                                                                            |
| -------------------------- | ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PRESEASON` (0)            | `newPhasePreseason.ts`              | Starts the new season, adds a ratings row and develops every player with the head coach's development skill and training plan, sets the AI training plans and the owners' budget shifts |
| `REGULAR_SEASON` (1)       | `newPhaseRegularSeason.ts`          | Builds the schedule, makes sure the user's team has a head coach, sets the owners' objectives and announces the user's goals                                                            |
| `AFTER_TRADE_DEADLINE` (2) | `newPhaseAfterTradeDeadline.ts`     | Runs the `onTradeDeadline` executive hook, after which trades are closed                                                                                                                |
| `PLAYOFFS` (3)             | `newPhasePlayoffs.ts`               | Seeds the playoff series and schedules the first playoff day                                                                                                                            |
| `DRAFT_LOTTERY` (4)        | `newPhaseBeforeDraft.ts`            | Gives the awards, runs the season-end and season-review hooks, closes the college season and promotes its draft class, retires players and sets the draft order                         |
| `DRAFT` (5)                | `newPhaseDraft.ts`                  | Brings in the draft class and the draft order when the lottery did not set it                                                                                                           |
| `AFTER_DRAFT` (6)          | `newPhaseAfterDraft.ts`             | Creates next year's picks and runs the `onDraftComplete` hook                                                                                                                           |
| `RESIGN_PLAYERS` (7)       | `newPhaseResignPlayers.ts`          | Opens negotiations with the user's expiring players, lets AI teams decide theirs, and brings the undrafted college class in as free agents                                              |
| `FREE_AGENCY` (8)          | `newPhaseFreeAgency.ts`             | Clears cap casualties and fills short rosters, after which `freeAgents.play` in `src/worker/core/freeAgents/play.ts` runs 30 days of signings before the next preseason                 |

`EXPANSION_DRAFT` (-2) and `FANTASY_DRAFT` (-1) are special phases outside the cycle, with handlers of their own in the same folder.

### A day of the season

The play menu in `src/worker/api/playMenu.ts` turns a choice such as one day, one week or until the playoffs into a number of days, and `play` in `src/worker/core/game/play.ts` plays them one at a time while `src/worker/util/sim.ts` holds the state of the run, so the user can stop it between days.

```mermaid
flowchart TD
	menu["playMenu.ts, the user picks how far to play"] --> play["game/play.ts play(numDays)"]
	play --> rosters["check roster sizes"]
	rosters --> deadline{"trade deadline next?"}
	deadline -- yes --> newPhase["newPhase AFTER_TRADE_DEADLINE"]
	deadline -- no --> load["loadTeams.ts reads players and team seasons, applies coach effects"]
	newPhase --> load
	load --> sim["getGameResult.ts builds GameSim with gameSimSettings() and runs it"]
	sim --> write["writePlayerStats, writeTeamStats, writeGameStats"]
	write --> series["updatePlayoffSeries or clinching"]
	series --> dayOver["injuries count down, AI signings and trades, scouting.advanceDay, advanceDay hook"]
	dayOver --> collegeDay["college.onDayOver reveals one college week"]
	collegeDay --> more{"more days and no stop?"}
	more -- yes --> rosters
	more -- no --> finish["schedule empty starts PLAYOFFS, playoffs over starts DRAFT_LOTTERY"]
```

`loadTeams.ts` turns the cached players and team seasons into the plain teams the engine plays, after `coachGameEffects` from the executive coach entry has applied the head coach's scheme and skills. `getGameResult.ts` builds a `GameSim` from `@fne/football/sim` with the settings from `gameSimSettings.ts`, the one place that reads the league's game settings for the engine, and the results go through `writePlayerStats.ts` (stats, injuries and feats), `writeTeamStats.ts` (records, revenue and attendance) and `writeGameStats.ts` (the box score and the news). `college/ports/game.ts` builds a `GameSim` the same way for college games, with `gameSimSettings` overridden by the college rules and a seeded `rng`, and `src/worker/api/exhibitionGame.ts` builds one for exhibition games.

### A play inside GameSim

`GameSim` in `packages/football/src/sim/game/GameSim.ts` holds the state of one game and runs the periods and plays in order, while every rule lives in a module that reads and writes that state. It takes its teams, its `GameSimSettings`, a required `rng`, an optional partial `rules` object and an optional `onPlay` observer as constructor options, so it never touches league state. `rules` overrides members of `GameRules` in `sim/game/host.ts`, whose defaults come from `defaultRules` in `sim/game/rules.ts`, which is how a test fixes a fumble or completion probability without changing the engine.

```mermaid
flowchart TD
	playCall["getPlayType, play calling from the situation and the scheme"] --> start["startPlay creates a Play, logs the snap and values it"]
	start --> run["runPlay dispatches to pass, run, kickoff, punt, field goal, two-point try or kneel"]
	run --> events["each event goes through getStatChanges, recordStat and updateState"]
	events --> clock["the play's seconds come off the clock"]
	clock --> commit["Play.commit settles the down, adjudicates penalties and applies the state"]
	commit --> after["afterPlay runs the clock rules, the onPlay observer, timeouts, the two-minute warning, playing time and injuries"]
	after --> next{"period over?"}
	next -- no --> playCall
	next -- yes --> periods["next period, overtime while tied, then the result"]
```

`Play` in `sim/game/Play.ts` sees the game only through the `PlayHost` interface, the clock lives in `sim/game/clock.ts`, and special teams live in `sim/game/specialTeams/`. `run()` returns the teams with their stat lines, the play-by-play, the scoring summary and the match summary that the worker then writes.

### The draft

The draft lives in `src/worker/core/draft/`. `genOrder.ts` sets the order, `runPicks.ts` makes picks until the user's turn or the end, and `selectPlayer.ts` moves the chosen player to the team with a rookie contract. AI teams choose in `runPicks.ts` by weighing how much a prospect improves the team against his perceived value, adjusted by the team's GM traits. The user's draft boards and mock drafts are stored in the `draftBoards` store through `src/worker/api/draftBoard.ts`, and the AI does not read them.

### The college world feeding the draft

When the `collegeLeague` setting is on, every draft class comes out of a simulated college world of 130 programs, and when it is off, which is the default in `src/common/defaultGameAttributes.ts`, `draft.genPlayers` generates each class instead. The pure engine lives in `@fne/college`, and `src/worker/core/college/` holds its storage in `io/`, its calendar and season runner in `runtime/`, its adapters to pro code in `ports/` and the draft bridge in `draft/`, all reached from outside through `core/college/index.ts`. College games are played in `runtime/season.ts` through `ports/game.ts`, each with its own seeded `rng`, and the pro calendar reveals one college week per pro game day through `college.onDayOver`.

At the end of the pro season `newPhaseBeforeDraft.ts` calls `college.onSeasonOver`, which closes the college season and queues its offseason steps, the first of which marks the players leaving college either for the draft pool or as undrafted. `college.draft.promoteCollegeClass` turns the pool into pro prospects, and in `RESIGN_PLAYERS` `college.draft.enterUndraftedCollegeClass` brings the undrafted graduates in, who then become free agents. College rows live in the `players` store with `tid` equal to `PLAYER.COLLEGE` and in the `collegeTeams`, `collegeSeasons`, `collegeWeeks` and `collegeRosters` stores, and their writes join the pro cache flush so both save in one transaction.

### Scouting estimates

A player's true ratings never reach the screen. The estimator in `@fne/football/scouting` turns true ratings, a prior by age and position and the reports a team has paid for into an estimated value with a range, and `src/worker/core/scouting/` is its IO side, which creates the live estimator in `estimate/liveEstimator.ts`, stores the reports on each player, schedules AI reports and advances with the days and phases. `src/worker/core/player/format/ratings.ts` formats ratings through the user's team estimate, so views receive `ovrRange` and `potRange` instead of exact numbers, and `resetScoutingState` clears the estimate cache when a league closes. The prior table `packages/football/src/generated/scoutingPriorTable.ts` is frozen, because regenerating it moves the seeded league fingerprint.

### Executives

Every team has a GM, an owner and a head coach, stored together in the `executives` store with a `role` field, and their code lives in `src/worker/core/executive/`, which outsiders reach through six entry points, `index.ts`, `gm/`, `owner/`, `coach/`, `meetings/` and `view/`. `kernel/` holds the seeded attribute engine, tenures, memories, the write queue and the staff context, `hooks/` holds the reactions to league events and `text/` the names, bios and quotes. The owner sets objectives at the start of each regular season, judges them after the playoffs and can fire the GM, the head coach shapes game plans, player development and the depth chart and acts through the training screen, and the user can meet any of them. `docs/owners-coaches.md` describes the owner and coach system in depth.

The engine calls the executives only through `runHook` in `hooks/index.ts`, at the trade deadline, after trades and signings, after the draft, at season end and every game day. A failing hook is logged and the game plays on as if the executives were off, except `onSeasonReview`, which must fail its phase change because a half-applied review would leave some firings done and others not. `resetExecutiveState` clears the executives' caches when a league closes.

## Randomness and determinism

The packages never call `Math.random` on their own. Every rule in `@fne/football` and `@fne/college` that draws takes an `rng` argument of the `Rng` type from `@fne/kernel` and draws only from it, and `GameSim` takes its stream as an option, so a seeded stream replays the same game or college season. Every pro, exhibition and All-Star game plays on its own stream, `gameRng` in `src/worker/core/game/gameRng.ts`, keyed by the league seed, the game id and `RandomPurpose.game`, so a game replays alone from its id and a bug report can name it. A forced result in God Mode searches the streams of later attempts of the same game. The rest of the league engine in `src/worker/core` still draws from the global `Math.random` through `src/common/random.ts`, including the injury type and length that the season rolls after a game, so a whole league is reproducible only when a run seeds `Math.random` once at its start, as `seedMathRandom` in `src/test/simProfile.ts` does for the harness and the golden fingerprint.

Systems whose draws must not depend on how much else the league drew use seeded streams of their own. `streamFor(purpose, seed, eid, ...keys)` in `packages/kernel/src/random.ts` derives a stream from the league seed (`g.get("scoutingSeed")`), a person and a purpose number from `RandomPurpose`, and the executives reach it through `src/worker/core/executive/kernel/rng.ts`. College work derives its streams with `deriveSeed(seed, CollegeStream.name, ...)` and runs them with `withSeededStream` from `@fne/college`. A purpose number or stream name is part of every saved league's history, so it never changes and a new stream takes a new one.

Faces follow the same rule. `src/worker/util/generateFaceWith.ts` is the one place that swaps the global `Math.random`, for one synchronous facesjs call with a given `rng`, because facesjs has no `rng` option, and eslint bans the swap everywhere else. On screen, `src/ui/util/flatFace/fromFace.ts` is the one adapter from a stored face to the flat portrait engine in `src/ui/util/flatFace/engine.js`, which draws from a kernel stream seeded by the face, so a player looks the same on every screen and in every session.

Two checks pin the result. `src/test/golden.test.ts` plays seeded `GameSim` runs (3 games with seed 7 and 200 games with seed 11) and compares a digest of their output and the number of random draws with `src/test/golden.json`, and `pnpm golden` (`tools/gm-harness/golden.ts`) plays three seasons of a neutral league with seed 1 and compares its fingerprint with the `neutral3x1` entry of the same file. A refactor that moves either one has changed the game, however clean it looks, and `UPDATE_GOLDEN=1` re-pins them only when the change is meant.

## Copy

Every word a player reads lives in `src/ui/copy.json`, read through `copy` and `fill` in `src/ui/copy.ts`, and follows `docs/ux-writing.md`. Concepts shown on more than one screen sit under `terms`, so their label and tooltip change together, and strings with variables use `{{name}}` placeholders filled by `fill`. The inline copy rule in `eslint.config.js` fails a literal label or title in the screens it covers and in `@fne/ui`, and `tools/lib/copyLint.test.ts` checks the catalog itself, failing on tooltips over 15 words or ending in a period, on filler phrases, on players called he or she and on any key no code reads. `@fne/ui` holds no words of its own and receives the strings it prints from `configureUiStrings` in `src/ui/copy.ts`.

## The design system

`@fne/ui` is the design system, made of components that render only their props, chart marks and the tokens in `packages/ui/src/tokens.scss`, which name roles such as `--canvas`, `--surface`, `--ink` and `--line` once for both themes. Each component keeps its SCSS partial beside it, `packages/ui/src/index.scss` lists the partials in cascade order, and `public/css/light.scss` imports that list, with `public/css/dark.scss` compiling the same rules to the night values. The styles of the screens not yet on the pattern of Screens stay in `public/css/` and use the same tokens, and product components that know FNE data, such as the one `Avatar`, live in `src/ui/components/domain/`. The `/design` route, present only in development builds, shows every component.

## Screens

Every screen is built one way, so whoever has read one screen can read them all, and moving an old screen onto the pattern is mechanical work instead of a redesign. A screen is a `PageHeader`, then its sections as `Panel`s in the `Grid`, then one `Table` per list, all from `@fne/ui`, and no file in `src/ui/views` sets `className`, because a screen that styles itself drifts away from the system the first time someone tweaks it. The screens built from the user's mockups (College, CollegePrograms, CollegeProgram, CollegeDraftClass, Office, Settings, DraftBoard, the match center and Player) are the reference, Free agents and Team finances are the two worked migrations, and the Screen tab of `/design` shows the anatomy with fixture data. `docs/screens.md` lists every route with its status and splits the remaining work.

The header comes first. `PageHeader` takes the title, a `meta` line for the one state that limits the page, such as free agency being closed, the facts as labeled pairs through `facts`, and the `actions`, where the team and season selectors (`TeamSelect`, `SeasonSelect`) come first and buttons follow. A page about one player, team, program, coach or game uses `EntityHeader` instead, because it carries the portrait or logo, a summary and the tabs. Both headers report their title through `PageTitleContext`, and the app turns it into the browser tab's title and the label of the back link that returns to the page, so a screen states its title once. A screen with no header at all, such as the league list, calls `usePageTitle` itself.

The sections follow. Each is a `Panel` titled in the domain's words of `docs/ux-writing.md`, with its content starting under the title, `flush` when it holds a table, and its width from `span` or a `GridColumn`. An action that changes one panel sits in that panel's `actions`, beside what it changes. A list is one `Table`, whose columns sort when they have a `sortValue` and `useColumnSort` orders the rows, with the pager from `usePages` once the list can pass about 50 rows. When the list filters, a `FilterBar` sits inside the same panel above the table, with a `SearchField` in its `search` slot and `Select`, `Segmented` or `CheckboxGroup` after it. Charts and marks come from `@fne/ui` too, and a color that carries meaning repeats words that already say it, as `Text` with the `worse` tone does around "Over the cap by $3.1M".

| File           | Holds                                                                             |
| -------------- | --------------------------------------------------------------------------------- |
| `index.tsx`    | The default export the view loader imports, and the composition of the page       |
| `useXState.ts` | The screen's local state, such as its filters or its open tab, when it has any    |
| `columns.tsx`  | The columns of its tables, or `columns.ts` when no cell renders a component       |
| other `.tsx`   | One file per large section or second page, such as `Signings.tsx` or `Budget.tsx` |

The words of a screen live in its own section of `src/ui/copy.json`, named after it, and a concept shown on several screens is spread from `terms`, tooltip included. This is the market page of Free agents, trimmed to its anatomy.

```tsx
const MarketPage = ({ props }: { props: Props }) => {
	// Filters live in useFreeAgentsState.ts, the one hook for the screen's local state
	const state = useFreeAgentsState();
	const { table, shown, total } = useMarket({ props, state });
	return (
		<Page>
			{/* The title also names the tab and the back link; facts are labeled pairs, tips included */}
			<PageHeader
				title={copy.freeAgents.title}
				facts={[
					{
						...copy.terms.rosterNeeds,
						value: needsText(props.market.positions),
					},
				]}
			/>
			<Grid>
				<GridColumn span={9}>
					{/* One panel per section, flush around its table */}
					<Panel
						title={copy.freeAgents.panels.available}
						meta={fill(copy.freeAgents.panels.shownOfTotal, { shown, total })}
						flush
					>
						{/* Filters sit above the list they narrow, search first */}
						<FilterBar search={<NameSearch state={state} />}>
							<AffordableFilter state={state} />
						</FilterBar>
						{/* Table with sortable columns from columns.tsx, then the pager */}
						{table}
					</Panel>
				</GridColumn>
				<GridColumn span={3}>
					<RecentSignings players={props.market.players} />
				</GridColumn>
			</Grid>
		</Page>
	);
};
```

The old title bar (`useTitleBar`) and the old `DataTable` have no place in the pattern. Every feature either found a home in the header, the panel or the table, or was dropped for the reason given.

| `useTitleBar` feature                     | Where it went                                                                                                                                                           |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `title`                                   | The header's title, which also names the tab and the back link                                                                                                          |
| `hideBar` (119 of 122 screens)            | Gone with the bar                                                                                                                                                       |
| `dropdown` (team, season and view fields) | `TeamSelect`, `SeasonSelect` or `Select` first in the header's `actions`, and a switch between views as `Tabs` or `Segmented`. The previous and next arrows are dropped |
| `jumpTo`, `jumpToSeason`                  | Dropped, because every screen with a bar to show them hid it, and the sidebar holds the same destinations                                                               |
| `moreInfoSeason`, `moreInfoTid`           | Dropped for the same reason, and because the UI rules reject "more" menus on a full page                                                                                |
| `customMenu`                              | Dropped for the same reason                                                                                                                                             |
| `hideNewWindow` and the new window link   | Dropped, never visible, and the browser opens any link in a new window                                                                                                  |
| `titleLong` (1 use)                       | Dropped, the header's title is the tab's title                                                                                                                          |
| Dropdown labels in the tab title          | Dropped, the header shows the selections beside its title                                                                                                               |

The counts below are of the 13 tables in the 18 files that import `DataTable`, 5 of which hide its controls.

| `DataTable` feature                                          | Tables | Where it went                                                                                                                                             |
| ------------------------------------------------------------ | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sorting                                                      | 13     | `Table` with `sortValue` and `useColumnSort`                                                                                                              |
| Row tints through `classNames`                               | 7      | `isSubject` for the user's own row and `selection` for the chosen one. Other tints are dropped, since color alone may not carry meaning                   |
| Title above the table                                        | 7      | The `Panel` title                                                                                                                                         |
| Search box                                                   | 8      | The `search` slot of `FilterBar`, on lists long enough to search                                                                                          |
| Column filters with a query syntax (`>50`, `!CHI`, `QB\|WR`) | 8      | Dropped, a syntax that needs a help page. A screen offers the filters its list needs in its `FilterBar`, and Advanced player search keeps its own builder |
| Customize columns                                            | 8      | Dropped, a screen chooses its columns, and `hideEmptyColumns` removes the ones with nothing to show                                                       |
| Download spreadsheet (CSV)                                   | 8      | Dropped from tables, since the Tools menu exports players and leagues                                                                                     |
| Reset table and the saved table settings                     | 8      | Dropped with the settings they reset                                                                                                                      |
| Sticky header and first column                               | 9      | Built into `Table`                                                                                                                                        |
| Pagination                                                   | 5      | `usePages` and the pager at 50 rows, with no rows-per-page choice                                                                                         |
| Drag to reorder                                              | 2      | The `reorder` prop of `Table`                                                                                                                             |
| Bulk select and bulk actions                                 | 2      | A column of `Checkbox`es in the screen's `columns.tsx`, with the action in the panel's `actions`                                                          |
| Footer and totals row                                        | 1      | `total` on a column                                                                                                                                       |
| `small`, `striped`, `nonfluid`                               | 6      | `dense`, while stripes give way to the thin separators of the system                                                                                      |
| `rankCol`, `superCols`, `showRowLabels`, `hideHeader`        | 0      | Dropped                                                                                                                                                   |

ESLint holds the line. `eslint.config.js` runs the `fne/screen-pattern` rule of `tools/lib/screenLintRules.js` over `src/ui`, which bans imports of `react-bootstrap`, the old `DataTable` and `useTitleBar`, and `className` in `src/ui/views` except on the SVG elements of the art files listed under `svgArt`, such as the field diagram of the match center. `tools/screen-allowlist.json` lists, per rule, the files not yet migrated. A listed file that no longer breaks its rule fails lint, and so does a missing, unsorted or repeated entry when the config loads, so the list can only shrink, and moving a screen means deleting its lines from the list.

`pnpm shots --port <n> --out <dir>` photographs the result. It serves `build/` the way smoke does, creates the same league and saves one full-page PNG at 1440 px per route, with `--only` and part of a route pattern from `routeInfos`, such as `free_agents` or `/l/:lid/player/`, to narrow the routes, and `--reuse` to keep the league of the last run, so shots taken before and after a change show the same players. It builds nothing, so `pnpm run build` comes first, and it shares its browser and league code with smoke through `tools/smoke/browser.ts`. A long run can catch the sidebar drawn over the page on a few routes, so a shot that differs only there is taken again with `--only`.

## Testing

Tests live beside the code as `*.test.ts`, and browser tests as `*.test.browser.ts(x)`. `vitest.config.ts` defines three projects. The `football` project runs app tests with the worker loaded, the `packages` project runs package tests without the worker, and the `browser` project runs component tests in headless Chromium.

| Command          | Runs                                                                                                                                                               |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm test:fast` | Every test except `*.sim.test.ts`, for the edit and run loop                                                                                                       |
| `pnpm test:sim`  | Only the `*.sim.test.ts` files, which build leagues or play hundreds of games                                                                                      |
| `pnpm test`      | Both tiers and the browser project                                                                                                                                 |
| `pnpm golden`    | The three-season league fingerprint                                                                                                                                |
| `pnpm bench`     | The calibration bench, 400 games judged rate by rate against nflverse (`--full` for 2,000)                                                                         |
| `pnpm smoke`     | A production build in headless Chromium, creating a league and visiting every route in `routeInfos`, failing on any error not in `tools/smoke/known-failures.json` |
| `pnpm shots`     | One full-page PNG at 1440 px per route of the current build, for before and after comparisons                                                                      |
| `pnpm perf`      | Three seeded one-season runs and the gzipped size of what `index.html` preloads                                                                                    |

A test file that takes more than about ten seconds is renamed `*.sim.test.ts`. Test files share a worker (`isolate: false`), so `src/test/isolation.ts` runs `resetTestState` from `src/test/resetState.ts` before and after each file, which restores `g`, `local`, the IndexedDB globals, `Math.random`, spies, timers, promise queues and every module memo, and package tests get the same through `src/test/isolatePure.ts`. A module that keeps state between calls must add its reset there. `g` is restored per module instance, because a file that calls `vi.resetModules` gives every later file in the worker a new copy of it. The fast tier shuffles files and tests with a printed seed, so a missing reset fails loudly, and `--sequence.seed=n` replays the order. `TEST_RANDOM_SEED=n` gives every file the same seeded `Math.random`, which finds tests that depend on unseeded draws. Shared fixture builders live in `src/test/fixtures/`, such as `teamOf`, `standingOf`, `gameOf` and `seasonDocOf` in `college.ts`, and helpers such as `withSeededRandom` live in `src/test/helpers.ts`.

### The calibration bench

`pnpm bench` plays seeded games through `GameSim` and compares 174 rates, such as the pass rate on 3rd and long or the share of fourth downs that are punts, with the nflverse targets in `analysis/calibration-football/bench/rates.ts`, which `bench/build-rates.ts` writes from `targets.json` and a test keeps in step with it. Each rate passes when the simulation lands within three standard errors of the difference between its own sample and the nflverse one, so the tolerance shrinks from the 400-game quick mode to the 2,000-game `--full` mode, with a floor per unit for rates whose error is close to zero. The bench prints one PASS or FAIL line per rate and exits non-zero when any rate fails, which makes it the check an engine change runs once before it is handed back.

The speed comes from splitting the games into slices that depend on nothing but their index and the seed. A slice is a pod of four teams of a cached league playing 102 games among themselves, with the teams aging one season after every 17 games, and it draws from its own stream derived from the seed. Worker threads play the slices, `os.availableParallelism()` minus one at most and `BENCH_WORKERS` to lower it, and `bench/merge.ts` joins the results in slice order, so the totals are the same with one worker as with fourteen. The leagues are generated once and stored under `node_modules/.cache/fne-calibration/`, keyed by a hash of the generator sources and the seed, so any edit under `src/worker`, `src/common`, `packages` or `data` regenerates them on the next run. The workers run the league engine in plain Node, with the shims of `bench/nodeShims.ts` standing in for what `src/test/setup.ts` gives a test, and `bench/jsonHooks.ts` adds the import attribute that bare JSON imports need. `simulate` in `analysis/calibration-football/sim/calibrationSim.ts` stays as it is, because `src/test/golden.test.ts` pins its output.

## The health ratchet

`pnpm lint-dead` runs knip twice with the config in `knip.ts`. The first run treats the tests as entries and fails on unused files, exports, types, dependencies and duplicate exports. The second run, `--production`, leaves the tests out, so an export that only a test reaches fails too, unless the file also uses it itself or it carries `/** @internal */` with the reason a test needs it, which is how test resets and switches are kept. Anything knip cannot see, such as the module augmentation in `src/worker/views/viewPayloads.ts`, is listed in `ignore` with its reason.

`pnpm health` runs `tools/health.ts`, which measures the code and compares it with `tools/health.baseline.json`, and `pnpm lint` runs it with ESLint, the TypeScript build, `lint-deps`, `lint-dead` and the generated-file input check. The gated metrics are `any` and `as unknown as` casts, `@ts-expect-error` and `eslint-disable` comments, import cycles (from `tools/lintDeps.baseline.json`), dependencies per package, files over 800 lines and functions over 20 and over 50 lines per layer. Lines per layer are recorded but never gated, because a feature may add lines.

The check fails when any gated number rises. `pnpm health --update` writes the current numbers to the baseline, which is how a change that lowers a number locks in the gain. A rise is allowed only with `pnpm health --update --allow-increase="reason"`, which records the metric, the old and new values and the reason under `allowances` in the baseline, so every increase carries its justification in the repository. `--tests` and `--perf` add the test and simulation timings to the report.

## Recipes

### Add a screen

1. Add the route to `packages/contract/src/routeInfos.ts`, mapping each URL pattern to a new view id such as `"/l/:lid/depth_report": "depthReport"`.
2. Write the worker view in `src/worker/views/depthReport.ts` as `export default defineView({ id: "depthReport", processInputs, load })`, where `processInputs` turns `RouteParams<"depthReport">` into inputs and `load` returns the payload, or nothing when the update events do not concern it.
3. Export the view under its id from the worker view registry that `src/worker/views/viewPayloads.ts` and `src/worker/api/session.ts` read, after which `ViewPayloads` includes its payload type with no further step.
4. Write the screen in `src/ui/views/DepthReport/index.tsx` the way Screens describes, typed with `View<"depthReport">` from `@fne/contract`, and add its loader to `viewLoaders` in `src/ui/views/index.ts`, whose type fails to compile until every view id has one.
5. Put its words in `src/ui/copy.json` under a key named after the screen, and add a menu entry in `src/ui/util/menuItems.tsx` if the screen belongs in a menu.
6. Run `pnpm smoke`, which visits the new route. A route parameter that smoke cannot fill gets a value in `VIEW_PARAMS` in `tools/smoke/leagueIds.ts`.

### Add a worker command

1. Write the handler in the domain file it belongs to, such as `src/worker/api/notes.ts`, taking one parameter and optionally the caller's `Conditions`, and add it to that file's handler object.
2. For a new domain, create `src/worker/api/<domain>.ts` exporting a `<domain>Api` object with the `declare module "@fne/contract"` block that extends `WorkerMainApi`, and add the object to the `assembleDomains` call in `src/worker/api/index.ts`. The compiler fails if the call leaves it out or if a handler name already exists in another domain.
3. Put the logic itself in the owning module under `src/worker/core/`, so the handler stays a thin entry.
4. After a write, call `toUI("realtimeUpdate", [updateEvents])` with the events that describe the change, so open screens reload.
5. Call it from the UI with `toWorker("main", "handlerName", param)`, which is typed from the contract.

### Add a store

1. Add an entry to `STORE_DEFS` in `src/common/storeDefs.ts` with its row type, `keyPath`, any IndexedDB `indexes`, a `cache` definition if game code reads it often and a `file` definition with its export sections if league files carry it.
2. When the store is cached and not `startsEmpty`, add its loader to `GET_DATA` in `src/worker/db/cacheLoaders.ts`, which fails to compile without one.
3. When the store travels in league files, add its description under `leagueParts` in `src/ui/copy.json`, which `src/ui/views/NewLeague/LeaguePartPicker.tsx` demands for every labeled file store.
4. Add a migration that creates it for existing leagues, as the next recipe describes. New leagues get the store from `createStores.ts`, which reads the table.

### Add a migration

1. Raise `LEAGUE_DATABASE_VERSION` in `src/common/constants.ts` by one, from `FIRST_LEAGUE_DATABASE_VERSION` to a literal for the first migration.
2. Create `src/worker/db/migrations/<version>-<what-it-does>.ts` exporting `migration`, a `Migration` from `types.ts` with that `version` and a `run(context)` that changes the database through `context.db` and `context.transaction`. For a new store, export `createStore` from `src/worker/db/createStores.ts` and call it with the store's name, so existing leagues get the key path and indexes of its `STORE_DEFS` entry, the same as new ones.
3. Import it in `src/worker/db/migrations/index.ts` and append it to `MIGRATIONS`, keeping the list in version order.
4. Add a test next to it that opens a database at the previous version with the rows the migration changes, connects with `connectLeague` and checks the result, and run the tests in `src/worker/db/`. When the change also alters what a league file holds, update the schema in `tools/build/generateJsonSchema.ts`.

### Add a package

1. Create `packages/<name>/` with a `package.json` named `@fne/<name>`, `"private": true`, `"type": "module"` and `"exports": { ".": "./src/index.ts" }`, listing the packages it uses as `workspace:*` dependencies.
2. Add `packages/<name>/tsconfig.json` extending `../../tsconfig.package.json` with a `references` entry for each package it imports, and add the package to the `references` of the root `tsconfig.json`.
3. Add its import rule to `.dependency-cruiser.cjs`, saying which packages it may import, and add it to the root `package.json` dependencies as `workspace:*` if the app imports it.
4. Write `packages/<name>/README.md` with what it owns, its entries, what it may import, an example and its tests.
5. Run `pnpm install`, then `pnpm health --update --allow-increase="new package @fne/<name>"`, since the new package adds dependency metrics to the baseline.

### Add a random stream

1. For a stream keyed by a number, take the next free number in `RandomPurpose` in `packages/kernel/src/random.ts` and draw with `streamFor(RandomPurpose.name, seed, eid, ...keys)`, adding keys that tell moments apart such as the season.
2. For a college stream, add a name to `CollegeStream` in the same file and derive the seed with `deriveSeed(seed, CollegeStream.name, ...)`, running the rule in `withSeededStream`.
3. Never reuse or renumber an existing purpose or name, because every saved league's history depends on it, and pass the resulting `rng` down instead of touching `Math.random`.

### Add a setting

1. Add the field to the `GameAttributesLeague` type and its default to `defaultGameAttributes` in `src/common/defaultGameAttributes.ts`, wrapping it with `wrapFromStart` when its value can change from season to season.
2. If the settings form edits the value as stored, add its key to `gameAttributeKeys` in `src/common/gameAttributeKeys.ts`, which `src/worker/views/settings.ts` reads.
3. Add a row to the section it belongs to in `src/ui/views/Settings/sections/`, with its type and any validator, and its name and description under `settings.items` in `src/ui/copy.json`.
4. Read it in the worker with `g.get("name")`. If the engine needs it, read it in `src/worker/core/game/gameSimSettings.ts` and add it to `GameSimSettings` in `packages/football/src/sim/game/settings.ts`. Existing leagues pick up the default when they load, so a migration is needed only to change values that old leagues stored.

### Add copy

1. Add the string to `src/ui/copy.json` under the key of the screen that shows it, or under `terms` when several screens show the same concept.
2. Write it by `docs/ux-writing.md`, with titles as noun phrases, tooltips of 15 words or fewer with no final period, and no he or she for players.
3. Read it with `copy.screen.key`, and with `fill(copy.screen.key, { name })` when it has `{{name}}` placeholders. `tools/lib/copyLint.test.ts` fails when a key is not read anywhere.

### Add a generated table

1. Write the generator under `analysis/calibration-football/` (or `tools/scouting/` when it measures generated leagues), writing its output with `generatedOutput` and `writeGenerated` from `analysis/calibration-football/generated.ts` and a header from `generatedHeader`, so the file records the checksums of its inputs.
2. Add the script and its output file name to `GENERATORS` in `tools/genFootball.ts`, in an order that respects what it reads.
3. Run `pnpm gen:football` to write `packages/football/src/generated/<table>.ts`, export what the engine reads from the package entry that needs it, and check the result with `pnpm gen:football --check`.
4. Never edit a generated file by hand, and treat a change to a table the engine reads as a change to the game, which moves the golden digests.
