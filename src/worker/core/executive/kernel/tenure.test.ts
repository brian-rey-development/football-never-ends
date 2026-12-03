import { makeOwner } from "../../../../test/gmFixtures.ts";
import { assert, describe, test } from "vitest";
import { PHASE } from "../../../../common/constants.ts";
import type {
	ExecutiveTenure,
	GmExecutive,
	TenureMark,
} from "../../../../common/executiveTypes.ts";
import type { Phase } from "../../../../common/types/phase.ts";
import {
	compareMarks,
	firstSeasonPlayed,
	gmInCharge,
	hasOpenTenure,
	lastSeasonInCharge,
	lastSeasonPlayed,
	openTenureOf,
	openTenureOn,
	seasonsInCharge,
	tenureCovers,
	yearsInRole,
} from "./tenure.ts";

const makeExecutive = (
	eid: number,
	role: GmExecutive["role"],
	tenures: GmExecutive["tenures"],
): GmExecutive => ({
	eid,
	role,
	firstName: "Test",
	lastName: `Person${eid}`,
	gender: "male",
	born: { year: 1970 },
	background: "analytics",
	archetype: "gambler",
	traits: {
		version: 1,
		winNow: 0.5,
		pickValue: 0.5,
		riskTolerance: 0.5,
		capDiscipline: 0.5,
		activity: 0.5,
		endowment: 0.5,
		candor: 0.5,
		positional: {
			QB: 0.5,
			OL: 0.5,
			DL: 0.5,
			LB: 0.5,
			DB: 0.5,
			SKILL: 0.5,
			ST: 0.5,
		},
	},
	voice: {
		sentenceParts: 1,
		formality: 0.5,
		bluntness: 0.5,
		tics: [],
		ticRate: 0.25,
	},
	tenures,
	memories: [],
	quotes: [],
});

const at = (season: number, phase: Phase): TenureMark => ({ season, phase });

describe("tenureCovers", () => {
	test("tenure covers its start and open tenures", () => {
		const open = { tid: 3, start: at(2024, PHASE.PRESEASON) };
		assert.strictEqual(tenureCovers(open, 3, at(2027, PHASE.DRAFT)), true);
		assert.strictEqual(tenureCovers(open, 3, at(2024, PHASE.PRESEASON)), true);
		assert.strictEqual(
			tenureCovers(open, 3, at(2023, PHASE.FREE_AGENCY)),
			false,
		);
		assert.strictEqual(tenureCovers(open, 4, at(2025, PHASE.PRESEASON)), false);
	});

	test("the end mark belongs to the successor, not to the tenure", () => {
		const closed = {
			tid: 3,
			start: at(2020, PHASE.PRESEASON),
			end: at(2022, PHASE.REGULAR_SEASON),
		};
		assert.strictEqual(
			tenureCovers(closed, 3, at(2022, PHASE.PRESEASON)),
			true,
		);
		assert.strictEqual(
			tenureCovers(closed, 3, at(2022, PHASE.REGULAR_SEASON)),
			false,
		);
		assert.strictEqual(
			tenureCovers(closed, 3, at(2023, PHASE.PRESEASON)),
			false,
		);
	});

	test("a tenure that starts and ends at the same mark covers nothing", () => {
		const mark = at(2025, PHASE.DRAFT);
		const empty = { tid: 3, start: mark, end: mark };
		assert.strictEqual(tenureCovers(empty, 3, mark), false);
	});
});

