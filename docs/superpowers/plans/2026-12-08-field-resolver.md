# Field Resolver Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** `GameSim` can resolve every pass and run on Gridiron's field engine, and a report compares it with the sampled resolver.

**Architecture:** A DOM-free package `@fne/field` runs one snap from a plain setup. `GameSim` gains an optional `PlayResolver` and keeps all bookkeeping, and a worker adapter turns FNE players and calls into a field setup and the outcome back into a `SnapResult`.

**Tech Stack:** TypeScript (strict, `noUncheckedIndexedAccess`), vitest, pnpm workspace.

**Spec:** `docs/superpowers/specs/2026-12-08-field-engine-design.md`

**Source of the moved code:** `/Users/brian/Develop/projects/fne-3d/packages/sim/src` (called SRC below, never edited).

## Global Constraints

- Without a resolver `GameSim` behaves as today. `src/test/golden.test.ts` passes with no change to `golden.json`.
- `@fne/football` never imports `@fne/field`, and `@fne/field` imports only `@fne/kernel`. The UI receives no rating.
- The field runs at one fixed step of 1/120 s and is deterministic for a given setup and seed.
- Functions are 20 lines or fewer in new code. Moved code keeps its expressions and the order of its random draws, and enters the health baseline with a reason.
- Relative imports carry `.ts`, no `any`, no `Math.random`, no em dashes, comments only for a non-obvious why.
- Every task ends with `pnpm lint` and `pnpm test` passing.
- Commits go on the worktree branch only, with conventional messages in English.
- Tasks 1 to 3 add a new package and can start now. Tasks 4 to 6 start after stage 1 of `feat/coaching-staff` is merged, because it changes the same engine files and takes `RandomPurpose` 10.

## Review Focus

- A snap on the offense's own 1 books a safety and places nobody beyond the end line (Task 2).
- A snap at the opponent's 1 books a touchdown when the ball crosses (Task 2).
- A position group short through injuries still fields eleven distinct players (Task 5).
- A play that never ends is closed as a tackle after 25 simulated seconds (Task 2).
- A two point try resolves through the same path from the 2 (Task 4).

---

### Task 1: The `@fne/field` package

**Files:**

- Create: `packages/field/package.json`, `packages/field/tsconfig.json`, `packages/field/README.md`, `packages/field/src/index.ts`
- Create (copied from SRC, same relative paths): `types.ts`, `types/*`, `core/{constants,live,math,rng,text,units}.ts`, `ai/{behaviors,contact,contact.tuning}.ts`, `movement/{ball,move,movement.tuning,steer}.ts`, `data/{concepts,playbook,roster,schemes}.ts`, `playcall/book.ts`, `plays/scrimmage.ts`, `plays/scrimmage/{art,coverage,lineup,pass,protection,run,throw}.ts`
- Modify: `tsconfig.json`, `tools/health/files.ts` (add `"packages/field"` to `LAYERS`), `tools/health.baseline.json`, `.dependency-cruiser.cjs`
- Test: `packages/field/src/book.test.ts`

**Interfaces:**

- Produces: `@fne/field` exporting `ALL_PLAYS`, `ALL_DCALLS`, `FORMS`, `offenseBook`, `defenseBook`, `OFF_SCHEMES`, `DEF_SCHEMES` and the types `Position`, `PlaybookEntry`, `DCall`, `FormId`, `ReplayFrame`.

- [x] **Step 1: Write the failing test**

```ts
test("every play uses a formation with eleven spots", () => {
	for (const play of ALL_PLAYS) {
		expect(FORMS[play.form].p).toHaveLength(11);
	}
	expect(new Set(ALL_PLAYS.map((p) => p.id)).size).toBe(ALL_PLAYS.length);
});
```

- [x] **Step 2:** Run `pnpm vitest run packages/field`. Expected FAIL, the package does not exist.

- [x] **Step 3: Copy the files and cut the links to Gridiron's rules**

