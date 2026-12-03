import { afterAll, assert, beforeAll, beforeEach, test, vi } from "vitest";
import { PHASE } from "../../../../common/constants.ts";
import type { Phase } from "../../../../common/types/phase.ts";
import {
	closeFakeLeague,
	openFakeLeague,
} from "../../../../test/fakeLeague.ts";
import { resetCache, withSeededRandom } from "../../../../test/helpers.ts";
import { COLLEGE_STORE_NAMES } from "../../../../common/storeDefs.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import local from "../../../util/local.ts";
import { loadNames } from "../../../util/loadNames.ts";
import {
	detach,
	onDayOver,
	onLeagueOpen,
	onSeasonOver,
	onSettingChange,
	settled,
	takeDraftClass,
} from "./calendar.ts";
import { closeSeason } from "./closeSeason.ts";
import { PROGRAMS } from "../../../../common/collegePrograms.ts";
import * as db from "../io/db.ts";
import {
	commitPending,
	discardPending,
	hasPending,
	readAllRecords,
	readRecord,
} from "../io/db.ts";
import { draftContextFor } from "../io/draftContext.ts";
import {
	OFFSEASON_STEPS,
	runOffseason,
	runOffseasonUntil,
} from "./offseason.ts";
import { ROSTER_SIZE, SEASON_WEEKS } from "@fne/college";
import { projectedValues } from "../io/projection.ts";
import * as reveal from "./reveal.ts";
import { revealAll, revealThrough } from "./reveal.ts";
import { breathe } from "./runs.ts";
import * as world from "./world.ts";
import {
	buildWorld,
	PLAYED_WARMUP_SEASONS,
	WARMUP_OFFSEASONS,
	worldTarget,
} from "./world.ts";

const LID = 7831;
const OTHER_LID = 7832;
const SEASON = 2027;
const LEAGUE_SEED = 431;
const PRO_SEED = 11;
const SEEDS = PROGRAMS.slice(0, 8);
const PRO_GAME_DAYS = 17;
const PRO_PLAYOFF_DAYS = 4;
const SHORT_SEASON_DAYS = 5;
const SEASONS_AWAY = 5;
const MOST_WEEKS_SEEN = 10;
const TIMEOUT = 120_000;
const ALL_STEPS = OFFSEASON_STEPS.length;
const DEPART_ONLY = 1;

type Dump = Awaited<ReturnType<typeof dump>>;

let empty: Dump;
let built: Dump;

const dump = async () => ({
	players: await idb.league.getAll("players"),
	stores: await Promise.all(
		COLLEGE_STORE_NAMES.map((store) => idb.league.getAll(store)),
	),
});

const restore = async (snapshot: Dump) => {
	await settled();
	discardPending();
	const names = ["players", ...COLLEGE_STORE_NAMES] as const;
	await Promise.all(names.map((store) => idb.league.clear(store)));
	const tx = idb.league.transaction(names, "readwrite");
	snapshot.players.forEach((p) => void tx.objectStore("players").put(p));
	COLLEGE_STORE_NAMES.forEach((store, i) => {
		snapshot.stores[i]!.forEach(
			(record) => void tx.objectStore(store).put(record as never),
		);
	});
	await tx.done;
};

const at = (season: number, phase: Phase) => {
	g.setWithoutSavingToDB("season", season);
	g.setWithoutSavingToDB("phase", phase);
};

const days = async (count: number) => {
	for (let day = 0; day < count; day++) {
		await onDayOver(SEEDS);
	}
};

const doc = (season: number) => readRecord("collegeSeasons", season);

const finished = async (season: number) =>
	(await doc(season))?.offseasonStep === ALL_STEPS;

beforeAll(async () => {
	await openFakeLeague(LID);
	// The season end asks the pro league about its draft class, which lives in the cache
	await resetCache({});
	local.playerBioInfo = await loadNames();
	g.setWithoutSavingToDB("scoutingSeed", LEAGUE_SEED);
	at(SEASON, PHASE.REGULAR_SEASON);
	empty = await dump();
	await buildWorld(SEASON, SEEDS);
	await commitPending();
	built = await dump();
}, TIMEOUT);

afterAll(async () => {
	await settled();
	discardPending();
	closeFakeLeague();
});