describe("gmInCharge", () => {
	test("gmInCharge ignores owners", () => {
		const owner = makeOwner(1, 5);
		const gm = makeExecutive(2, "gm", [
			{ tid: 5, start: at(2020, PHASE.PRESEASON) },
		]);
		assert.strictEqual(gmInCharge([owner, gm], 5, at(2025, PHASE.DRAFT)), gm);
	});

	test("returns undefined when no GM covers the mark", () => {
		const gm = makeExecutive(2, "gm", [
			{
				tid: 5,
				start: at(2020, PHASE.PRESEASON),
				end: at(2022, PHASE.PRESEASON),
			},
		]);
		assert.strictEqual(gmInCharge([gm], 5, at(2025, PHASE.DRAFT)), undefined);
		assert.strictEqual(gmInCharge([gm], 6, at(2021, PHASE.DRAFT)), undefined);
	});

	test("matches a later tenure of a GM with several tenures", () => {
		const gm = makeExecutive(2, "gm", [
			{
				tid: 5,
				start: at(2010, PHASE.PRESEASON),
				end: at(2015, PHASE.PRESEASON),
			},
			{ tid: 9, start: at(2015, PHASE.PRESEASON) },
		]);
		assert.strictEqual(gmInCharge([gm], 9, at(2020, PHASE.DRAFT)), gm);
		assert.strictEqual(gmInCharge([gm], 5, at(2020, PHASE.DRAFT)), undefined);
	});

	test("a mid-season handover attributes each phase to one GM in any order", () => {
		const handover = at(2027, PHASE.AFTER_TRADE_DEADLINE);
		const before = makeExecutive(1, "gm", [
			{ tid: 7, start: at(2026, PHASE.PRESEASON), end: handover },
		]);
		const after = makeExecutive(2, "gm", [{ tid: 7, start: handover }]);
		for (const executives of [
			[before, after],
			[after, before],
		]) {
			assert.strictEqual(
				gmInCharge(executives, 7, at(2027, PHASE.REGULAR_SEASON)),
				before,
			);
			assert.strictEqual(gmInCharge(executives, 7, handover), after);
			assert.strictEqual(
				gmInCharge(executives, 7, at(2027, PHASE.PLAYOFFS)),
				after,
			);
			assert.strictEqual(
				gmInCharge(executives, 7, at(2028, PHASE.PRESEASON)),
				after,
			);
		}
	});

	test("a team that never changes GM attributes every mark to that GM", () => {
		const gm = makeExecutive(1, "gm", [
			{ tid: 7, start: at(2026, PHASE.PRESEASON) },
		]);
		for (const mark of [
			at(2026, PHASE.PRESEASON),
			at(2026, PHASE.FREE_AGENCY),
			at(2030, PHASE.REGULAR_SEASON),
		]) {
			assert.strictEqual(gmInCharge([gm], 7, mark), gm);
		}
	});
});

describe("marks with an event cursor", () => {
	const mark = (season: number, phase: Phase, eventEid?: number): TenureMark =>
		eventEid === undefined ? { season, phase } : { season, phase, eventEid };

	test("a mid-phase handover credits the first GM's earlier events and none after", () => {
		const handover = mark(2027, PHASE.REGULAR_SEASON, 500);
		const before = makeExecutive(1, "gm", [
			{ tid: 7, start: mark(2026, PHASE.PRESEASON, 0), end: handover },
		]);
		const after = makeExecutive(2, "gm", [{ tid: 7, start: handover }]);
		const eventAt = (eid: number) => mark(2027, PHASE.REGULAR_SEASON, eid);
		assert.strictEqual(gmInCharge([before, after], 7, eventAt(499)), before);
		assert.strictEqual(gmInCharge([before, after], 7, eventAt(500)), after);
		assert.strictEqual(gmInCharge([after, before], 7, eventAt(499)), before);
	});

	test("a phase-only mark still compares by season and phase", () => {
		assert.isBelow(
			compareMarks(mark(2026, PHASE.DRAFT), mark(2027, PHASE.PRESEASON)),
			0,
		);
		assert.isBelow(
			compareMarks(mark(2027, PHASE.PLAYOFFS), mark(2027, PHASE.DRAFT)),
			0,
		);
		assert.strictEqual(
			compareMarks(mark(2027, PHASE.DRAFT), mark(2027, PHASE.DRAFT)),
			0,
		);
	});

	test("a phase-only start covers every event of its phase", () => {
		const tenure = { tid: 3, start: mark(2027, PHASE.REGULAR_SEASON) };
		assert.isTrue(tenureCovers(tenure, 3, mark(2027, PHASE.REGULAR_SEASON, 0)));
		assert.isTrue(tenureCovers(tenure, 3, mark(2027, PHASE.REGULAR_SEASON, 9)));
	});

	test("a cursor orders an expansion draft after the phase it interrupted", () => {
		const start = mark(2027, PHASE.PRESEASON, 100);
		const end = mark(2027, PHASE.FREE_AGENCY, 500);
		const tenure = { tid: 3, start, end };
		const interlude = (eid: number) => mark(2027, PHASE.EXPANSION_DRAFT, eid);
		assert.isTrue(tenureCovers(tenure, 3, interlude(450)));
		assert.isFalse(tenureCovers(tenure, 3, interlude(550)));
		assert.isFalse(tenureCovers(tenure, 3, interlude(50)));
	});

	test("without cursors an interlude phase ranks with the draft", () => {
		assert.isAbove(
			compareMarks(
				mark(2027, PHASE.EXPANSION_DRAFT),
				mark(2027, PHASE.PLAYOFFS),
			),
			0,
		);
		assert.isBelow(
			compareMarks(
				mark(2027, PHASE.FANTASY_DRAFT),
				mark(2027, PHASE.RESIGN_PLAYERS),
			),
			0,
		);
	});
});

