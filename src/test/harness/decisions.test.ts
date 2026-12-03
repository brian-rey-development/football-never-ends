import { assert, describe, test } from "vitest";
import type { Contract } from "../../common/types/contract.ts";
import type { EventBBGM } from "../../common/types/events.ts";
import {
	decisionMetrics,
	extractDecisions,
	type DecisionPlayer,
} from "./decisions.ts";

const TIDS = new Set([3, 4]);

const contract = (
	eid: number | undefined,
	type: Contract["type"],
	amounts: number[],
): Contract => ({ type, eid, start: 2020, amounts, payments: [] });

const player = (
	born: number,
	contracts: Contract[],
	ratings: { season: number; pos: string }[] = [{ season: 2020, pos: "QB" }],
): DecisionPlayer => ({
	born: { year: born },
	contracts,
	ratings,
});

const draftEvent = (eid: number, pid: number, tid: number): EventBBGM =>
	({
		eid,
		type: "draft",
		text: "",
		pids: [pid],
		tids: [tid],
		season: 2020,
	}) as EventBBGM;

const signEvent = (
	eid: number,
	type: "freeAgent" | "reSigned",
	pid: number,
	tid: number,
	season = 2020,
): EventBBGM => ({ eid, type, pids: [pid], tids: [tid], season }) as EventBBGM;

describe("extractDecisions", () => {
	test("reads draft age and position from the pick's season", () => {
		const players = new Map([
			[
				1,
				player(
					1998,
					[],
					[
						{ season: 2019, pos: "S" },
						{ season: 2020, pos: "OL" },
					],
				),
			],
		]);
		const { drafts } = extractDecisions(
			{ events: [draftEvent(10, 1, 3)], players },
			TIDS,
		);
		assert.deepStrictEqual(drafts, [
			{ season: 2020, tid: 3, age: 22, pos: "OL" },
		]);
	});

	test("counts the seasons of a free agent contract from the contract itself", () => {
		const players = new Map([
			[7, player(1993, [contract(20, "freeAgent", [3000, 3000, 3000])])],
		]);
		const { signings, reSigns } = extractDecisions(
			{ events: [signEvent(20, "freeAgent", 7, 4)], players },
			TIDS,
		);
		assert.deepStrictEqual(signings, [
			{ season: 2020, tid: 4, age: 27, pos: "QB", amount: 3000, years: 3 },
		]);
		assert.deepStrictEqual(reSigns, []);
	});

	test("reads a re-sign into its own list", () => {
		const players = new Map([
			[7, player(1993, [contract(21, "reSign", [2000, 2100])])],
		]);
		const { signings, reSigns } = extractDecisions(
			{ events: [signEvent(21, "reSigned", 7, 3)], players },
			TIDS,
		);
		assert.deepStrictEqual(signings, []);
		assert.deepStrictEqual(reSigns, [
			{ season: 2020, tid: 3, age: 27, pos: "QB", amount: 2000, years: 2 },
		]);
	});

	test("skips rookie contracts, other teams, and events with no matching contract", () => {
		const players = new Map([
			[1, player(1998, [contract(30, "rookie", [900, 900, 900, 900])])],
			[2, player(1990, [contract(31, "freeAgent", [1000])])],
			[3, player(1990, [contract(99, "freeAgent", [1000])])],
		]);
		const events = [
			signEvent(30, "freeAgent", 1, 3),
			signEvent(31, "freeAgent", 2, 12),
			signEvent(32, "freeAgent", 3, 3),
			signEvent(33, "freeAgent", 404, 3),
		];
		const result = extractDecisions({ events, players }, TIDS);
		assert.deepStrictEqual(result, { drafts: [], signings: [], reSigns: [] });
	});

	test("picks the contract of this event when a player signed several", () => {
		const players = new Map([
			[
				7,
				player(1993, [
					contract(40, "freeAgent", [1000]),
					contract(41, "reSign", [2000, 2000, 2000, 2000]),
				]),
			],
		]);
		const { reSigns } = extractDecisions(
			{ events: [signEvent(41, "reSigned", 7, 3, 2022)], players },
			TIDS,
		);
		assert.strictEqual(reSigns[0]?.years, 4);
		assert.strictEqual(reSigns[0]?.season, 2022);
	});
});

describe("decisionMetrics", () => {
	test("reads the draft age share, the OL share of picks and the contract years of one GM", () => {
		const decisions = {
			drafts: [
				{ season: 1, tid: 3, age: 21, pos: "OL" },
				{ season: 1, tid: 3, age: 22, pos: "QB" },
				{ season: 2, tid: 3, age: 23, pos: "OL" },
				{ season: 2, tid: 4, age: 21, pos: "DL" },
			],
			signings: [
				{ season: 1, tid: 3, age: 27, pos: "QB", amount: 1, years: 1 },
				{ season: 1, tid: 4, age: 27, pos: "QB", amount: 1, years: 5 },
			],
			reSigns: [{ season: 1, tid: 3, age: 27, pos: "QB", amount: 1, years: 3 }],
		};
		assert.deepStrictEqual(decisionMetrics(decisions, 3), {
			draftAge: 2 / 3,
			draftShareOL: 2 / 3,
			contractYears: 2,
		});
	});

	test("leaves out what has nothing behind it", () => {
		const empty = { drafts: [], signings: [], reSigns: [] };
		assert.deepStrictEqual(decisionMetrics(empty, 3), {});
	});
});