beforeEach(async () => {
	await restore(built);
	g.setWithoutSavingToDB("scoutingSeed", LEAGUE_SEED);
	g.setWithoutSavingToDB("collegeLeague", true);
	at(SEASON, PHASE.REGULAR_SEASON);
});

test("with the setting off the hooks stage and store nothing", async () => {
	await restore(empty);
	g.setWithoutSavingToDB("collegeLeague", false);
	onLeagueOpen(SEEDS);
	await onDayOver(SEEDS);
	await onSeasonOver(SEASON, SEEDS);
	await settled();
	assert.isFalse(hasPending());
	assert.deepStrictEqual(await dump(), empty);
});

test(
	"opening a league without a world builds one for the season and saves it",
	async () => {
		await restore(empty);
		onLeagueOpen(SEEDS);
		await settled();
		assert.isFalse(hasPending());
		assert.deepStrictEqual(await dump(), built);
		assert.strictEqual(await worldTarget(), SEASON);
	},
	TIMEOUT,
);

test(
	"work that was waiting when the league closed is not done afterwards",
	async () => {
		await restore(empty);
		onLeagueOpen(SEEDS);
		detach();
		await settled();
		assert.isFalse(hasPending());
		assert.deepStrictEqual(await dump(), empty);
	},
	TIMEOUT,
);

test("opening a league whose world is ready changes nothing", async () => {
	onLeagueOpen(SEEDS);
	await settled();
	assert.isFalse(hasPending());
	assert.deepStrictEqual(await dump(), built);
});

test("each pro game day reveals one college week", async () => {
	await days(SHORT_SEASON_DAYS);
	assert.strictEqual((await doc(SEASON))!.revealedWeek, SHORT_SEASON_DAYS);
});

test("a pro season and its playoff never reveal more than the college season has", async () => {
	await days(PRO_GAME_DAYS);
	assert.strictEqual((await doc(SEASON))!.revealedWeek, PRO_GAME_DAYS);
	at(SEASON, PHASE.PLAYOFFS);
	await days(PRO_PLAYOFF_DAYS);
	const season = (await doc(SEASON))!;
	assert.strictEqual(season.revealedWeek, SEASON_WEEKS);
	assert.isDefined(season.postseason?.champion);
	assert.isUndefined(season.closed);
});

test("the end of the pro season closes the college season and sets the next rosters", async () => {
	await days(PRO_GAME_DAYS);
	at(SEASON, PHASE.PLAYOFFS);
	await days(PRO_PLAYOFF_DAYS);
	await onSeasonOver(SEASON, SEEDS);
	await settled();
	const season = (await doc(SEASON))!;
	assert.isTrue(season.closed);
	assert.strictEqual(season.offseasonStep, ALL_STEPS);
	const next = (await readRecord("collegeRosters", SEASON + 1))!;
	assert.strictEqual(next.pid.length, SEEDS.length * ROSTER_SIZE);
});

test("the day the last week is revealed reads the draft class ahead, and no earlier day does", async () => {
	const ahead = vi.spyOn(reveal, "warmDraftClass");
	await days(SEASON_WEEKS - 1);
	await settled();
	assert.lengthOf(ahead.mock.calls, 0);
	await days(1);
	await settled();
	assert.deepStrictEqual(ahead.mock.calls, [[SEASON]]);
});

test("a pro season of five game days still ends with the whole college season revealed", async () => {
	await days(SHORT_SEASON_DAYS);
	await onSeasonOver(SEASON, SEEDS);
	await settled();
	const season = (await doc(SEASON))!;
	assert.strictEqual(season.revealedWeek, SEASON_WEEKS);
	assert.isTrue(season.closed);
	assert.isTrue(await finished(SEASON));
});

test("a day outside the season reveals nothing", async () => {
	for (const phase of [PHASE.PRESEASON, PHASE.DRAFT, PHASE.FREE_AGENCY]) {
		at(SEASON, phase);
		await onDayOver(SEEDS);
	}
	await settled();
	assert.isFalse(hasPending());
});

test(
	"turning the setting on in the middle of a season builds a world and finishes the season before the lottery",
	async () => {
		await restore(empty);
		onSettingChange(true, SEEDS);
		await days(3);
		await onSeasonOver(SEASON, SEEDS);
		await settled();
		const season = (await doc(SEASON))!;
		assert.strictEqual(season.revealedWeek, SEASON_WEEKS);
		assert.isTrue(season.closed);
		assert.isDefined(await readRecord("collegeRosters", SEASON + 1));
	},
	TIMEOUT,
);

