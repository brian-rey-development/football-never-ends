import { isGm } from "../kernel/roles.ts";
import "fake-indexeddb/auto";
import {
	afterAll,
	afterEach,
	assert,
	beforeAll,
	beforeEach,
	describe,
	test,
	vi,
} from "vitest";
import { PHASE } from "../../../../common/constants.ts";
import type {
	GmExecutive,
	OwnerObjective,
} from "../../../../common/executiveTypes.ts";
import type { TeamSeason } from "../../../../common/types/team.ts";
import {
	cleanup,
	createSimLeague,
	STARTING_SEASON,
} from "../../../../test/smoke-helpers.ts";
import { LEAGUE_SETUP_TIMEOUT_MS } from "../../../../test/timeouts.ts";
import connectMeta from "../../../db/connectMeta.ts";
import { idb } from "../../../db/idb.ts";
import { SafeIdb } from "../../../db/SafeIdb.ts";
import g from "../../../util/g.ts";
import {
	ensureExecutives,
	REPLACEMENT_MAX_AGE,
	reviewExecutives,
} from "./ensureExecutives.ts";
import { loadTraitContext } from "./knobs.ts";
import {
	judgedSeasons,
	reviewSeason,
	runSeasonReview,
	setGmTurnover,
} from "./seasonReview.ts";

const USER_TID = 0;
const LOSER_TID = 5;
const SURVIVOR_TID = 6;
const NUM_TEAMS = 32;
const SEASONS = 3;
const LAST_SEASON = STARTING_SEASON + SEASONS - 1;
const GAMES = 17;
const MISSED = -1;
const PRESSURE = 0.6;

type Record = { won: number; playoffRoundsWon: number };

const STEADY: Record = { won: 10, playoffRoundsWon: 0 };
const LOSING: Record = { won: 2, playoffRoundsWon: MISSED };

const allExecutives = async () =>
	(await idb.cache.executives.getAll())
		.filter(isGm)
		.toSorted((a, b) => a.eid - b.eid);

const gmOf = (gms: readonly GmExecutive[], tid: number) =>
	gms.filter((gm) =>
		gm.tenures.some((tenure) => tenure.tid === tid && tenure.end === undefined),
	);

const changeEvents = async () =>
	(await idb.cache.events.getAll()).filter(
		(event) =>
			event.type === "executiveChange" &&
			event.text?.includes("general manager"),
	);

// Three finished seasons for every team, written straight into the team seasons the review reads
const giveRecords = async (recordOf: (tid: number) => Record) => {
	for (const first of await idb.cache.teamSeasons.getAll()) {
		for (let season = STARTING_SEASON; season <= LAST_SEASON; season++) {
			const { won, playoffRoundsWon } = recordOf(first.tid);
			const row = {
				...first,
				season,
				won,
				lost: GAMES - won,
				playoffRoundsWon,
			};
			if (season !== first.season) {
				delete (row as { rid?: number }).rid;
			}
			await idb.cache.teamSeasons.put(row);
		}
	}
};

// A league whose owners have reviewed their GMs since the first season
const reviewedSince = (season: number) => (gm: GmExecutive) => ({
	...gm,
	tenures: gm.tenures.map((tenure) => ({ ...tenure, reviewedFrom: season })),
});

const eidsOf = (events: { eid: number }[]) =>
	new Set(events.map((event) => event.eid));

let unreviewed: GmExecutive[] = [];
let founders: GmExecutive[] = [];

beforeAll(async () => {
	idb.league = undefined as never;
	idb.meta = new SafeIdb(connectMeta);
	await createSimLeague("Review");
	unreviewed = await allExecutives();
	founders = unreviewed.map(reviewedSince(STARTING_SEASON));
	g.setWithoutSavingToDB("season", LAST_SEASON);
	await giveRecords((tid) => (tid === LOSER_TID ? LOSING : STEADY));
}, LEAGUE_SETUP_TIMEOUT_MS);
afterAll(cleanup);

beforeEach(async () => {
	await idb.cache.executives.clear();
	await idb.cache.executives.addAll(founders);
});

afterEach(() => {
	setGmTurnover(true);
	vi.restoreAllMocks();
});

// Hiring is the only step that reads the league's gender, for the names it loads, so this fails the hire and nothing before it
const failHires = () => {
	const realGet = g.get.bind(g);
	const withoutNames: typeof g.get = (key) => {
		if (key === "gender") {
			throw new Error("no names");
		}
		return realGet(key);
	};
	vi.spyOn(g, "get").mockImplementation(withoutNames);
};

