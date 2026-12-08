# Field engine and 2D and 3D match views

Football Never Ends decides each snap by sampling outcomes, so it has no routes, matchups or positions to show, and a coach could only choose between a pass and a run. Gridiron, the 3D football sim in the `fne-3d` repository, moves all 22 players, so using it as a second way of resolving a snap inside `GameSim` gives the user a game to watch and play calls that cause results.

## Intent

The owner wants one game offered as a 2D or a 3D simulation, integrated with the design system and the game logic, with much more realism and advanced statistics, built so that it can keep growing. The match view has to let the user watch the way an NFL coordinator does, looking at the trenches, the formation and the receivers, with route concepts that put one defender in conflict (the reference is https://www.youtube.com/watch?v=I8ROwTZh2dM). The game will also gain roles with permissions, among them head coach in the NFL and in college, each with its own gameplay.

## Program

The work is three projects. Each one ships something usable and has its own design, and only the first is designed in detail here.

| Slice                | Delivers                                                                           | Starts when                             |
| -------------------- | ---------------------------------------------------------------------------------- | --------------------------------------- |
| 1. Field exhibition  | An exhibition with real rosters that the user coaches live or watches, in 2D or 3D | This design is approved                 |
| 2. League games      | The user's own league games are coached or watched on the field engine and count   | Slice 1 ships and the gate below passes |
| 3. Roles and careers | Permissions by role, and a head coach career in the NFL and in college             | After slice 2                           |

Roles are being designed separately in `docs/coaching-staff.md` on `feat/coaching-staff`, whose second stage is a head coach career. That document owns the roles, and this one owns live decisions and the match views. It currently leaves out calling plays live and has no college career, which the owner has asked for, so both have to be reconciled there. Coordinators own the offensive and defensive schemes in that design, so slice 2 reads the playbook and the coverage lean from them.

## Slice 1

### Goals

An exhibition game between two real FNE rosters plays its scrimmage snaps on the field engine, and the user coaches it live, making the decisions without controlling any player, or only watches it, in 2D or 3D with the marks a coordinator would look for. The box score, play-by-play, expected points and win probability come from the code that produces them today.

### Non-goals

League games, roles, substitutions, a game plan, spoken commentary, kicks resolved on the field and Gridiron's own menus and overlays are all outside this slice.

### Anti-goals

The slice fails, even if it runs, when it introduces a second set of football rules, shows something on a scrimmage snap that did not happen, sends a player rating to the screen, moves the existing golden digests, or makes a 2D user download three.js.

## Approaches

Three approaches were compared on 2026-12-08, and the owner picked the first.

**Field engine for the games the user watches or coaches, `GameSim` sampling for the rest.** What is on screen is what happened. The cost is two resolvers to calibrate against the same targets, and tracking measures such as separation exist only for field games. In 200 Gridiron games with no calibration against the NFL, points per team were 26.3 against a target of 22.6, completions 69.5% against 65.0%, yards per attempt 8.4 against 7.1, yards per carry 5.0 against 4.3, sacks 5.7% against 5.8% and interceptions 2.2% against 2.2%.

**Add concepts and matchups to the sampled engine.** One engine and league-wide advanced statistics, but every play's resolution has to be rebuilt and recalibrated, and the 3D view would still have to reproduce results it did not produce.

**Only illustrate sampled results.** The cheapest, and it cannot support coaching. A seed search reproduced 75% of 236 real scrimmage snaps within 4 seconds, and kicks and penalties were not attempted.

## Design

### One game, two resolvers

`GameSim` keeps everything that makes a game, which includes the pass or run decision, lineups, penalties, fumbles, injuries, fatigue, the clock, timeouts, overtime, stat crediting, play-by-play and play valuation. It gains an optional resolver for scrimmage snaps. Without one it behaves exactly as today, and `src/test/golden.test.ts` passing with no new digests is the proof that extracting the seam changed no random draw.

```ts
export type SnapInput = {
	offense: PlayersOnField;
	defense: PlayersOnField;
	playType: "pass" | "run";
	// The play and coverage the user chose, absent when the AI calls
	play?: string;
	coverage?: string;
	defensiveCall: DefensiveCall;
	field: FieldState;
	// Late in a game the carrier goes down at this gain instead of running on
	goDownAt?: number;
	snapIndex: number;
};

type Blocks = Map<PlayerGameSim, { won: boolean }>;
type Ending = { tacklers: PlayerGameSim[]; outOfBounds: boolean };
type Throw = {
	qb: PlayerGameSim;
	target: PlayerGameSim;
	defender: PlayerGameSim;
	airYds: number;
	loc: PassLocation;
};

export type SnapResult = { blocks: Blocks } & (
	| (Ending & {
			kind: "run";
			carrier: PlayerGameSim;
			yds: number;
			lane: RunLane;
			scramble: boolean;
	  })
	| (Ending & Throw & { kind: "complete"; yds: number })
	| (Ending & Throw & { kind: "interception"; returnYds: number })
	| (Throw & { kind: "incomplete"; defended: boolean })
	| { kind: "throwaway"; qb: PlayerGameSim; loc: PassLocation }
	| {
			kind: "sack";
			qb: PlayerGameSim;
			sacker: PlayerGameSim;
			beaten: PlayerGameSim | undefined;
			yds: number;
	  }
);

export type PlayResolver = (input: SnapInput) => SnapResult;
```

The booking code turns a `SnapResult` into the same `Play.addEvent` and `playByPlay.logEvent` calls that `doPass` and `doRun` make today, which is why expected points, the match center and `pnpm bench` need no second implementation. The one extension is a pass event without a target, for a throwaway that only the field produces. A pass block counts as won when the rusher has not shed it by the throw, the sack or 2.5 seconds, the window ESPN uses for its pass block win rate, and a run block when the blocker is still engaged as the carrier crosses the line.

### Who decides what on a field snap

The field decides everything the viewer sees between the snap and the whistle, so `GameSim` skips on field snaps the draws that would contradict it. The interception return and its tackler, going out of bounds (which stops the clock), the pass location or run lane and a defended pass all come from the field. Game management decisions, such as a carrier going down short to run out the clock, are handed to the field before the snap. Gridiron's own holding and pass interference are removed, because penalties belong to `GameSim`, and a nullified play is shown and then flagged.

Fumbles remain `GameSim` draws. One that follows a run or a catch is appended to the track from the booked result, with the ball coming loose at the tackle and the recovering player ending on the booked spot, while one on the dropback replaces the play and is animated the same way.

The completion, sack, interception, scramble and yardage factors of an exhibition act inside the sampled formulas, so they are shown as unavailable, with the reason, when a field game is chosen. Exhibition setup offers that choice beside today's sampled game.

### Live decisions

Before the game the user chooses to call offense, defense, both or neither, the modes Gridiron offers today, and never moves a player. On each snap of a side the user calls, the game stops on a play sheet with the coach's suggestion selected. Offense picks a play from its playbook, chooses between punting, kicking and going for it on fourth down, and kicks or goes for two after a touchdown. Defense picks a coverage and a pressure, and either side can call a timeout between snaps. The sheet keeps Gridiron's play clock, which takes the suggestion when it runs out and can be turned off, and every decision the user does not take is made by the code that makes it today. The opponent's assignments are shown only after the snap.

`GameSim` plays a whole game in one call, through three short loops around `simPlay`. Those loops become a generator that stops before each snap and accepts a decision, and `run()` drains it without decisions, so a sampled game draws the same numbers and the golden digests hold. The worker keeps the live game in memory, receives one decision at a time and answers with the events and the track of that snap, which the match center appends as they arrive. An exhibition writes nothing to a league, which is why live coaching can ship before the calibration gate, and leaving the page ends the game after a warning, as today.

### Packages

| Package        | Comes from                                                             | Holds                                                | May import                  |
| -------------- | ---------------------------------------------------------------------- | ---------------------------------------------------- | --------------------------- |
| `@fne/field`   | The plays, movement, AI and playbook data of Gridiron's `packages/sim` | Resolves one snap and records its track, with no DOM | `@fne/kernel`               |
| `@fne/field3d` | Gridiron's `packages/engine`                                           | Draws a track with three.js                          | `@fne/field`, `@fne/kernel` |

The adapter that maps FNE players, calls and ratings onto the field lives in `src/worker/core/game/fieldResolver/`, so `@fne/football` never imports `@fne/field` and the UI never sees a rating. Gridiron's game loop, clock, drive and scoring rules, scouting log and DOM interface stay behind. The moved code stops being checked for parity with the original single HTML file, gets its own golden record in this repository, and runs at one fixed step of 1/120 s. `fne-3d` stays as it is and receives no further engine work.

The moved code has to meet this repository's rules. With `noUncheckedIndexedAccess` on, the full Gridiron sim reports 567 type errors and the renderer 183, and together they have 36 functions over 20 lines, 7 of them over 50. The errors are fixed on arrival, while the long functions enter the health baseline with a recorded reason, and `tools/health/files.ts` gains the two new layers so they are measured.

### Ratings

The field engine reads nine ratings per player, fewer than FNE keeps, so it has to learn to read a few more.

| Field rating                          | Comes from                                           |
| ------------------------------------- | ---------------------------------------------------- |
| Speed                                 | `speed`, scaled to the range of the position         |
| Throwing                              | `passingAccuracy`, with `passingDeep` on long throws |
| Hands                                 | `catching`                                           |
| Elusiveness                           | `rushing`                                            |
| Blocking, split by pass and run       | `passBlocking`, `runBlocking`                        |
| Block shedding, split by pass and run | `passRushing`, `runStopping`                         |
| Tackling                              | `tackling`                                           |
| Coverage                              | `passCoverage`                                       |
| Route running, new                    | `gettingOpen`, applied at the break                  |
| Read of the field, new                | `passingVision`                                      |
| Pocket movement, new                  | `avoidingSacks`                                      |

`ballSecurity` stays in `GameSim`, which still draws fumbles. Coach effects already scale the composites, so they carry through.

### Personnel and calls

`GameSim` keeps choosing personnel among its three groups, so the field has to play all of them. It assumes at least two wide receivers today, which leaves the group with one wide receiver and two tight ends, and sensible passing plays from two back sets, still to be authored, while a three man front is covered by putting an outside linebacker in the fourth rushing spot. Giving field games their own personnel draw was rejected because the two resolvers could no longer be compared.

Each offense runs one of the five playbooks FNE names (west coast, air raid, spread, pro style and power run). Exhibition teams play with a neutral coach, so exhibition setup picks the playbook, with pro style as the default, and slice 2 passes the head coach's scheme through. The `DefensiveCall` decides the rest, since its front moves players into or out of the box and its shell and blitz select the coverage.

### Tracks

Each snap yields a track made of the frames Gridiron already records for replays (positions, facing and animation of the 22, the ball, the carrier and the landing spot), each player's assignment as the sim actually ran it, and player ids with jersey numbers. Marks come from those assignments and never from Gridiron's pre-snap diagram, which can differ from the play, for instance on a run, where pursuit replaces the drawn coverage. Tracks travel from the worker beside the play-by-play, keyed by snap, so no existing event gains a field. They are sampled at 30 Hz into a transferable buffer, with a budget of 5 MB per game. Each snap draws from its own random stream, keyed by game and snap index under a new `RandomPurpose` number.

### Kicks and penalties

Kickoffs, punts, field goals, tries by kick and kneels stay sampled in this slice, and the view animates them from the booked result, with the ball flying the booked distance and the returner ending on the booked spot. A foul before the snap shows no play.

### Views

Both views sit in the match center's broadcast slot, chosen with a segmented control, and they share its scoreboard, controls, last play card and tabs. 2D is an animated top-down view of all 22 players in SVG. 3D is the broadcast view drawn by `@fne/field3d`, with uniforms from each team's colors and jersey numbers and the logo from its record.

Both offer what the reference video asks a viewer to watch, as marks and labelled numbers with no verdict prose. The user can pause before the snap, show routes, man assignments, zones and rushers, step and slow the play, switch to an all-22 camera, and read rushers against blockers, time to throw and separation in yards at the throw. These tracking numbers belong to the game on screen and never enter season tables.

### Delivery

three.js and `@fne/field3d` load by dynamic import when 3D is chosen, and the service worker excludes that chunk from precache, which today takes every script. The player model (2.6 MB) is served under `/files/` with its MIME type. A credits file names MakeHuman, the source of the base body, and the Carnegie Mellon motion capture database.

### Done when

- `src/test/golden.test.ts` passes unchanged, and the field engine has its own pinned record.
- The same FNE matchups have been run through both resolvers, and their win probabilities and bench rates are reported side by side. This is measured first, because it sizes slice 2.
- `pnpm lint`, `pnpm test`, `pnpm build` and `pnpm smoke` pass, and a browser test switches between 2D and 3D, which the smoke run never does.
- A test compares the track of every field snap with its booked events, and the ball carrier, the yards and the way the play ended agree.
- A 2D session requests no 3D chunk and no model.
- A user can coach offense, defense or both, or watch, from the opening kickoff to the final whistle.
- A snap is resolved in under 100 ms, and a watched game simulated in one go takes under 2 seconds.

## Gate for league games

Field results enter a league only when, on the same seeds, the field resolver passes at least as many of the 174 bench rates as the sampled one, and the win probability of each tested matchup differs by less than 5 points between them. Without the gate a user could gain by choosing whether to watch or simulate a game, and the stats, awards and owner objectives of their players would drift from the rest of the league.

## Seams fixed now for later slices

A coached league game has to survive being closed, so it resumes from a checkpoint taken at the last dead ball, since floating point functions are not identical across browsers and replaying inputs could diverge. Its results are written only at the final whistle.

Roles need one table from role to allowed actions, checked in one place in the worker, because today the API files read `userTid` directly and there is no central guard. The `executives` store already has a `coach` role, college games already run through `GameSim` in `src/worker/core/college/ports/game.ts`, and the missing piece for a college career is a link between the user and a program.

## Left to the builder

The encoding of tracks, the camera set, how marks are drawn, how kicks are animated and the order of the type fixes.

## For the owner to correct

- Live decisions are plays on offense and defense, fourth down, the try after a touchdown and timeouts. Substitutions and a game plan are left for the roles.
- The 5 point margin in the gate is a proposal.
- The player model carries a Nike swoosh, which stays unless the owner asks to remove it from the public repository.