Three cuts, and nothing else changes behaviour. `core/units.ts` loses `special` and its imports of punt, kick and kneel. In `plays/scrimmage.ts` the `finishScrim` call goes, so `p.finish` only does `p.over = true; p.res = r`, which removes Gridiron's holding and interference. Any remaining import of `rules/`, `core/flow.ts`, `core/post.ts`, `core/game.ts` or `playcall/{offense,defense,scheme,scout,ratings}.ts` is a type import or is deleted with its caller.

- [x] **Step 4:** Fix the `noUncheckedIndexedAccess` errors with `!` where a loop bound or a fixed table already guarantees the index. Add the dependency rule `field-imports-beyond-kernel`, modelled on `kernel-imports-package`.

- [x] **Step 5:** Run `pnpm install && pnpm vitest run packages/field && pnpm health --update --allow-increase="field engine moved from Gridiron" && pnpm lint`. Expected PASS.

- [x] **Step 6:** Commit `feat(field): add the field engine package`.

---

### Task 2: Resolve one snap

**Files:**

- Create: `packages/field/src/snap/{types.ts,state.ts,resolve.ts,outcome.ts}`, `packages/field/src/testing/setup.ts`
- Modify: `packages/field/src/plays/scrimmage/throw.ts` (store the nearest defender as `p.cover` and a breakup as `p.broken`), `packages/field/src/ai/contact.ts` (record when a block is shed), `packages/field/src/index.ts`
- Test: `packages/field/src/snap/resolve.sim.test.ts`

**Interfaces:**

- Consumes: `mkScrim(state, play, call, mirror)`, `place`, `setUnit`, `stepLive(state, dt)` from Task 1.
- Produces:

```ts
export type FieldRatings = { spd: number; thr: number; hands: number; elu: number; blk: number; shed: number; tkl: number; cov: number; kick: number };
export type FieldPlayer = FieldRatings & { id: number; num: number; name: string; pos: Position };
export type SnapSetup = {
	offense: readonly FieldPlayer[]; // slot order QB RB X Z S/FB TE LT LG C RG RT
	defense: readonly FieldPlayer[]; // four rushers, three second level, two corners, two safeties
	play: PlaybookId;
	coverage: DCallId;
	mirror: 1 | -1;
	yardLine: number; // yards from the offense's own goal line
	toGo: number;
	down: number;
	seed: number; // an integer, anything else throws
	box?: "heavy" | "base" | "light"; // added in Task 3
	goDownAt?: number; // added in Task 3
};
export type SnapKind = "run" | "scramble" | "complete" | "incomplete" | "throwaway" | "interception" | "sack";
export type SnapEnd = "tackled" | "outOfBounds" | "touchdown" | "safety" | "touchback" | "incomplete";
export type SnapOutcome = {
	kind: SnapKind;
	end: SnapEnd;
	yards: number; // from scrimmage, for an interception up to the catch and not clipped to the field
	carrier: number | undefined;
	passer: number | undefined;
	target: number | undefined;
	defender: number | undefined;
	tacklers: number[]; // empty on a touchdown
	airYards: number | undefined;
	lateral: number; // yards to the offense's right of the ball, at the catch point or at the line
	returnYards: number | undefined; // can be negative
	defended: boolean;
	timeToThrow: number | undefined;
	blocks: { id: number; won: boolean }[];
	frames: ReplayFrame[]; // the last one shows how the play ended
};
export const resolveSnap: (setup: SnapSetup) => SnapOutcome;
```

- [x] **Step 1: Write the fixture and the failing tests.** `testing/setup.ts` exports `testSetup(over?: Partial<SnapSetup>): SnapSetup` with every rating 0.76, speeds taken from `data/roster.ts` by position, `yardLine: 25`, `toGo: 10`, `down: 1`.