describe("the end of season review", () => {
	test("with turnover off nobody leaves", async () => {
		setGmTurnover(false);
		await runSeasonReview();
		assert.deepStrictEqual(await allExecutives(), founders);
		assert.lengthOf(await changeEvents(), 0);
	});

	test("a GM with three losing seasons is fired and replaced the same day", async () => {
		const [before] = gmOf(founders, LOSER_TID);
		await runSeasonReview();
		const gms = await allExecutives();
		const fired = gms.find((gm) => gm.eid === before!.eid)!;
		assert.strictEqual(fired.tenures[0]!.endReason, "fired");
		assert.strictEqual(fired.tenures[0]!.end?.season, LAST_SEASON);
		const [successor, ...extra] = gmOf(gms, LOSER_TID);
		assert.lengthOf(extra, 0);
		assert.notStrictEqual(successor!.eid, before!.eid);
		assert.isAtMost(LAST_SEASON - successor!.born.year, REPLACEMENT_MAX_AGE);
	});

	test("every team still has exactly one GM and every exit is announced", async () => {
		const known = eidsOf(await changeEvents());
		await runSeasonReview();
		const gms = await allExecutives();
		for (let tid = 0; tid < NUM_TEAMS; tid++) {
			assert.lengthOf(gmOf(gms, tid), tid === USER_TID ? 0 : 1, `team ${tid}`);
		}
		const exits = gms.flatMap((gm) =>
			gm.tenures.filter((tenure) => tenure.endReason !== undefined),
		);
		const events = (await changeEvents()).filter(
			(event) => !known.has(event.eid),
		);
		assert.isAtLeast(exits.length, 1);
		assert.lengthOf(events, exits.length);
		const firing = events.findLast((event) => event.tids?.includes(LOSER_TID));
		assert.include(firing?.text, "fired general manager");
		assert.include(firing?.text, "and hired");
	});

	test("a steady GM is never fired", async () => {
		await runSeasonReview();
		const fired = (await allExecutives()).flatMap((gm) =>
			gm.tenures.filter((tenure) => tenure.endReason === "fired"),
		);
		assert.deepStrictEqual(
			fired.map((tenure) => tenure.tid),
			[LOSER_TID],
		);
	});

	test("the review is the same every time it is run on the same league", async () => {
		await runSeasonReview();
		const first = await allExecutives();
		await idb.cache.executives.clear();
		await idb.cache.executives.addAll(founders);
		await runSeasonReview();
		const strip = (gms: GmExecutive[]) =>
			gms.map((gm) => ({
				...gm,
				tenures: gm.tenures.map(({ tid, endReason }) => ({ tid, endReason })),
			}));
		assert.deepStrictEqual(strip(await allExecutives()), strip(first));
	});

	test("a hire that fails leaves every GM in his job and announces nothing", async () => {
		const known = eidsOf(await changeEvents());
		failHires();
		const failure = await runSeasonReview().then(
			() => undefined,
			(error: unknown) => error,
		);
		assert.instanceOf(failure, Error);
		assert.deepStrictEqual(await allExecutives(), founders);
		assert.strictEqual(eidsOf(await changeEvents()).size, known.size);
	});

	test("the first review a league ever has does not judge the seasons played before it", async () => {
		await idb.cache.executives.clear();
		await idb.cache.executives.addAll(unreviewed);
		await runSeasonReview();
		const gms = await allExecutives();
		const fired = gms.flatMap((gm) =>
			gm.tenures.filter((tenure) => tenure.endReason === "fired"),
		);
		assert.lengthOf(fired, 0);
		const stayed = gms.filter(
			(gm) =>
				gm.eid <= unreviewed.at(-1)!.eid &&
				gmOf([gm], gm.tenures[0]!.tid).length === 1,
		);
		assert.isAbove(stayed.length, 0);
		for (const gm of stayed) {
			assert.strictEqual(gm.tenures[0]!.reviewedFrom, LAST_SEASON);
		}
	});

	test("a GM who took over once the season was under way is not judged on it", async () => {
		const start = { season: LAST_SEASON, phase: PHASE.REGULAR_SEASON };
		const late = await judgedSeasons(
			{ tid: LOSER_TID, start },
			STARTING_SEASON,
		);
		assert.lengthOf(late, 0);
		const onTime = await judgedSeasons(
			{ tid: LOSER_TID, start: { ...start, phase: PHASE.PRESEASON } },
			STARTING_SEASON,
		);
		assert.lengthOf(onTime, 1);
	});

	test("a GM left on a team the user runs is not reviewed", async () => {
		const [gm] = gmOf(founders, LOSER_TID);
		const stale = {
			...gm!,
			tenures: gm!.tenures.map((tenure) => ({ ...tenure, tid: USER_TID })),
		};
		const { exits, pressure } = await reviewSeason([stale]);
		assert.strictEqual(exits.size + pressure.size, 0);
	});

	test("a fired GM does not get the job back when the league is reconciled", async () => {
		await runSeasonReview();
		const after = await allExecutives();
		await ensureExecutives();
		assert.deepStrictEqual(await allExecutives(), after);
	});
});

