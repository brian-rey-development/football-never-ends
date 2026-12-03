import { describe, expect, test } from "vitest";
import {
	processPlayerStats,
	statFunctions,
	type StatRow,
} from "./processPlayerStats.ts";
import type { PlayerStatsToProcess } from "./types/player.ts";

const DERIVED_ADVANCED = [
	"drbEpaPer",
	"drbSuccPct",
	"cpoe",
	"adot",
	"rusEpaPer",
	"rusSuccPct",
	"rusExplPct",
	"tgtEpaPer",
	"tgtSuccPct",
	"tgtAdot",
	"yacPerRec",
	"covEpaPer",
	"covCmpPct",
	"fgoe",
] as const;

const ZERO_ROW = new Proxy({}, { get: () => 0 }) as StatRow;

const row = (values: Partial<StatRow>) =>
	new Proxy(values, {
		get: (target, key: string) => target[key as keyof StatRow] ?? 0,
	}) as StatRow;

describe("advanced derived stats", () => {
	test("EPA per dropback", () => {
		expect(statFunctions.drbEpaPer(row({ drb: 10, drbEpa: 1.5 }))).toBeCloseTo(
			0.15,
			10,
		);
	});

	test("CPOE is completions over expected per tracked attempt, in points", () => {
		expect(
			statFunctions.cpoe(row({ pssTrk: 20, pssCmpTrk: 14, pssCmpExp: 12.5 })),
		).toBeCloseTo(7.5, 10);
	});

	test("rates ignore attempts from before tracking", () => {
		expect(
			statFunctions.adot(row({ pss: 300, pssTrk: 10, pssAir: 80 })),
		).toBeCloseTo(8, 10);
	});

	test("field goals over expected count only tracked kicks", () => {
		expect(
			statFunctions.fgoe(
				row({ fg30: 20, fga30: 24, fgaTrk: 4, fgTrk: 3, fgExp: 3.4 }),
			),
		).toBeCloseTo(-0.4, 10);
	});

	test("derived rates without data are undefined", () => {
		for (const key of DERIVED_ADVANCED) {
			expect(statFunctions[key](ZERO_ROW), key).toBeUndefined();
		}
	});
});

describe("processPlayerStats with advanced stats", () => {
	const noFantasy = () => {
		throw new Error("unused");
	};

	test("a season before tracking shows no value for advanced counts and rates", () => {
		const season = {
			pss: 500,
			pssCmp: 330,
			gp: 17,
		} as unknown as PlayerStatsToProcess;
		const processed = processPlayerStats(
			season,
			["pss", "drb", "drbEpaPer", "cpoe", "covEpaPer", "fgoe"],
			undefined,
			noFantasy,
		);
		expect(processed).toMatchObject({
			pss: 500,
			drb: undefined,
			drbEpaPer: undefined,
			cpoe: undefined,
			covEpaPer: undefined,
			fgoe: undefined,
		});
	});

	test("a tracked season keeps zero counts and leaves empty rates without a value", () => {
		const season = row({ advGp: 17, rec: 40, tgtTrk: 60, tgtEpa: 9 });
		const processed = processPlayerStats(
			season,
			["rusPly", "rusEpaPer", "tgtEpaPer"],
			undefined,
			noFantasy,
		);
		expect(processed.rusPly).toBe(0);
		expect(processed.rusEpaPer).toBeUndefined();
		expect(processed.tgtEpaPer).toBeCloseTo(0.15, 10);
	});
});
