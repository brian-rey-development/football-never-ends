import { afterAll, assert, beforeAll, beforeEach, test, vi } from "vitest";
import {
	COLLEGE_PID_BASE,
	PHASE,
	PLAYER,
} from "../../../../common/constants.ts";
import type { Phase } from "../../../../common/types/phase.ts";
import type { Player } from "../../../../common/types/player.ts";
import { last } from "@fne/kernel";
import {
	closeFakeLeague,
	openFakeLeague,
} from "../../../../test/fakeLeague.ts";
import { resetCache } from "../../../../test/helpers.ts";
import { COLLEGE_STORE_NAMES } from "../../../../common/storeDefs.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import local from "../../../util/local.ts";
import { loadNames } from "../../../util/loadNames.ts";
import { onLeagueOpen, onSeasonOver, settled } from "../runtime/calendar.ts";
import { PROGRAMS } from "../../../../common/collegePrograms.ts";
import {
	commitPending,
	discardPending,
	forEachCollegePlayer,
	readAllRecords,
	readRecord,
	readWaitingPlayers,
	stagePatch,
} from "../io/db.ts";
import { collegeShare, UNDRAFTED_PER_TEAM } from "../io/draftContext.ts";
import { OFFSEASON_STEPS } from "../runtime/offseason.ts";
import { buildWorld } from "../runtime/world.ts";
import college from "../index.ts";
import * as playerValues from "../../player/updateValues.ts";
import {
	enterUndraftedCollegeClass,
	promoteCollegeClass,
} from "./collegeClass.ts";
import { basePoolSize } from "./poolSize.ts";
import develop from "../../player/develop.ts";
import { productionTerm } from "../../player/productionTerm.ts";
import { shapeCollegeCareer } from "../../../views/footballProfile/college.ts";
import generate from "../../player/generate.ts";

const LID = 7834;
const SEASON = 2027;
const LEAGUE_SEED = 433;
const SEEDS = PROGRAMS.slice(0, 5);
const PRO_TEAMS = 4;
const GENERATED_AGE = 21;
const TIMEOUT = 120_000;

type Dump = Awaited<ReturnType<typeof dump>>;

let built: Dump;
let closed: Dump;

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

const freshLeague = async () => {
	await resetCache({});
	g.setWithoutSavingToDB("scoutingSeed", LEAGUE_SEED);
	g.setWithoutSavingToDB("collegeLeague", true);
	g.setWithoutSavingToDB("numActiveTeams", PRO_TEAMS);
	g.setWithoutSavingToDB("godMode", false);
	at(SEASON, PHASE.PLAYOFFS);
};

const prospects = async () =>
	(
		await idb.cache.players.indexGetAll("playersByTid", PLAYER.UNDRAFTED)
	).filter((p) => p.draft.year === SEASON);

const collegePlayers = async () => {
	const rows: Player[] = [];
	await forEachCollegePlayer((batch) => {
		rows.push(...batch);
	});
	return rows;
};

const pidsOf = (rows: Player[]) => rows.map((p) => p.pid).sort((a, b) => a - b);

const room = () => collegeShare(basePoolSize());

const addGeneratedClass = async (count: number) => {
	for (let i = 0; i < count; i++) {
		const p = generate(PLAYER.UNDRAFTED, GENERATED_AGE, SEASON, false);
		develop(p, 0);
		await idb.cache.players.add(p);
	}
};

// What the pro save writes: the promoted players, as rows of the pro league
const saveAsPro = async () => {
	const tx = idb.league.transaction("players", "readwrite");
	(await prospects()).forEach((p) => void tx.store.put(p));
	await tx.done;
};

beforeAll(async () => {
	await openFakeLeague(LID);
	local.playerBioInfo = await loadNames();
	await freshLeague();
	await buildWorld(SEASON, SEEDS);
	await commitPending();
	built = await dump();
	await onSeasonOver(SEASON, SEEDS);
	await settled();
	await commitPending();
	closed = await dump();
}, TIMEOUT);

// The world as it is once the season has ended, built once for the tests that only read what the season end leaves
const closeSeason = async () => {
	await restore(closed);
	await freshLeague();
};

afterAll(async () => {
	await settled();
	discardPending();
	closeFakeLeague();
});

beforeEach(async () => {
	await restore(built);
	await freshLeague();
});

