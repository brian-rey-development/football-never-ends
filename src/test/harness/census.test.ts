import { assert, describe, test } from "vitest";
import type { EvidenceInput } from "../../common/executiveEvidenceTypes.ts";
import { census, formatCensus } from "./census.ts";
import type { RunResult } from "./runResult.ts";
import { NEUTRAL_TRAITS } from "../../worker/core/executive/testing/internals.ts";

const input = (
	tenureSeasons: number,
	draftedCount: number,
	trades: number,
	signings: number,
): EvidenceInput => ({
	season: 2022,
	salaryCap: 200000,
	tenureSeasons,
	draftedCount,
	trades: Array.from({ length: trades }, () => ({
		season: 2021,
		received: [],
		sent: [],
	})),
	signings: Array.from({ length: signings }, () => ({
		season: 2021,
		age: 27,
		pos: "WR",
		amount: 1000,
		years: 2,
	})),
	draftPicks: [],
	reSigns: [],
	roster: [],
});

const gm = (tid: number) => ({
	eid: tid,
	tid,
	archetype: "gambler",
	traits: NEUTRAL_TRAITS,
});

const pick = (tid: number, season: number) => ({
	season,
	tid,
	age: 22,
	pos: "QB",
});

const sign = (tid: number, season: number) => ({
	...pick(tid, season),
	amount: 1000,
	years: 2,
});

// Two seasons of play. GM 1 drafts 4 and 2, GM 2 drafts 2 and 2.
const run = (): RunResult => ({
	seed: 1,
	mode: "drawn",
	fingerprint: "x",
	gms: [gm(1), gm(2)],
	teamSeasons: [1, 2].flatMap((season) =>
		[1, 2].map((tid) => ({
			season,
			tid,
			won: 8,
			lost: 9,
			tied: 0,
			payroll: 1,
			capRoom: 1,
			rosterSize: 50,
			rookiePayroll: 0,
			madePlayoffs: false,
			wonTitle: false,
		})),
	),
	trades: [],
	decisions: {
		drafts: [
			...Array.from({ length: 4 }, () => pick(1, 1)),
			...Array.from({ length: 2 }, () => pick(1, 2)),
			...Array.from({ length: 2 }, () => pick(2, 1)),
			...Array.from({ length: 2 }, () => pick(2, 2)),
		],
		signings: [sign(1, 1), sign(1, 2), sign(2, 1), sign(2, 1)],
		reSigns: [sign(1, 1), sign(2, 2)],
	},
	evidence: {},
	inputs: { 1: input(2, 6, 3, 0), 2: input(2, 4, 1, 0) },
});

const rowOf = (event: string) =>
	census([run()]).find((row) => row.event === event)!;

describe("census", () => {
	test("counts each event per GM and season with the spread between GMs", () => {
		const drafts = rowOf("draft picks");
		assert.strictEqual(drafts.perGmSeason, 2.5);
		assert.closeTo(drafts.sd, Math.SQRT2 / 2, 1e-9);
		assert.strictEqual(drafts.gms, 2);
		assert.strictEqual(rowOf("free agent signings").perGmSeason, 1);
		assert.strictEqual(rowOf("re-signs").perGmSeason, 0.5);
	});

	test("reads trades and the evidence counts from the evidence inputs", () => {
		assert.strictEqual(rowOf("trades (evidence)").perGmSeason, 1);
		assert.strictEqual(rowOf("draft picks (evidence)").perGmSeason, 2.5);
	});

	test("shows free agent signings the evidence misses as zero", () => {
		assert.strictEqual(rowOf("free agent signings (evidence)").perGmSeason, 0);
	});

	test("pools GMs from several runs", () => {
		const rows = census([run(), run()]);
		assert.strictEqual(rows.find((r) => r.event === "draft picks")?.gms, 4);
	});

	test("formats a table with one line per event", () => {
		const text = formatCensus(census([run()]));
		assert.match(text, /draft picks\s+2\.50/);
		assert.strictEqual(text.split("\n").length, census([run()]).length + 1);
	});
});