```ts
const run = ALL_PLAYS.find((p) => p.kind === "run")!.id;
const seeds = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

test("the same setup and seed give the same snap", () => {
	expect(resolveSnap(testSetup({ seed: 7 }))).toEqual(
		resolveSnap(testSetup({ seed: 7 })),
	);
});

test("a thousand snaps all end inside the field", () => {
	for (const seed of seeds(1000)) {
		const play = ALL_PLAYS[seed % ALL_PLAYS.length]!.id;
		const { yards, frames } = resolveSnap(testSetup({ seed, play }));
		expect(yards).toBeGreaterThanOrEqual(-25);
		expect(yards).toBeLessThanOrEqual(75);
		expect(frames.length).toBeLessThanOrEqual(1301);
	}
});

test("from the opponent's one, a gain is a touchdown", () => {
	for (const seed of seeds(200)) {
		const out = resolveSnap(
			testSetup({ seed, play: run, yardLine: 99, toGo: 1 }),
		);
		expect(out.yards >= 1).toBe(out.end === "touchdown");
	}
});

test("on the own one, a loss into the end zone is a safety", () => {
	for (const seed of seeds(200)) {
		const out = resolveSnap(testSetup({ seed, play: run, yardLine: 1 }));
		expect(out.yards <= -1).toBe(out.end === "safety");
	}
});
```

- [x] **Step 2:** Run `pnpm vitest run packages/field/src/snap`. Expected FAIL, `resolveSnap` is not defined.

- [x] **Step 3: Implement `resolveSnap`.** `state.ts` builds a fresh `GameState` per call, so no state survives between snaps. Place the units, put every player on `pre`, halt them and call `p.snap()`, as `stepPre` does in SRC `core/flow.ts:107-114`. Call `stepLive` with 1/120 until `p.over`, and after 3000 steps finish as a tackle where the carrier is. A pass block is won when the rusher has not shed it by the throw, the sack or 2.5 s, whichever is first. A run block is won when it still holds as the carrier crosses the line of scrimmage.

- [x] **Step 4:** Run `pnpm vitest run packages/field && pnpm lint`. Expected PASS.

- [x] **Step 5:** Commit `feat(field): resolve a single snap`.

---

### Task 3: FNE's personnel, fronts and going down

**Files:**

- Modify: `packages/field/src/data/{playbook.ts,concepts.ts,schemes.ts}`, `packages/field/src/types/{base.ts,playbook.ts}`, `packages/field/src/plays/scrimmage/lineup.ts`, `packages/field/src/core/live.ts`, `packages/field/src/snap/types.ts`
- Test: `packages/field/src/personnel.test.ts`

**Interfaces:**

- Produces: formation `jumbo` (slot Z is a second tight end on the line, slot S/FB a second back); `FORMS_BY_PERSONNEL: Record<"11" | "21" | "22", FormId[]>`; `SnapSetup.box?: "heavy" | "base" | "light"`; `SnapSetup.goDownAt?: number`.

- [x] **Step 1: Write the failing tests**

```ts
const books = Object.keys(OFF_SCHEMES).flatMap((off) =>
	(["11", "21", "22"] as const).map((group) => [off, group] as const),
);

test.each(books)("the %s book can run and pass from %s", (off, group) => {
	const plays = offenseBook({ scheme: { off, def: "singleHigh" } }).filter(
		(p) => FORMS_BY_PERSONNEL[group].includes(p.form),
	);
	expect(plays.filter((p) => p.kind === "pass").length).toBeGreaterThanOrEqual(
		2,
	);
	expect(plays.filter((p) => p.kind === "run").length).toBeGreaterThanOrEqual(
		2,
	);
});

test("a carrier told to go down gains no more than that", () => {
	for (let seed = 1; seed <= 300; seed++) {
		expect(
			resolveSnap(testSetup({ seed, play: run, goDownAt: 5 })).yards,
		).toBeLessThanOrEqual(5);
	}
});
```