test(
	"the players who leave college become this season's draft prospects",
	async () => {
		await closeSeason();
		const promoted = await promoteCollegeClass();
		const class_ = await prospects();
		const names = new Set(
			(await readAllRecords("collegeTeams")).map((team) => team.name),
		);

		assert.strictEqual(promoted, room());
		assert.lengthOf(class_, room());
		for (const p of class_) {
			assert.isAtLeast(p.pid, COLLEGE_PID_BASE);
			assert.strictEqual(p.draft.year, SEASON);
			assert.strictEqual(p.draft.ovr, last(p.ratings).ovr);
			assert.strictEqual(p.draft.pot, last(p.ratings).pot);
			assert.isDefined(p.collegeCareer);
			assert.isUndefined(p.collegeCareer!.left);
			assert.isTrue(names.has(p.college));
			assert.strictEqual(last(p.ratings).pos, p.pos);
			assert.isAbove(p.value, 0);
		}
	},
	TIMEOUT,
);

test(
	"a player who never played, with no season rows, still joins the class",
	async () => {
		await closeSeason();
		const bench = (await readWaitingPlayers()).find(
			(p) =>
				p.collegeCareer!.left?.as === "pool" &&
				p.collegeCareer!.seasons.length > 0,
		)!;
		stagePatch(bench.pid, {
			set: { collegeCareer: { ...bench.collegeCareer!, seasons: [] } },
		});

		assert.strictEqual(await promoteCollegeClass(), room());
		const joined = (await prospects()).find((p) => p.pid === bench.pid)!;
		assert.lengthOf(joined.collegeCareer!.seasons, 0);
		assert.isAbove(joined.value, 0);
		assert.strictEqual(productionTerm(joined, SEASON), 0);
		assert.isUndefined(shapeCollegeCareer(joined, []));
	},
	TIMEOUT,
);

test(
	"a class is promoted once and leaves the college world",
	async () => {
		await closeSeason();
		await promoteCollegeClass();
		const promoted = new Set(pidsOf(await prospects()));

		assert.strictEqual(await promoteCollegeClass(), 0);
		assert.lengthOf(await prospects(), room());
		assert.isFalse((await collegePlayers()).some((p) => promoted.has(p.pid)));
		assert.isFalse(
			(await readWaitingPlayers()).some((p) => promoted.has(p.pid)),
		);
	},
	TIMEOUT,
);

test(
	"the players ranked just below the pool join the prospects nobody drafted",
	async () => {
		await closeSeason();
		await promoteCollegeClass();
		const entered = await enterUndraftedCollegeClass();

		assert.strictEqual(entered, UNDRAFTED_PER_TEAM * PRO_TEAMS);
		assert.lengthOf(await prospects(), room() + entered);
		assert.lengthOf(await readWaitingPlayers(), 0);
	},
	TIMEOUT,
);

const worstAt = (rows: Player[], pos: string) =>
	Math.min(...rows.filter((p) => p.pos === pos).map((p) => p.value), Infinity);

const bestAt = (rows: Player[], pos: string) =>
	Math.max(...rows.filter((p) => p.pos === pos).map((p) => p.value));

test(
	"in God Mode the class is still the most valued players of each position",
	async () => {
		g.setWithoutSavingToDB("godMode", true);
		await onSeasonOver(SEASON, SEEDS);
		await promoteCollegeClass();
		const pool = await prospects();
		const drafted = new Set(pidsOf(pool));
		await enterUndraftedCollegeClass();
		const passedOver = (await prospects()).filter((p) => !drafted.has(p.pid));

		assert.isAbove(passedOver.length, 0);
		for (const pos of new Set(passedOver.map((p) => p.pos!))) {
			assert.isAtLeast(worstAt(pool, pos), bestAt(passedOver, pos), pos);
		}
	},
	TIMEOUT,
);

test(
	"a college save lost after the pro save promotes no second class when the league opens again",
	async () => {
		const errors = vi.spyOn(console, "error").mockImplementation(() => {});
		await onSeasonOver(SEASON, SEEDS);
		await promoteCollegeClass();
		const first = pidsOf(await prospects());
		await saveAsPro();
		discardPending();
		at(SEASON, PHASE.DRAFT_LOTTERY);

		onLeagueOpen(SEEDS);
		await settled();
		const doc = await readRecord("collegeSeasons", SEASON);

		assert.strictEqual(doc?.offseasonStep, OFFSEASON_STEPS.length);
		assert.strictEqual(await promoteCollegeClass(), 0);
		assert.deepStrictEqual(pidsOf(await prospects()), first);
		assert.lengthOf(errors.mock.calls, 0);
		errors.mockRestore();
	},
	TIMEOUT,
);

