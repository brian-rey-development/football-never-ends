import { afterEach, assert, beforeAll, test, vi } from "vitest";
import { setScoutingLevels } from "../../../test/setScoutingLevels.ts";
import { DEFAULT_LEVEL, MAX_LEVEL } from "@fne/football";
import { PUBLIC_TID } from "@fne/football/scouting";
import type { Player } from "../../../common/types/player.ts";
import { last } from "@fne/kernel";
import {
	makeScoutingReport,
	resetCache,
	resetG,
	withSeededRandom,
} from "../../../test/helpers.ts";
import { makeCoach } from "../../../test/gmFixtures.ts";
import type { CoachTraits } from "../../../common/executiveTypes.ts";
import { loadStaffContext, talentErrorOf } from "../executive/coach/index.ts";
import { setTraitMode } from "../executive/testing/switches.ts";
import { resetExecutiveState } from "../executive/index.ts";
import { getReportPrecision } from "../../../common/scoutingReports.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import develop from "../player/develop.ts";
import { getTeamEstimate } from "../scouting/estimate/levels.ts";
import genDepth from "./genDepth.ts";
import generate from "../player/generate.ts";

const AI_TID = 7;
const NUM_PLAYERS = 40;
const SEED = 31337;
const POSITION_BONUS = 15;
const SD = 0.15;
const YOUTH_PIVOT_AGE = 27;
const YOUTH_AGE_RANGE = 5;
const TALENT_ERROR_OVR = 2;
const FAR_APART_SDS = 5;

let players: Player[];

const emptyDepth = () => ({
	QB: [],
	RB: [],
	WR: [],
	TE: [],
	OL: [],
	DL: [],
	LB: [],
	CB: [],
	S: [],
	K: [],
	P: [],
	KR: [],
	PR: [],
});

const getQbOrder = async (tid?: number, roster = players) =>
	(await genDepth(roster, emptyDepth(), false, "QB", tid)).QB;

const noError = (_pid: number) => 0;

// What the team's own estimates say the order should be
const getQbScores = (tid: number, youthSds = 0, errorOf = noError) =>
	players.map((p) => {
		const row = last(p.ratings);
		const { ovrs } = getTeamEstimate(tid, p, row, { intervals: false });
		const bonus = row.pos === "QB" ? POSITION_BONUS : 0;
		const age = g.get("season") - p.born.year;
		const ageEdge = Math.max(
			-1,
			Math.min(1, (YOUTH_PIVOT_AGE - age) / YOUTH_AGE_RANGE),
		);
		const score = ovrs!.QB! + bonus + youthSds * ageEdge + errorOf(p.pid);
		return { pid: p.pid, score };
	});

const getExpectedQbOrder = (tid: number, youthSds = 0, errorOf = noError) =>
	getQbScores(tid, youthSds, errorOf)
		.sort((a, b) => b.score - a.score || b.pid - a.pid)
		.map((x) => x.pid);

const withCoach = async (traits: Partial<CoachTraits>, tid = AI_TID) => {
	const coach = makeCoach(1, tid);
	coach.traits = { ...coach.traits, ...traits };
	await resetCache({ executives: [coach] });
	resetExecutiveState();
};

const withCoachYouth = (youth: number) => withCoach({ youth });

const withTalent = (talentEvaluation: number, tid = AI_TID) =>
	withCoach({ talentEvaluation }, tid);

const errorFor = async (tid = AI_TID) => {
	const errorOf = talentErrorOf((await loadStaffContext()).forTeam(tid));
	assert.isDefined(errorOf);
	return errorOf!;
};

const countGlobalDraws = async (run: () => Promise<unknown>) => {
	const spy = vi.spyOn(Math, "random");
	await run();
	const draws = spy.mock.calls.length;
	spy.mockRestore();
	return draws;
};

// The coach a test hires stays in the cache, so the tests that expect no coach would read the last one hired
afterEach(async () => {
	setTraitMode("drawn");
	await idb.cache.executives.clear();
	resetExecutiveState();
});