test(
	"days played while the world is being built are not waited for, and their weeks follow it",
	async () => {
		await restore(empty);
		onSettingChange(true, SEEDS);
		let over = false;
		void settled().then(() => {
			over = true;
		});
		await days(3);
		assert.isFalse(over);
		assert.isUndefined(await doc(SEASON));
		await settled();
		assert.strictEqual((await doc(SEASON))!.revealedWeek, 3);
		await days(1);
		assert.strictEqual((await doc(SEASON))!.revealedWeek, 4);
	},
	TIMEOUT,
);

test(
	"after the playoffs a new world is built for the next season",
	async () => {
		await restore(empty);
		at(SEASON - 1, PHASE.DRAFT);
		onLeagueOpen(SEEDS);
		await settled();
		assert.strictEqual(await worldTarget(), SEASON);
		assert.isTrue(await finished(SEASON - 1));
		assert.isTrue((await doc(SEASON - 1))!.closed);
		assert.isUndefined(await doc(SEASON));
	},
	TIMEOUT,
);

test("after the playoffs a league opens to the world it already has", async () => {
	await onSeasonOver(SEASON, SEEDS);
	await settled();
	await commitPending();
	const after = await dump();
	at(SEASON, PHASE.DRAFT);
	onLeagueOpen(SEEDS);
	await settled();
	assert.isFalse(hasPending());
	assert.deepStrictEqual(await dump(), after);
});

test(
	"a build cut short is resumed when the league opens again",
	async () => {
		await restore(empty);
		await buildWorld(SEASON, SEEDS, 5);
		await commitPending();
		discardPending();
		onLeagueOpen(SEEDS);
		await settled();
		assert.deepStrictEqual(await dump(), built);
	},
	TIMEOUT,
);

test("a season end cut short is finished when the league opens again", async () => {
	await revealAll(SEASON);
	await closeSeason(SEASON);
	await runOffseasonUntil(SEASON, 2);
	await commitPending();
	discardPending();
	at(SEASON, PHASE.DRAFT);
	onLeagueOpen(SEEDS);
	await settled();
	assert.isTrue(await finished(SEASON));
	assert.isDefined(await readRecord("collegeRosters", SEASON + 1));
	assert.isFalse(hasPending());
});

test(
	"a world left behind by seasons played with the setting off is replaced",
	async () => {
		const later = SEASON + SEASONS_AWAY;
		at(later, PHASE.REGULAR_SEASON);
		onLeagueOpen(SEEDS);
		await settled();
		assert.strictEqual(await worldTarget(), later);
		assert.isTrue(await finished(later - 1));
		assert.isUndefined(await doc(later - WARMUP_OFFSEASONS - 1));
		const replaced = await dump();
		assert.strictEqual(replaced.players.length, built.players.length);
		assert.deepStrictEqual(
			replaced.stores.map((records) => records.length),
			built.stores.map((records) => records.length),
		);
	},
	TIMEOUT,
);

test("a world one season behind, with no week of that season revealed, is caught up and keeps its history", async () => {
	at(SEASON + 1, PHASE.REGULAR_SEASON);
	onLeagueOpen(SEEDS);
	await settled();
	assert.strictEqual(await worldTarget(), SEASON);
	assert.isTrue((await doc(SEASON))!.closed);
	assert.isTrue(await finished(SEASON));
	const teams = await readAllRecords("collegeTeams");
	for (const team of teams) {
		assert.lengthOf(team.history, PLAYED_WARMUP_SEASONS + 1);
		assert.strictEqual(team.history.at(-1)!.season, SEASON);
	}
	assert.isFalse(hasPending());
});

test(
	"a build cut short in its last warm-up season is finished as a build, with no weeks kept",
	async () => {
		await restore(empty);
		await buildWorld(SEASON, SEEDS, WARMUP_OFFSEASONS - 1);
		await revealThrough(SEASON - 1, SHORT_SEASON_DAYS);
		await commitPending();
		discardPending();
		onLeagueOpen(SEEDS);
		await settled();
		assert.deepStrictEqual(await dump(), built);
	},
	TIMEOUT,
);

