import { assert, describe, test } from "vitest";
import { PHASE } from "../../../../../common/constants.ts";
import type {
	EventBBGM,
	EventBBGMWithoutKey,
} from "../../../../../common/types/events.ts";
import type { ExecutiveTenure } from "../../../../../common/executiveTypes.ts";
import type { Phase } from "../../../../../common/types/phase.ts";
import { buildEvidenceInput } from "./build.ts";
import type { EvidenceSource } from "./build.ts";
import type { PlayerFacts } from "./playerFacts.ts";

const SEASON = 2016;
const TID = 1;
const OTHER_TID = 0;
const TENURE: ExecutiveTenure = {
	tid: TID,
	start: { season: SEASON - 1, phase: PHASE.PRESEASON },
};

const facts = (pid: number, bornYear: number, pos = "WR"): PlayerFacts => ({
	pid,
	firstName: "Test",
	lastName: `P${pid}`,
	born: { year: bornYear },
	draft: { round: 1, pick: 1 },
	ratings: [
		{ season: SEASON - 1, pos: "RB" },
		{ season: SEASON, pos },
	],
});

let nextEid = 1;

const sourceOf = (
	events: EventBBGMWithoutKey[],
	players: PlayerFacts[],
): EvidenceSource => ({
	tenures: [TENURE],
	tid: TID,
	season: SEASON,
	phase: PHASE.REGULAR_SEASON,
	payrollSeason: SEASON,
	salaryCap: 200_000,
	events: events.map((event) => ({ ...event, eid: nextEid++ }) as EventBBGM),
	players: new Map(players.map((p) => [p.pid, p])),
	roster: [],
});

const signing = (
	type: "freeAgent" | "reSigned",
	pid: number,
	phase: Phase | undefined,
	contract: { amount: number; exp: number; rookie?: true } | undefined,
	season = SEASON,
	tid = TID,
): EventBBGMWithoutKey => ({
	type,
	pids: [pid],
	tids: [tid],
	season,
	...(phase === undefined ? {} : { phase }),
	...(contract === undefined ? {} : { contract }),
});

const draft = (
	pid: number,
	tid = TID,
	season = SEASON,
): EventBBGMWithoutKey => ({
	type: "draft",
	text: "A pick",
	pids: [pid],
	tids: [tid],
	season,
});

describe("signings", () => {
	test("a regular season signing counts the season it is made in", () => {
		const input = buildEvidenceInput(
			sourceOf(
				[
					signing("freeAgent", 1, PHASE.REGULAR_SEASON, {
						amount: 5000,
						exp: SEASON + 2,
					}),
				],
				[facts(1, SEASON - 27, "QB")],
			),
		);
		assert.deepStrictEqual(input.signings, [
			{ season: SEASON, age: 27, pos: "QB", amount: 5000, years: 3 },
		]);
	});

	test("a free agency signing starts paying the next season", () => {
		const input = buildEvidenceInput(
			sourceOf(
				[
					signing("freeAgent", 1, PHASE.FREE_AGENCY, {
						amount: 5000,
						exp: SEASON + 2,
					}),
				],
				[facts(1, SEASON - 27)],
			),
		);
		assert.strictEqual(input.signings[0]!.years, 2);
	});

	test("a signing with no phase is dated to free agency", () => {
		const input = buildEvidenceInput(
			sourceOf(
				[signing("freeAgent", 1, undefined, { amount: 1, exp: SEASON + 1 })],
				[facts(1, SEASON - 25)],
			),
		);
		assert.strictEqual(input.signings[0]!.years, 1);
	});

	test("a signing with no contract, or with a rookie one, is not recorded", () => {
		const input = buildEvidenceInput(
			sourceOf(
				[
					signing("freeAgent", 1, PHASE.FREE_AGENCY, undefined),
					signing("freeAgent", 2, PHASE.FREE_AGENCY, {
						amount: 1,
						exp: SEASON + 3,
						rookie: true,
					}),
				],
				[facts(1, SEASON - 25), facts(2, SEASON - 22)],
			),
		);
		assert.deepStrictEqual(input.signings, []);
	});

	test("a signing by another team, before the tenure or of an unknown player is left out", () => {
		const contract = { amount: 1, exp: SEASON + 1 };
		const input = buildEvidenceInput(
			sourceOf(
				[
					signing(
						"freeAgent",
						1,
						PHASE.FREE_AGENCY,
						contract,
						SEASON,
						OTHER_TID,
					),
					signing("freeAgent", 1, PHASE.FREE_AGENCY, contract, SEASON - 3),
					signing("freeAgent", 99, PHASE.FREE_AGENCY, contract),
				],
				[facts(1, SEASON - 25)],
			),
		);
		assert.deepStrictEqual(input.signings, []);
	});
});

describe("re-signs", () => {
	test("a re-sign records its price and length, and is not a signing", () => {
		const input = buildEvidenceInput(
			sourceOf(
				[
					signing("reSigned", 1, PHASE.RESIGN_PLAYERS, {
						amount: 7000,
						exp: SEASON + 2,
					}),
				],
				[facts(1, SEASON - 30)],
			),
		);
		assert.deepStrictEqual(input.reSigns, [
			{ season: SEASON, amount: 7000, years: 2 },
		]);
		assert.deepStrictEqual(input.signings, []);
	});

	test("a re-sign with no contract or by another team is left out", () => {
		const input = buildEvidenceInput(
			sourceOf(
				[
					signing("reSigned", 1, PHASE.RESIGN_PLAYERS, undefined),
					signing(
						"reSigned",
						1,
						PHASE.RESIGN_PLAYERS,
						{ amount: 1, exp: SEASON + 1 },
						SEASON,
						OTHER_TID,
					),
				],
				[facts(1, SEASON - 30)],
			),
		);
		assert.deepStrictEqual(input.reSigns, []);
	});
});

describe("draft picks", () => {
	test("a pick has the age at the draft and the position of that season", () => {
		const input = buildEvidenceInput(
			sourceOf([draft(1)], [facts(1, SEASON - 22, "OL")]),
		);
		assert.deepStrictEqual(input.draftPicks, [
			{ season: SEASON, age: 22, pos: "OL" },
		]);
		assert.strictEqual(input.draftedCount, 1);
	});

	test("a pick outside the tenure or by another team is left out", () => {
		const input = buildEvidenceInput(
			sourceOf(
				[draft(1, TID, SEASON - 3), draft(2, OTHER_TID)],
				[facts(1, SEASON - 22), facts(2, SEASON - 22)],
			),
		);
		assert.deepStrictEqual(input.draftPicks, []);
	});

	test("a pick whose player has no facts is skipped but still counted as drafted", () => {
		const input = buildEvidenceInput(sourceOf([draft(99)], []));
		assert.deepStrictEqual(input.draftPicks, []);
		assert.strictEqual(input.draftedCount, 1);
	});
});
