import { assert, describe, test } from "vitest";
import { PHASE } from "../../common/constants.ts";
import { countsTowardGate, gateFailures, type GateRow } from "./effectGate.ts";
import {
	evaluateTradeIntent,
	evaluateTurnover,
	periodSamples,
	type GmTradesRun,
} from "./gmTradesGate.ts";
import type {
	GmExitRow,
	TeamSeasonRow,
	TradeRow,
	TradeSide,
} from "./runResult.ts";

const FIRST = 2016;
const TEAMS = 8;
const GAMES = 17;

const NOTHING: TradeSide = { firsts: 0, vets: 0, owedAfter: 0 };

const strategyOf = (tid: number) =>
	tid < TEAMS / 2 ? ("contending" as const) : ("rebuilding" as const);

const teamSeason = (
	tid: number,
	season: number,
	overrides: Partial<TeamSeasonRow> = {},
): TeamSeasonRow => ({
	season,
	tid,
	won: 9,
	lost: GAMES - 9,
	tied: 0,
	payroll: 0,
	capRoom: 0,
	rosterSize: 53,
	rookiePayroll: 0,
	madePlayoffs: false,
	wonTitle: false,
	strategy: strategyOf(tid),
	gmEid: tid + 1,
	...overrides,
});

const league = (
	seasons: number,
	rowOf: (tid: number, season: number) => Partial<TeamSeasonRow> = () => ({}),
) =>
	Array.from({ length: seasons }, (_, k) =>
		Array.from({ length: TEAMS }, (_, tid) =>
			teamSeason(tid, FIRST + k, rowOf(tid, FIRST + k)),
		),
	).flat();

const makeRun = (overrides: Partial<GmTradesRun> = {}): GmTradesRun => ({
	seed: 1,
	gms: [],
	teamSeasons: league(4),
	trades: [],
	decisions: { drafts: [], signings: [], reSigns: [] },
	gmExits: [],
	...overrides,
});

// A contender sends a first and a rebuilder sends a veteran back
const swap = (
	season: number,
	contender: number,
	rebuilder: number,
	phase: number = PHASE.FREE_AGENCY,
	owedAfter = 1,
): TradeRow => ({
	season,
	tids: [contender, rebuilder],
	firsts: 1,
	phase,
	sent: [
		{ firsts: 1, vets: 0, owedAfter },
		{ firsts: 0, vets: 1, owedAfter: 0 },
	],
});

const row = (rows: readonly GateRow[], id: string) =>
	rows.find((r) => r.id === id)!;

describe("periodSamples", () => {
	test("an offseason trade counts for the strategy set that offseason", () => {
		const run = makeRun({ trades: [swap(FIRST, 0, 5)] });
		const samples = periodSamples(run);
		assert.lengthOf(samples, 3 * TEAMS);
		assert.deepStrictEqual(
			samples.filter((s) => s.firstsSent + s.vetsReceived > 0),
			[{ strategy: "contending", firstsSent: 1, vetsReceived: 1 }],
		);
	});

	test("a trade before the playoffs counts for the season before", () => {
		const flipped = (tid: number, season: number) =>
			season === FIRST && tid === 0 ? { strategy: "rebuilding" as const } : {};
		const run = makeRun({
			teamSeasons: league(4, flipped),
			trades: [swap(FIRST + 1, 0, 5, PHASE.REGULAR_SEASON)],
		});
		assert.deepStrictEqual(
			periodSamples(run).filter((s) => s.firstsSent > 0),
			[{ strategy: "rebuilding", firstsSent: 1, vetsReceived: 1 }],
		);
	});

	test("a trade before the first strategy was recorded is left out", () => {
		const run = makeRun({ trades: [swap(FIRST, 0, 5, PHASE.REGULAR_SEASON)] });
		assert.isTrue(periodSamples(run).every((s) => s.firstsSent === 0));
	});
});