const rowOf = async (tid: number, season: number) =>
	(await idb.cache.teamSeasons.indexGet("teamSeasonsByTidSeason", [
		tid,
		season,
	]))!;

// Runs a test with some team seasons changed and puts them back, since the league is shared by every test of the file
const withRows = async (
	tid: number,
	patches: Map<number, Partial<TeamSeason>>,
	run: () => Promise<void>,
) => {
	const originals = await Promise.all(
		[...patches.keys()].map((season) => rowOf(tid, season)),
	);
	for (const original of originals) {
		await idb.cache.teamSeasons.put({
			...original,
			...patches.get(original.season),
		});
	}
	try {
		await run();
	} finally {
		for (const original of originals) {
			await idb.cache.teamSeasons.put(original);
		}
	}
};

const MET: OwnerObjective[] = [
	{ kind: "wins", target: 2, met: true, actual: 2 },
];

const firedTids = async () =>
	(await allExecutives()).flatMap((gm) =>
		gm.tenures.filter((t) => t.endReason === "fired").map((t) => t.tid),
	);

describe("the owner's goals in the review", () => {
	const onTime = {
		tid: LOSER_TID,
		start: { season: STARTING_SEASON, phase: PHASE.PRESEASON },
	};

	test("each judged season carries its goals and the plan that covered it", async () => {
		const patches = new Map<number, Partial<TeamSeason>>([
			[
				STARTING_SEASON,
				{
					ownerObjectives: MET,
					ownerPlanTerm: {
						direction: "rebuild",
						from: STARTING_SEASON,
						through: STARTING_SEASON,
					},
				},
			],
		]);
		await withRows(LOSER_TID, patches, async () => {
			const [first, second] = await judgedSeasons(onTime, STARTING_SEASON);
			assert.deepStrictEqual(first!.objectives, MET);
			assert.strictEqual(first!.plan, "rebuild");
			assert.isUndefined(second!.objectives);
			assert.isUndefined(second!.plan);
		});
	});

	test("a season with a playoff spot and every goal met shields the GM from a bad mood", async () => {
		assert.include(
			await (async () => {
				await runSeasonReview();
				return await firedTids();
			})(),
			LOSER_TID,
		);
		await idb.cache.executives.clear();
		await idb.cache.executives.addAll(founders);
		const patches = new Map<number, Partial<TeamSeason>>([
			[LAST_SEASON, { ownerObjectives: MET, playoffRoundsWon: 0 }],
		]);
		await withRows(LOSER_TID, patches, async () => {
			await runSeasonReview();
			assert.notInclude(await firedTids(), LOSER_TID);
		});
	});

	test("the review judges the goals of the season that just ended before it reads them", async () => {
		const open: OwnerObjective[] = [{ kind: "wins", target: 5 }];
		const patches = new Map<number, Partial<TeamSeason>>([
			[LAST_SEASON, { ownerObjectives: open }],
		]);
		await withRows(LOSER_TID, patches, async () => {
			await runSeasonReview();
			const [goal] = (await rowOf(LOSER_TID, LAST_SEASON)).ownerObjectives!;
			assert.strictEqual(goal!.met, false);
		});
	});
});

describe("the hot seat", () => {
	const survivor = () => gmOf(founders, SURVIVOR_TID)[0]!;
	const under = (pressure: number) =>
		reviewExecutives(() =>
			Promise.resolve({
				exits: new Map(),
				pressure: new Map([[survivor().eid, pressure]]),
			}),
		);

	test("a GM who survives a bad review carries the pressure into his decisions", async () => {
		const calm = (await loadTraitContext()).forTeam(SURVIVOR_TID)!.knobs;
		assert.deepStrictEqual(await under(PRESSURE), []);
		const [gm] = gmOf(await allExecutives(), SURVIVOR_TID);
		assert.strictEqual(gm!.tenures[0]!.pressure, PRESSURE);
		const hot = (await loadTraitContext()).forTeam(SURVIVOR_TID)!.knobs;
		assert.isBelow(hot.strategyThreshold, calm.strategyThreshold);
	});

	test("a good season takes the pressure off again", async () => {
		await under(PRESSURE);
		await under(0);
		const [gm] = gmOf(await allExecutives(), SURVIVOR_TID);
		assert.strictEqual(gm!.tenures[0]!.pressure, 0);
	});
});