test("preparing a world does not save work that was waiting before it", async () => {
	await days(2);
	assert.isTrue(hasPending());
	onLeagueOpen(SEEDS);
	await settled();
	assert.isTrue(hasPending());
	assert.deepStrictEqual(await dump(), built);
});

test("other work of the worker runs between the weeks of a season end", async () => {
	const seen = new Set<number>();
	let watching = true;
	const watch = async () => {
		while (watching) {
			await new Promise((resolve) => setTimeout(resolve, 0));
			seen.add((await doc(SEASON))?.revealedWeek ?? 0);
		}
	};
	const watcher = watch();
	await onSeasonOver(SEASON, SEEDS);
	watching = false;
	await watcher;
	assert.isAtLeast(seen.size, MOST_WEEKS_SEEN);
});

test("turning the setting off drops what was not saved and stops the hooks", async () => {
	await days(2);
	assert.isTrue(hasPending());
	g.setWithoutSavingToDB("collegeLeague", false);
	onSettingChange(false, SEEDS);
	await days(2);
	await onSeasonOver(SEASON, SEEDS);
	assert.isFalse(hasPending());
	assert.deepStrictEqual(await dump(), built);
});

test("a hook that fails is logged and does not throw", async () => {
	const logged = vi.spyOn(console, "error").mockImplementation(() => {});
	const get = vi
		.spyOn(idb.league, "get")
		.mockRejectedValue(new Error("database gone"));
	try {
		await onDayOver(SEEDS);
		await onSeasonOver(SEASON, SEEDS);
		assert.strictEqual(logged.mock.calls.length, 2);
	} finally {
		get.mockRestore();
		logged.mockRestore();
	}
});

const firstWarmup = SEASON - WARMUP_OFFSEASONS;

const storedStep = async (season: number) =>
	(await idb.league.get("collegeSeasons", season))?.offseasonStep;

// Opens a league with no world and waits until the first warm-up year is stored, and says whether the last year was still to come then
const openUntilFirstYearSaved = async () => {
	await restore(empty);
	onLeagueOpen(SEEDS);
	let over = false;
	void settled().then(() => {
		over = true;
	});
	while (!over && (await storedStep(firstWarmup)) !== ALL_STEPS) {
		await breathe();
	}
	return (await storedStep(SEASON - 1)) !== ALL_STEPS;
};

test(
	"a build saves each warm-up year as it finishes, so a reload goes on from the last one",
	async () => {
		assert.isTrue(await openUntilFirstYearSaved());
		detach();
		await settled();
		assert.strictEqual(await storedStep(firstWarmup), ALL_STEPS);
		assert.isFalse(await finished(SEASON - 1));
		assert.isFalse(hasPending());

		onLeagueOpen(SEEDS);
		await settled();
		assert.deepStrictEqual(await dump(), built);
	},
	TIMEOUT,
);

test(
	"a build that was closed saves nothing more",
	async () => {
		assert.isTrue(await openUntilFirstYearSaved());
		detach();
		const closed = await dump();
		await settled();
		assert.deepStrictEqual(await dump(), closed);
		assert.isFalse(hasPending());
	},
	TIMEOUT,
);

test(
	"a build does not save, year by year, work that was waiting before it",
	async () => {
		await restore(empty);
		db.stageRecordDelete("collegeWeeks", [SEASON, 1]);
		onLeagueOpen(SEEDS);
		await settled();
		assert.isTrue(hasPending());
		assert.deepStrictEqual(await dump(), empty);
	},
	TIMEOUT,
);

const switchLeague = async () => {
	detach();
	closeFakeLeague();
	await openFakeLeague(OTHER_LID);
	g.setWithoutSavingToDB("scoutingSeed", LEAGUE_SEED);
	g.setWithoutSavingToDB("collegeLeague", true);
	at(SEASON, PHASE.REGULAR_SEASON);
};

const backToFirstLeague = async () => {
	discardPending();
	closeFakeLeague();
	await openFakeLeague(LID);
	g.setWithoutSavingToDB("scoutingSeed", LEAGUE_SEED);
};

// The first job of the closed league is held where it has read the world and not yet acted on it, so it and what is queued behind it only go on once the next league is open
const holdFirstJob = () => {
	let release = () => {};
	let reached = () => {};
	const held = new Promise<undefined>((resolve) => {
		release = () => resolve(undefined);
	});
	const arrived = new Promise<void>((resolve) => {
		reached = resolve;
	});
	vi.spyOn(world, "worldTarget").mockImplementationOnce(() => {
		reached();
		return held;
	});
	return { release, arrived };
};