const job = (
	startSeason: number,
	endSeason?: number,
	tid = 1,
): ExecutiveTenure => ({
	tid,
	start: at(startSeason, PHASE.PRESEASON),
	...(endSeason === undefined ? {} : { end: at(endSeason, PHASE.PRESEASON) }),
});

describe("open tenures", () => {
	const closed = job(2015, 2016, 1);
	const open = job(2019, undefined, 2);

	test("finds the one that has no end, on any team or on a given one", () => {
		const person = { tenures: [closed, open] };
		assert.strictEqual(openTenureOf(person), open);
		assert.strictEqual(openTenureOn(person, 2), open);
		assert.isUndefined(openTenureOn(person, 1));
		assert.isTrue(hasOpenTenure(person));
		assert.isFalse(hasOpenTenure({ tenures: [closed] }));
	});
});

describe("yearsInRole", () => {
	test("counts every season a tenure touches, open or closed", () => {
		assert.strictEqual(yearsInRole([job(2017)], 2019), 3);
		assert.strictEqual(yearsInRole([job(2017, 2018)], 2019), 2);
	});

	test("adds up separate tenures and is never zero for a hired person", () => {
		assert.strictEqual(yearsInRole([job(2015, 2016), job(2019)], 2019), 3);
		assert.strictEqual(yearsInRole([job(2019)], 2019), 1);
	});

	test("a person with no tenures has no years", () => {
		assert.strictEqual(yearsInRole([], 2019), 0);
	});
});

describe("tenure seasons", () => {
	test("the last season in charge stops at the current one", () => {
		assert.strictEqual(lastSeasonInCharge(job(2017), 2019), 2019);
		assert.strictEqual(lastSeasonInCharge(job(2017, 2018), 2019), 2018);
		assert.strictEqual(lastSeasonInCharge(job(2017, 2025), 2019), 2019);
	});

	test("a tenure that began after the playoffs starts counting the next year", () => {
		const late = { tid: 1, start: at(2020, PHASE.DRAFT) };
		assert.strictEqual(firstSeasonPlayed(late), 2021);
		assert.strictEqual(firstSeasonPlayed(job(2020)), 2020);
	});

	test("a tenure that ended before the playoffs did not play that season", () => {
		const early = { ...job(2018), end: at(2020, PHASE.REGULAR_SEASON) };
		const late = { ...job(2018), end: at(2020, PHASE.DRAFT) };
		assert.strictEqual(lastSeasonPlayed(early, 2022), 2019);
		assert.strictEqual(lastSeasonPlayed(late, 2022), 2020);
		assert.strictEqual(lastSeasonPlayed(job(2018), 2022), 2022);
	});

	test("seasons in charge count the current one only as far as it has gone", () => {
		const now = { season: 2020, phase: PHASE.PRESEASON };
		assert.strictEqual(seasonsInCharge([job(2018)], now), 2);
		assert.strictEqual(seasonsInCharge([], now), 0);
	});
});