describe("evaluateTradeIntent", () => {
	const everyone = (season: number) =>
		[0, 1, 2, 3].map((tid) => swap(season, tid, tid + 4));

	test("passes the direction rows when contenders buy veterans with firsts", () => {
		const trades = [FIRST, FIRST + 1, FIRST + 2].flatMap(everyone);
		const rows = evaluateTradeIntent([makeRun({ trades })]);
		assert.isTrue(row(rows, "T1").pass, row(rows, "T1").detail);
		assert.isTrue(row(rows, "T2").pass, row(rows, "T2").detail);
		assert.isTrue(row(rows, "T4").pass);
		assert.deepStrictEqual(
			rows.filter(countsTowardGate).map((r) => r.id),
			["T4"],
		);
	});

	test("fails the direction rows when the firsts go the other way", () => {
		const backwards = [FIRST, FIRST + 1, FIRST + 2]
			.flatMap(everyone)
			.map((trade) => ({
				...trade,
				tids: [trade.tids[1], trade.tids[0]] as [number, number],
			}));
		const rows = evaluateTradeIntent([makeRun({ trades: backwards })]);
		assert.isFalse(row(rows, "T1").pass);
		assert.isFalse(row(rows, "T2").pass);
	});

	test("fails the pick stock row when a side owes three firsts", () => {
		const trades = [swap(FIRST, 0, 5, PHASE.FREE_AGENCY, 3)];
		const rows = evaluateTradeIntent([makeRun({ trades })]);
		assert.isFalse(row(rows, "T4").pass);
		assert.include(row(rows, "T4").detail, "most owed after any trade 3");
	});

	test("fails the activity row when one team trades without end", () => {
		const trades = Array.from({ length: 13 }, () => ({
			...swap(FIRST, 0, 5),
			sent: [NOTHING, NOTHING] as [TradeSide, TradeSide],
		}));
		const rows = evaluateTradeIntent([makeRun({ trades })]);
		assert.isFalse(row(rows, "A1").pass);
	});

	test("says so when the leagues carry no trade sides", () => {
		const rows = evaluateTradeIntent([makeRun()]);
		assert.isFalse(row(rows, "T4").pass);
		assert.include(row(rows, "T4").detail, "no trade sides");
	});
});

describe("evaluateTurnover", () => {
	const SEASONS = 10;
	const FIRED_TID = 2;
	const NEW_EID = 100;
	const firedAfter = (seasons: number): GmExitRow => ({
		eid: FIRED_TID + 1,
		tid: FIRED_TID,
		season: FIRST + seasons - 1,
		reason: "fired",
	});
	// The fired GM loses, and his successor takes the team the season after
	const withFiring = (seasons: number, won: number) =>
		league(SEASONS, (tid, season) => {
			if (tid !== FIRED_TID) {
				return {};
			}
			return season < FIRST + seasons
				? { won, lost: GAMES - won }
				: { gmEid: NEW_EID };
		});
	const twoLeagues = (seasons: number, won: number) => {
		const run = makeRun({
			teamSeasons: withFiring(seasons, won),
			gmExits: [firedAfter(seasons)],
		});
		return [run, { ...run, seed: 2 }];
	};

	test("a losing GM fired after four seasons passes the firing rows", () => {
		const rows = evaluateTurnover(twoLeagues(4, 5));
		assert.isTrue(row(rows, "G2").pass, row(rows, "G2").detail);
		assert.isTrue(row(rows, "G3").pass, row(rows, "G3").detail);
		assert.isTrue(row(rows, "G4").pass);
		assert.isTrue(row(rows, "G5").pass);
	});

	test("tenure is GM seasons per departure", () => {
		const rows = evaluateTurnover(twoLeagues(4, 5));
		assert.include(row(rows, "G1").detail, "GM seasons per departure 80.000");
		assert.isFalse(row(rows, "G1").pass);
	});

	test("firing a GM with a fair record fails the losing run row", () => {
		const rows = evaluateTurnover(twoLeagues(4, 8));
		assert.isFalse(row(rows, "G2").pass);
	});

	test("an early firing fails unless the record was a collapse", () => {
		assert.isFalse(row(evaluateTurnover(twoLeagues(2, 6)), "G3").pass);
		assert.isTrue(row(evaluateTurnover(twoLeagues(2, 3)), "G3").pass);
	});

	test("a team season without a GM fails the staffing row", () => {
		const teamSeasons = league(SEASONS).map((r) =>
			r.tid === 1 && r.season === FIRST + 3 ? { ...r, gmEid: undefined } : r,
		);
		const rows = evaluateTurnover([makeRun({ teamSeasons })]);
		assert.isFalse(row(rows, "G4").pass);
		assert.include(row(rows, "G4").detail, "1 team seasons without a GM");
	});

	test("more GM changes in a season than the NFL has seen fails the round, retirements included", () => {
		const gmExits = Array.from({ length: TEAMS }, (_, tid) => ({
			eid: tid + 1,
			tid,
			season: FIRST + 3,
			reason: tid % 2 === 0 ? ("fired" as const) : ("retired" as const),
		}));
		const rows = evaluateTurnover([makeRun({ gmExits })]);
		assert.isFalse(row(rows, "G5").pass);
		assert.include(
			gateFailures(rows).map((r) => r.id),
			"G5",
		);
	});

	test("leagues played without turnover say there is nothing to judge and fail no round", () => {
		const rows = evaluateTurnover([makeRun()]);
		assert.include(row(rows, "G1").detail, "no GM departures");
		assert.lengthOf(gateFailures(rows), 0);
	});
});
