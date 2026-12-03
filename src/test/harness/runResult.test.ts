import { assert, describe, test } from "vitest";
import { toRunResult } from "./runResult.ts";
import { NEUTRAL_TRAITS } from "../../worker/core/executive/testing/internals.ts";

describe("toRunResult", () => {
	test("shapes collected rows, with each season's cap room against that season's cap", () => {
		const result = toRunResult({
			seed: 3,
			mode: "drawn",
			fingerprint: "abc",
			gms: [{ eid: 1, tid: 4, archetype: "gambler", traits: NEUTRAL_TRAITS }],
			numPlayoffRounds: 4,
			teamSeasons: [
				{
					season: 2016,
					tid: 4,
					won: 10,
					lost: 7,
					tied: 0,
					playoffRoundsWon: 4,
					payroll: 150000,
					salaryCap: 200000,
					rosterSize: 53,
					rookiePayroll: 0,
				},
				{
					season: 2016,
					tid: 5,
					won: 3,
					lost: 14,
					tied: 0,
					playoffRoundsWon: -1,
					payroll: 210000,
					salaryCap: 200000,
					rosterSize: 53,
					rookiePayroll: 0,
				},
				{
					season: 2017,
					tid: 6,
					won: 9,
					lost: 8,
					tied: 0,
					playoffRoundsWon: 1,
					payroll: 199000,
					salaryCap: 215000,
					rosterSize: 53,
					rookiePayroll: 0,
				},
			],
			trades: [{ season: 2016, tids: [4, 5], pickRounds: [1, 2, 1] }],
			decisions: { drafts: [], signings: [], reSigns: [] },
			evidence: {},
			inputs: {},
		});
		assert.deepStrictEqual(
			result.teamSeasons.map((r) => [r.capRoom, r.madePlayoffs, r.wonTitle]),
			[
				[50000, true, true],
				[-10000, false, false],
				[16000, true, false],
			],
		);
		assert.deepStrictEqual(result.trades, [
			{ season: 2016, tids: [4, 5], firsts: 2 },
		]);
		assert.strictEqual(result.seed, 3);
		assert.strictEqual(result.gms[0]?.archetype, "gambler");
	});
});