- [x] **Step 2:** Run `pnpm vitest run packages/field/src/personnel.test.ts`. Expected FAIL.

- [x] **Step 3:** Add `jumbo`, the passes `iform_flat`, `iform_post`, `jumbo_boot` and `jumbo_leak` and the runs the test asks for, each in `CORE_PLAYS` when a scheme lacks them. `"21"` is `["iform"]`, `"22"` is `["jumbo"]`, `"11"` is every other formation. A heavy box brings the strong safety to 7 yards and a light box drops both linebackers to 6. A three man front needs no new code, because the adapter puts an outside linebacker in the fourth rusher slot. `goDownAt` ends the play as tackled with no tackler, and a carrier who is already past that gain when he gets the ball goes down where he is.

- [x] **Step 4:** Run `pnpm vitest run packages/field && pnpm lint`. Expected PASS.

- [x] **Step 5:** Commit `feat(field): play FNE personnel groups and fronts`.

---

### Task 4: The resolver seam in `GameSim`

A snap with `goDownAt` can still book a longer gain or a touchdown, when the catch itself is past that spot, and booking accepts it.

**Files:**

- Create: `packages/football/src/sim/game/{resolver.ts,resolved.ts}`
- Modify: `packages/football/src/sim/game/{GameSim.ts,goDown.ts,statChanges.ts,playEvents.ts,stateTransition.ts}`, `packages/football/src/sim/index.ts`
- Test: `packages/football/src/sim/game/resolved.test.ts`

**Interfaces:**

- Produces:

```ts
export type SnapInput = {
	playType: "pass" | "run";
	o: TeamNum;
	offense: PlayersOnField;
	defense: PlayersOnField;
	defensiveCall: DefensiveCall;
	field: { scrimmage: number; down: number; toGo: number };
	goDownAt: number | undefined;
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

`GameSimOptions` gains `resolver?: PlayResolver`.

- [ ] **Step 1: Write the failing tests** with `makeTeams` and `TEST_SETTINGS` from `testing/fixtures.ts`

```ts
const sevenYards: PlayResolver = ({ offense }) => ({
	kind: "run",
	carrier: offense.RB![0]!,
	yds: 7,
	lane: "middle",
	scramble: false,
	tacklers: [],
	outOfBounds: false,
	blocks: new Map(),
});

test("books what the resolver returns", () => {
	const { playByPlay } = playGame(SEED, sevenYards);
	const runs = playByPlay.filter((e) => e.type === "run");
	expect(runs.length).toBeGreaterThan(30);
	for (const e of runs) {
		expect(e.yds).toBeLessThanOrEqual(7);
	}
});

