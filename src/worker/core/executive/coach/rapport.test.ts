import { assert, describe, test } from "vitest";
import { PHASE } from "../../../../common/constants.ts";
import type { CoachScheme } from "../../../../common/executiveTypes.ts";
import type { Player } from "../../../../common/types/player.ts";
import {
	arrivalGroups,
	fitShareOf,
	nextRapport,
	RAPPORT_KEEP,
	rapportTarget,
} from "./rapport.ts";

const SCHEME: CoachScheme = { offense: "airRaid", defense: "nickel" };
const SEASON = 2030;
const TID = 4;

const playerAt = (
	pos: string,
	transactions: { season: number; phase: number; tid: number; type: string }[],
) =>
	({
		transactions,
		ratings: [{ pos }],
	}) as unknown as Player;

describe("rapport", () => {
	test("a winning season raises it and a losing one lowers it", () => {
		const up = nextRapport(0.5, { winPct: 0.8, fitShare: undefined });
		const down = nextRapport(0.5, { winPct: 0.2, fitShare: undefined });
		assert.isAbove(up, 0.5);
		assert.isBelow(down, 0.5);
	});

	test("arrivals who fit the scheme raise it and arrivals who do not lower it", () => {
		assert.isAbove(nextRapport(0.5, { winPct: 0.5, fitShare: 1 }), 0.5);
		assert.isBelow(nextRapport(0.5, { winPct: 0.5, fitShare: 0 }), 0.5);
	});

	test("moves a share of the way and no more", () => {
		const evidence = { winPct: 1, fitShare: 1 };
		const next = nextRapport(0.2, evidence);
		assert.closeTo(
			next,
			RAPPORT_KEEP * 0.2 + (1 - RAPPORT_KEEP) * rapportTarget(evidence),
			1e-12,
		);
	});

	test("stays between zero and one", () => {
		let high = 0.9;
		let low = 0.1;
		for (let i = 0; i < 50; i++) {
			high = nextRapport(high, { winPct: 1, fitShare: 1 });
			low = nextRapport(low, { winPct: 0, fitShare: 0 });
		}
		assert.isAtMost(high, 1);
		assert.isAtLeast(low, 0);
	});

	test("with no evidence it does not move", () => {
		assert.strictEqual(
			nextRapport(0.63, { winPct: undefined, fitShare: undefined }),
			0.63,
		);
	});
});

describe("fitShareOf", () => {
	test("counts arrivals at the groups his schemes lean on", () => {
		assert.strictEqual(fitShareOf(SCHEME, ["QB", "SKILL", "OL", "DB"]), 0.75);
		assert.strictEqual(fitShareOf(SCHEME, ["ST", "OL"]), 0);
	});

	test("has no share without arrivals", () => {
		assert.isUndefined(fitShareOf(SCHEME, []));
	});
});

describe("arrivalGroups", () => {
	const arrived = (season: number, phase: number, type = "freeAgent") => [
		{ season, phase, tid: TID, type },
	];

	test("reads the transaction that brought each player to the team in the past year", () => {
		const players = [
			playerAt("QB", arrived(SEASON, PHASE.REGULAR_SEASON)),
			playerAt("CB", arrived(SEASON - 1, PHASE.FREE_AGENCY, "trade")),
			playerAt("OL", arrived(SEASON - 1, PHASE.REGULAR_SEASON)),
			playerAt("WR", arrived(SEASON - 3, PHASE.DRAFT, "draft")),
		];
		assert.deepStrictEqual(arrivalGroups(players, TID, SEASON), ["QB", "DB"]);
	});

	test("ignores imports and god mode moves", () => {
		const players = [
			playerAt("QB", arrived(SEASON, PHASE.REGULAR_SEASON, "import")),
			playerAt("RB", arrived(SEASON, PHASE.REGULAR_SEASON, "godMode")),
		];
		assert.deepStrictEqual(arrivalGroups(players, TID, SEASON), []);
	});
});
