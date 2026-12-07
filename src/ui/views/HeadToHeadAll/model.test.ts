import { assert, describe, test } from "vitest";
import { matchupsOf, type MatrixTeam } from "./model.ts";

const team = (tid: number): MatrixTeam => ({
	tid,
	abbrev: `T${tid}`,
	name: "Name",
	region: "Region",
	disabled: false,
});

const record = (won: number, lost: number) => ({
	won,
	lost,
	tied: 0,
	otl: 0,
	winp: won / (won + lost),
});

describe("matchupsOf", () => {
	test("each pair appears once, led by the team that won more", () => {
		const records = new Map([
			[0, new Map([[1, record(1, 3)]])],
			[1, new Map([[0, record(3, 1)]])],
		]);
		const rows = matchupsOf(records, [team(0), team(1)]);
		assert.strictEqual(rows.length, 1);
		assert.strictEqual(rows[0]!.team.tid, 1);
		assert.strictEqual(rows[0]!.opponent.tid, 0);
	});

	test("teams that never met leave no row", () => {
		assert.strictEqual(matchupsOf(new Map(), [team(0), team(1)]).length, 0);
	});
});