test("a two point try asks the resolver from the 2", () => {
	const seen: number[] = [];
	const spy: PlayResolver = (input) => (
		seen.push(input.field.scrimmage),
		sevenYards(input)
	);
	for (let seed = 1; seed <= 20; seed++) {
		playGame(seed, spy);
	}
	expect(seen).toContain(98);
});
```

```ts
test("a carrier who goes out of bounds stops the clock without a draw", () => {
	const out: PlayResolver = (input) =>
		({ ...sevenYards(input), outOfBounds: true }) as SnapResult;
	const stopped: boolean[] = [];
	playGame(
		SEED,
		out,
		({ playType, clockStopped }) =>
			playType === "run" && stopped.push(clockStopped),
	);
	expect(stopped).not.toContain(false);
});
```

`playGame(seed, resolver, onPlay)` is the helper in `GameSim.test.ts` with the two extra options.

- [ ] **Step 2:** Run `pnpm vitest run packages/football/src/sim/game/resolved.test.ts`. Expected FAIL.

- [ ] **Step 3:** `resolved.ts` exports `doResolvedPass(sim)` and `doResolvedRun(sim)`, and `GameSim.doPass` and `doRun` call them when a resolver is set. They keep the order of `pass.ts` and `run.ts` (lineups, pre-snap penalties, defensive call, penalties on the play, `addEvent`, scoring or tackle, play-by-play) and the fumble draws, including the dropback fumble before the resolver is asked. They skip the sack, scramble, target, air yards, completion, lane, location, pass defended and interception return draws, which the result supplies. Yards go through `sim.currentPlay.boundedYds`, except an interception's `yds` and `returnYds`, which stay unclipped so a pick in the end zone still places the touchback (the field reports `end: "touchback"` and may report a negative return). The `rus` and `pssCmp` events gain an optional `outOfBounds`, and when it is set `stateTransition.ts` stops the clock without drawing. A pass event may have no target, for a throwaway. A scramble is booked as `handoff` and `run` by the quarterback.

- [ ] **Step 4:** Run `pnpm vitest run packages/football src/test/golden.test.ts`. Expected PASS with `golden.json` unchanged.

- [ ] **Step 5:** Commit `feat(sim): let a resolver decide scrimmage snaps`.

---

### Task 5: The worker adapter

`resolveSnap` throws unless the setup holds 22 different player ids, so a position group short through injuries is filled inside `offenseSlots` and `defenseSlots`, before the call.

**Files:**

- Create: `src/worker/core/game/fieldResolver/{index.ts,ratings.ts,ratingNorms.ts,slots.ts,calls.ts,result.ts}`
- Modify: `packages/kernel/src/random.ts` (`field` in `RandomPurpose`, with the first number free after the coaching staff merge), `packages/kernel/src/random.test.ts`, `package.json`, `src/test/engine/calibrationLeague.ts` (`initGameSim` takes an optional `resolver`)
- Test: `src/worker/core/game/fieldResolver/index.test.ts`

**Interfaces:**

- Consumes: `resolveSnap`, `SnapSetup`, `offenseBook` (Tasks 2 and 3); `PlayResolver`, `SnapInput` (Task 4).
- Produces: `createFieldResolver(options: { seed: number; playbooks: [OffenseScheme, OffenseScheme]; onSnap?: (outcome: SnapOutcome, input: SnapInput) => void }): PlayResolver`; `offenseSlots(field: PlayersOnField): PlayerGameSim[]`; `defenseSlots(field: PlayersOnField): PlayerGameSim[]`.

- [ ] **Step 1: Write the failing tests**

```ts
test.each(allThreeFormations)(
	"fields eleven distinct players a side",
	(field) => {
		expect(new Set(offenseSlots(field.off)).size).toBe(11);
		expect(new Set(defenseSlots(field.def)).size).toBe(11);
	},
);

test("a defense short of corners still fields eleven", () => {
	expect(
		new Set(defenseSlots({ ...nickel, CB: [], S: fiveSafeties })).size,
	).toBe(11);
});