beforeAll(async () => {
	resetG();
	await resetCache({});
	setScoutingLevels({
		[g.get("userTid")]: DEFAULT_LEVEL,
		[AI_TID]: MAX_LEVEL,
		[PUBLIC_TID]: DEFAULT_LEVEL,
	});
	players = [];
	await withSeededRandom(SEED, () => {
		for (let i = 0; i < NUM_PLAYERS; i++) {
			const p = generate(AI_TID, 22 + (i % 10), g.get("season") - 2, true);
			develop(p, 0);
			// The user's view refines the public one only with reports, so without them the two would be the same list
			players.push({
				...p,
				pid: i,
				scoutingReports: [
					makeScoutingReport(
						g.get("userTid"),
						getReportPrecision(DEFAULT_LEVEL),
					),
				],
			});
		}
	});
});

test("an AI team's depth chart follows its own estimates", async () => {
	assert.deepStrictEqual(await getQbOrder(AI_TID), getExpectedQbOrder(AI_TID));
});

test("the AI team's depth chart differs from the one built on the user's estimates", async () => {
	assert.notDeepEqual(await getQbOrder(AI_TID), await getQbOrder());
});

test("without a team, the depth chart follows the user's estimates", async () => {
	assert.deepStrictEqual(
		await getQbOrder(),
		getExpectedQbOrder(g.get("userTid")),
	);
});

test("an All-Star depth chart follows the public estimates, not the user's or the truth", async () => {
	const order = await getQbOrder(PUBLIC_TID);
	assert.deepStrictEqual(order, getExpectedQbOrder(PUBLIC_TID));
	assert.notDeepEqual(order, await getQbOrder());
});

test("a coach with average youth leaves the order exactly as the grades make it", async () => {
	await withCoachYouth(0.5);
	assert.deepStrictEqual(await getQbOrder(AI_TID), getExpectedQbOrder(AI_TID));
});

test("a coach who favors youth breaks near ties toward younger players", async () => {
	const SDS_OF_YOUTH = 2;
	await withCoachYouth(0.5 + SDS_OF_YOUTH * SD);
	const order = await getQbOrder(AI_TID);
	assert.deepStrictEqual(order, getExpectedQbOrder(AI_TID, SDS_OF_YOUTH));
	assert.notDeepEqual(order, getExpectedQbOrder(AI_TID));
});

test("a coach who trusts veterans breaks near ties toward older players", async () => {
	const SDS_OF_YOUTH = -2;
	await withCoachYouth(0.5 + SDS_OF_YOUTH * SD);
	assert.deepStrictEqual(
		await getQbOrder(AI_TID),
		getExpectedQbOrder(AI_TID, SDS_OF_YOUTH),
	);
});

test("a league without drawn traits ignores the coach", async () => {
	await withCoachYouth(1);
	setTraitMode("neutral");
	assert.deepStrictEqual(await getQbOrder(AI_TID), getExpectedQbOrder(AI_TID));
});

test("each way of sorting keeps what it does not replace, as copies", async () => {
	const stale = { ...emptyDepth(), QB: [99, 98], WR: [97], legacy: [[1], 2] };
	const before = structuredClone(stale);
	for (const [onlyNew, pos] of [
		[false, undefined],
		[false, "QB"],
		[true, undefined],
	] as const) {
		const depth = (await genDepth(players, stale, onlyNew, pos)) as Record<
			string,
			unknown
		>;
		assert.deepStrictEqual(depth.legacy, before.legacy);
		assert.notStrictEqual(depth.legacy, stale.legacy);
		assert.deepStrictEqual(Object.keys(depth), Object.keys(before));
		assert.deepStrictEqual(depth.WR, pos === "QB" ? [97] : depth.WR);
		assert.notStrictEqual(depth.WR, stale.WR);
	}
	assert.deepStrictEqual(stale, before);
});

