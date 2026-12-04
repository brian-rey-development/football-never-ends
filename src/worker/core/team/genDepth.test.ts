import { afterEach, assert, beforeAll, test } from "vitest";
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

const getQbOrder = async (tid?: number) =>
	(await genDepth(players, emptyDepth(), false, "QB", tid)).QB;

// What the team's own estimates say the order should be
const getExpectedQbOrder = (tid: number, youthSds = 0) => {
	const scores = players.map((p) => {
		const row = last(p.ratings);
		const { ovrs } = getTeamEstimate(tid, p, row, { intervals: false });
		const bonus = row.pos === "QB" ? POSITION_BONUS : 0;
		const age = g.get("season") - p.born.year;
		const ageEdge = Math.max(
			-1,
			Math.min(1, (YOUTH_PIVOT_AGE - age) / YOUTH_AGE_RANGE),
		);
		return { pid: p.pid, score: ovrs!.QB! + bonus + youthSds * ageEdge };
	});
	scores.sort((a, b) => b.score - a.score || b.pid - a.pid);
	return scores.map((x) => x.pid);
};

const withCoachYouth = async (youth: number) => {
	const coach = makeCoach(1, AI_TID);
	coach.traits = { ...coach.traits, youth };
	await resetCache({ executives: [coach] });
	resetExecutiveState();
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