test(
	"work of a league that was closed does not run in the one opened next",
	async () => {
		await restore(empty);
		const logged = vi.spyOn(console, "error").mockImplementation(() => {});
		const { release, arrived } = holdFirstJob();
		onLeagueOpen(SEEDS);
		await arrived;
		const queued = [
			onSeasonOver(SEASON, SEEDS),
			onDayOver(SEEDS),
			takeDraftClass(SEASON),
		];
		await switchLeague();
		release();
		try {
			await Promise.all(queued);
			await settled();
			assert.isFalse(hasPending());
			assert.deepStrictEqual(await dump(), empty);
		} finally {
			logged.mockRestore();
			await backToFirstLeague();
		}
	},
	TIMEOUT,
);

test("the hooks do not move the pro random stream", async () => {
	const withHooks = await withSeededRandom(PRO_SEED, async () => {
		await days(2);
		await onSeasonOver(SEASON, SEEDS);
		return Math.random();
	});
	const without = await withSeededRandom(PRO_SEED, () => Math.random());
	assert.strictEqual(withHooks, without);
});

// The same season end in one piece, for what the split one has to leave behind
const inOnePiece = async () => {
	await revealAll(SEASON);
	await closeSeason(SEASON);
	await runOffseason(SEASON, { draft: await draftContextFor(SEASON) });
	const rosters = await readRecord("collegeRosters", SEASON + 1);
	await restore(built);
	return rosters;
};

test("the end of the pro season waits only for the players who leave", async () => {
	await onSeasonOver(SEASON, SEEDS);
	const season = (await doc(SEASON))!;
	assert.isTrue(season.closed);
	assert.strictEqual(season.offseasonStep, DEPART_ONLY);
	assert.isUndefined(await readRecord("collegeRosters", SEASON + 1));
});

test("the rest of the offseason follows on its own, with the rosters of one run in one piece", async () => {
	const rosters = await inOnePiece();
	await onSeasonOver(SEASON, SEEDS);
	await settled();
	assert.isTrue(await finished(SEASON));
	assert.deepStrictEqual(
		await readRecord("collegeRosters", SEASON + 1),
		rosters,
	);
});

test("the draft class is handed over between two steps of the offseason", async () => {
	const rosters = await inOnePiece();
	await onSeasonOver(SEASON, SEEDS);
	await takeDraftClass(SEASON);
	const step = (await doc(SEASON))!.offseasonStep!;
	await settled();

	assert.isBelow(step, ALL_STEPS);
	assert.deepStrictEqual(
		await readRecord("collegeRosters", SEASON + 1),
		rosters,
	);
});

test("an offseason dropped between two steps is finished when the league opens again", async () => {
	await onSeasonOver(SEASON, SEEDS);
	await commitPending();
	discardPending();
	await settled();
	assert.isFalse(await finished(SEASON));

	at(SEASON, PHASE.DRAFT);
	onLeagueOpen(SEEDS);
	await settled();
	assert.isTrue(await finished(SEASON));
});

const CLASSES_AHEAD = 3;

const classesFrom = (season: number) =>
	Array.from({ length: CLASSES_AHEAD }, (_, i) => season + i);

test("when an offseason has settled the next classes are already projected", async () => {
	await onSeasonOver(SEASON, SEEDS);
	await settled();
	at(SEASON, PHASE.DRAFT);
	const read = vi.spyOn(db, "forEachCollegePlayer");
	const projected = await projectedValues(classesFrom(SEASON + 1));
	const reads = read.mock.calls.length;
	read.mockRestore();

	assert.strictEqual(projected.size, CLASSES_AHEAD);
	assert.strictEqual(reads, 0);
});

test("opening a league whose world is ready projects its classes", async () => {
	onLeagueOpen(SEEDS);
	await settled();
	const read = vi.spyOn(db, "forEachCollegePlayer");
	const projected = await projectedValues(classesFrom(SEASON));
	const reads = read.mock.calls.length;
	read.mockRestore();

	assert.strictEqual(projected.size, CLASSES_AHEAD);
	assert.strictEqual(reads, 0);
});