test.each([0.5, 0.7, 1])(
	"a coach with %s in talent evaluation orders and draws as before",
	async (talent) => {
		const before = await countGlobalDraws(() => getQbOrder(AI_TID));
		await withTalent(talent);
		let order: number[] = [];
		const draws = await countGlobalDraws(async () => {
			order = await getQbOrder(AI_TID);
		});
		assert.deepStrictEqual(order, getExpectedQbOrder(AI_TID));
		assert.strictEqual(draws, before);
		assert.isUndefined(
			talentErrorOf((await loadStaffContext()).forTeam(AI_TID)),
		);
	},
);

test("a coach below the norm orders by misjudged scores, without global draws", async () => {
	const before = await countGlobalDraws(() => getQbOrder(AI_TID));
	await withTalent(0.5 - 2 * SD);
	let order: number[] = [];
	const draws = await countGlobalDraws(async () => {
		order = await getQbOrder(AI_TID);
	});
	const errorOf = await errorFor();
	assert.deepStrictEqual(order, getExpectedQbOrder(AI_TID, 0, errorOf));
	assert.notDeepEqual(order, getExpectedQbOrder(AI_TID));
	assert.strictEqual(draws, before);
});

test("the user's own coach misjudges too, and no rating changes", async () => {
	const userTid = g.get("userTid");
	await withTalent(0, userTid);
	const ratings = structuredClone(players.map((p) => p.ratings));
	const order = await getQbOrder(userTid);
	const errorOf = await errorFor(userTid);
	assert.deepStrictEqual(order, getExpectedQbOrder(userTid, 0, errorOf));
	assert.deepStrictEqual(
		players.map((p) => p.ratings),
		ratings,
	);
});

test("the misjudged order holds all season, whoever else is on the roster", async () => {
	await withTalent(0);
	const order = await getQbOrder(AI_TID);
	assert.deepStrictEqual(await getQbOrder(AI_TID), order);
	const without = players.filter((p) => p.pid !== order[0]);
	assert.deepStrictEqual(await getQbOrder(AI_TID, without), order.slice(1));
});

test("a new player slots in by the misjudged score", async () => {
	await withTalent(0);
	const order = await getQbOrder(AI_TID);
	const [newcomer] = order.splice(3, 1);
	const depth = { ...emptyDepth(), QB: order };
	const updated = await genDepth(players, depth, true, "QB", AI_TID);
	assert.strictEqual(updated.QB[3], newcomer);
});

test("the next season draws the error again", async () => {
	await withTalent(0);
	const season = g.get("season");
	const thisSeason = players.map((p) => p.pid).map(await errorFor());
	g.setWithoutSavingToDB("season", season + 1);
	const nextSeason = players.map((p) => p.pid).map(await errorFor());
	g.setWithoutSavingToDB("season", season);
	assert.notDeepEqual(nextSeason, thisSeason);
	assert.deepStrictEqual(
		players.map((p) => p.pid).map(await errorFor()),
		thisSeason,
	);
});

test("the error grows with the distance below the norm", async () => {
	await withTalent(0.5 - SD);
	const oneSd = await errorFor();
	await withTalent(0.5 - 2 * SD);
	const twoSds = await errorFor();
	for (const { pid } of players) {
		assert.closeTo(twoSds(pid), 2 * oneSd(pid), 1e-9);
	}
});

test("only players close to each other swap", async () => {
	await withTalent(0.5 - SD);
	const order = await getQbOrder(AI_TID);
	const clean = new Map(getQbScores(AI_TID).map((x) => [x.pid, x.score]));
	const swappedGaps = order.flatMap((pid, i) =>
		order
			.slice(i + 1)
			.map((below) => clean.get(below)! - clean.get(pid)!)
			.filter((gap) => gap > 0),
	);
	assert.isNotEmpty(swappedGaps);
	const sdOfDifference = TALENT_ERROR_OVR * Math.SQRT2;
	assert.isBelow(Math.max(...swappedGaps), FAR_APART_SDS * sdOfDifference);
});

test.each(["neutral", "off"] as const)(
	"a %s league ignores talent evaluation",
	async (mode) => {
		await withTalent(0);
		setTraitMode(mode);
		assert.deepStrictEqual(
			await getQbOrder(AI_TID),
			getExpectedQbOrder(AI_TID),
		);
	},
);
