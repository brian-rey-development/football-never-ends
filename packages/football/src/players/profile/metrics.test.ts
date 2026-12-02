import { describe, expect, test } from "vitest";
import { M, type MetricContext, type StatTotals } from "./metrics.ts";

const CONTEXT: MetricContext = { team: {}, league: {} };

const value = (key: keyof typeof M, t: StatTotals, context = CONTEXT) =>
	M[key].value(t, context);

describe("advanced profile metrics", () => {
	test.each([
		["epaPerDropback", { drb: 20, drbEpa: 3 }, 0.15],
		["dropbackSuccess", { drb: 20, drbSucc: 9 }, 0.45],
		["cpoe", { pssTrk: 20, pssCmpTrk: 14, pssCmpExp: 12.5 }, 0.075],
		["epaPerRun", { rusPly: 10, rusEpa: -0.5 }, -0.05],
		["runSuccess", { rusPly: 10, rusSucc: 4 }, 0.4],
		["epaPerTarget", { tgtTrk: 8, tgtEpa: 2 }, 0.25],
		["tgtAdot", { tgtTrk: 8, tgtAir: 72 }, 9],
		["yacPerRec", { recTrk: 5, recYac: 21 }, 4.2],
		["covEpaPerTgt", { covTgt: 10, covEpa: -1.2 }, -0.12],
		["covCmpPct", { covTgt: 10, covCmp: 6 }, 0.6],
	] as const)("%s", (key, totals, expected) => {
		expect(value(key, totals)).toBeCloseTo(expected, 10);
	});

	test("field goals over expected use the tracked kicks", () => {
		expect(
			value("fgOverExpected", {
				fg30: 8,
				fga30: 10,
				fgaTrk: 10,
				fgTrk: 8,
				fgExp: 7.2,
			}),
		).toBeCloseTo(0.08, 10);
	});

	test("field goals over expected fall back to league rates before tracking", () => {
		const league = { fg30: 80, fga30: 100 };
		expect(
			value("fgOverExpected", { fg30: 9, fga30: 10 }, { team: {}, league }),
		).toBeCloseTo(0.1, 10);
	});
});