test(
	"after a discard the season end promotes the same class again",
	async () => {
		await onSeasonOver(SEASON, SEEDS);
		await promoteCollegeClass();
		const first = pidsOf(await prospects());

		discardPending();
		await freshLeague();
		await onSeasonOver(SEASON, SEEDS);
		await promoteCollegeClass();

		assert.deepStrictEqual(pidsOf(await prospects()), first);
	},
	TIMEOUT,
);

test(
	"a season end caught up after the draft promotes nobody and keeps nobody waiting",
	async () => {
		at(SEASON, PHASE.RESIGN_PLAYERS);
		onLeagueOpen(SEEDS);
		await settled();
		const doc = await readRecord("collegeSeasons", SEASON);

		assert.strictEqual(doc?.offseasonStep, OFFSEASON_STEPS.length);
		assert.lengthOf(await readWaitingPlayers(), 0);
		assert.strictEqual(await promoteCollegeClass(), 0);
		assert.strictEqual(await enterUndraftedCollegeClass(), 0);
	},
	TIMEOUT,
);

test(
	"a league that already has a generated class for this draft gets no second one",
	async () => {
		await addGeneratedClass(basePoolSize());
		await onSeasonOver(SEASON, SEEDS);

		assert.strictEqual(await promoteCollegeClass(), 0);
		assert.strictEqual(await enterUndraftedCollegeClass(), 0);
		assert.lengthOf(await prospects(), basePoolSize());
	},
	TIMEOUT,
);

test(
	"with the setting off nobody is promoted",
	async () => {
		await closeSeason();
		g.setWithoutSavingToDB("collegeLeague", false);

		assert.strictEqual(await promoteCollegeClass(), 0);
		assert.lengthOf(await prospects(), 0);
	},
	TIMEOUT,
);

test(
	"a player who cannot be made a prospect is skipped and the rest of the class joins",
	async () => {
		const errors = vi.spyOn(console, "error").mockImplementation(() => {});
		await closeSeason();
		vi.spyOn(playerValues, "default").mockRejectedValueOnce(
			new Error("bad row"),
		);

		assert.strictEqual(await promoteCollegeClass(), room() - 1);
		assert.lengthOf(await prospects(), room() - 1);
		assert.lengthOf(errors.mock.calls, 1);
		vi.restoreAllMocks();
	},
	TIMEOUT,
);

test(
	"a class whose programs cannot be read still joins, under the college each row carries",
	async () => {
		const errors = vi.spyOn(console, "error").mockImplementation(() => {});
		await closeSeason();
		vi.spyOn(college.service, "getTeams").mockRejectedValue(new Error("no"));

		assert.strictEqual(await promoteCollegeClass(), room());
		assert.isTrue((await prospects()).every((p) => p.college !== ""));
		assert.lengthOf(errors.mock.calls, 1);
		vi.restoreAllMocks();
	},
	TIMEOUT,
);

const GENERATED_TEXT = `The ${SEASON} draft class could not be read from college, so it was generated.`;

const generatedNotices = async () =>
	(await idb.cache.events.getAll()).filter(
		(event) => event.type === "draft" && event.text === GENERATED_TEXT,
	);

test(
	"a class that cannot be read from college when the draft opens is announced once",
	async () => {
		at(SEASON, PHASE.DRAFT_LOTTERY);

		assert.strictEqual(await promoteCollegeClass(), 0);
		assert.strictEqual(await promoteCollegeClass(), 0);

		const notices = await generatedNotices();
		assert.lengthOf(notices, 1);
		assert.strictEqual(notices[0]!.season, SEASON);
	},
	TIMEOUT,
);

test(
	"a class that was promoted at the season end is not announced as generated",
	async () => {
		await closeSeason();
		await promoteCollegeClass();
		at(SEASON, PHASE.DRAFT_LOTTERY);

		assert.strictEqual(await promoteCollegeClass(), 0);
		assert.lengthOf(await generatedNotices(), 0);
	},
	TIMEOUT,
);

test(
	"nothing is announced at the season end, when the draft phase can still read the class",
	async () => {
		assert.strictEqual(await promoteCollegeClass(), 0);
		assert.lengthOf(await generatedNotices(), 0);
	},
	TIMEOUT,
);

test(
	"with the setting off no class is announced",
	async () => {
		g.setWithoutSavingToDB("collegeLeague", false);
		at(SEASON, PHASE.DRAFT_LOTTERY);

		assert.strictEqual(await promoteCollegeClass(), 0);
		assert.lengthOf(await generatedNotices(), 0);
	},
	TIMEOUT,
);