test("a whole game runs to the end on the field and its yards add up", async () => {
	await genLeague();
	const resolver = createFieldResolver({
		seed: 1,
		playbooks: ["proStyle", "airRaid"],
	});
	const result = (
		await initGameSim([0, 1], true, undefined, resolver)
	).sim.run();
	for (const t of result.team) {
		const sum = (key: string) =>
			t.player.reduce((total, p) => total + p.stat[key]!, 0);
		expect(sum("recYds")).toBe(sum("pssYds"));
	}
});
```

- [ ] **Step 2:** Run `pnpm vitest run src/worker/core/game/fieldResolver`. Expected FAIL.

- [ ] **Step 3: Ratings.** A field rating is `fieldMean + z * 0.055`, clamped to 0.5 and 0.97, and speed is `baseSpeed[position] + z * 0.16`, where `z` is the player's composite against the mean and deviation of starters at that position. `fieldMean` is the value in `makeTeam` (`data/roster.ts`), and 0.055 and 0.16 are the spreads it draws. `ratingNorms.ts` holds the means and deviations measured on a generated league. Sources are `thr` from `passingAccuracy`, `hands` from `catching`, `elu` from `rushing`, `blk` from `passBlocking` on passes and `runBlocking` on runs, `shed` from `passRushing` or `runStopping`, `tkl` from `tackling`, `cov` from `passCoverage`, `kick` from `kickingAccuracy`, `spd` from `speed`.

- [ ] **Step 4: Slots and calls.** Offense is `[QB, RB0, WR0, WR1, third, TE0, OL0..4]` where `third` is WR2 for 11, RB1 for 21, and for 22 slot WR1 holds TE1 and `third` is RB1. Defense with four linemen is `[DL0..3, LB..., CB..., S...]`, with the nickel corner in the third second level slot, and with three linemen the fourth rusher is the last linebacker. Playbooks map `westCoast` to `westCoast`, `airRaid` to `vertical`, `spread` to `spread`, `proStyle` to `pro`, `powerRun` to `power`. Coverage is drawn from `c3, c1` (one high), `c2, c4` (two high), `mike, will, fire, sfire` (one high blitz), `tblitz, qblitz` (two high blitz), and `front` becomes `box`. The play is drawn from the team's book among those of the snap's type whose formation is in `FORMS_BY_PERSONNEL` for the group on the field, preferring a depth that fits the distance to go.

- [ ] **Step 5: Result and seed.** `lateral` beyond 3.5 yards is `left` or `right`, otherwise `middle`, and lanes split at 1.5, 3.5 and 7 yards. Each snap's seed is the integer `streamSeed(RandomPurpose.field, seed, snapIndex)`, and `resolveSnap` throws on anything else. A sack whose outcome names no tackler, which only the time limit can produce, credits the rusher nearest the quarterback.

- [ ] **Step 6:** Run `pnpm vitest run src/worker/core/game packages/kernel && pnpm lint`. Expected PASS.

- [ ] **Step 7:** Commit `feat(worker): resolve snaps with the field engine`.

---

### Task 6: Compare the two resolvers

**Files:**

- Create: `src/test/engine/fieldCompare.calibration.test.ts`, `docs/superpowers/notes/field-vs-sampled.md`

**Interfaces:**

- Consumes: `genLeague`, `initGameSim`, `createFieldResolver`.

- [ ] **Step 1:** Write the opt-in test (`CALIBRATE=1`, as `advancedStats.calibration.test.ts` does). For each resolver it plays 400 random matchups and prints points per team, completion rate, yards per attempt, yards per carry, sack rate, interception rate and pass share. It then plays 200 games for each of six matchups spread from even to most lopsided by team `ovr`, and prints the stronger team's win share under each resolver.

- [ ] **Step 2:** Run `CALIBRATE=1 pnpm vitest run src/test/engine/fieldCompare.calibration.test.ts`. Expected PASS with the table printed. A field snap that throws or never ends is a bug in Task 2 or 5.

- [ ] **Step 3:** Copy the table into the note with the NFL targets from `analysis/calibration-football/bench/rates.ts`, and state which rates and matchups miss the gate in the spec. Two known gaps to look at first are play action passes, sacked 13 to 20 percent of the time on the field, and 22 personnel, whose only passes are play action.

- [ ] **Step 4:** Commit `test(sim): compare the field and sampled resolvers`.

## After stage 1 of the coaching staff reaches `main`

These tasks were built before that merge, on the owner's instruction to keep going. After it, merge `main`, delete `build/files/league-schema.json` (it gains the `oc` and `dc` roles and is never regenerated while a copy exists), keep `RandomPurpose.field` at 12, run `CALIBRATE=1 pnpm vitest run src/test/engine/fieldRatingNorms.calibration.test.ts` if ratings changed, and run `pnpm health` because both branches edit the baseline.

## Next plans

The second plan puts a live game on screen in 2D, with the `GameSim` generator, the worker session, the play sheet and the tracks. The third adds the 3D view on `@fne/field3d`. Both are written after Task 6, because the numbers it prints may change what the field engine needs first.
