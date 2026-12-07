import { assert, describe, test } from "vitest";
import type { InputAward } from "./awards.ts";
import {
	gapToLeader,
	pickText,
	summaryFacts,
	type Candidate,
} from "./model.ts";

const candidate = (pid: number, tid: number, score: number) =>
	({
		pid,
		firstName: "Sam",
		lastName: `P${pid}`,
		currentStats: { tid, score },
	}) as unknown as Candidate;

const race = (name: string, players: Candidate[]) =>
	({ name, numTeams: undefined, players, stats: [] }) as unknown as InputAward;

describe("award races model", () => {
	test("the summary names the user's best placement and the closest race", () => {
		const awards = [
			race("MVP", [candidate(1, 0, 80), candidate(2, 5, 60)]),
			race("DPOY", [candidate(3, 2, 30), candidate(4, 0, 29.5)]),
		];
		const [contenders, closest] = summaryFacts(awards, 5);
		assert.strictEqual(contenders!.value, "1, best is 2nd for MVP");
		assert.strictEqual(closest!.value, "DPOY, Sam P3 leads by 0.5");
	});

	test("a rookie's pick names the draft year only when it is not last year's", () => {
		const p = { draft: { round: 2, pick: 7, year: 2024 } } as Candidate;
		assert.strictEqual(pickText(p, 2025), "Round 2, pick 7");
		assert.strictEqual(pickText(p, 2026), "Round 2, pick 7 (2024)");
	});

	test("the gap to the leader is the score difference, zero for the leader itself", () => {
		const award = race("MVP", [candidate(1, 0, 80), candidate(2, 5, 62.5)]);
		assert.strictEqual(gapToLeader(award, award.players[0]!), 0);
		assert.strictEqual(gapToLeader(award, award.players[1]!), 17.5);
	});
});
