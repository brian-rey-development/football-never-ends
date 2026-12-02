import { buildSeasonPool, type PoolEntry } from "./pool.ts";
import { assert, test } from "vitest";
const SHARE = 0.3;

const entry = (pid: number, pss: number, team = {}): PoolEntry => ({
	pid,
	name: `QB ${pid}`,
	mine: false,
	totals: { pss, pssCmp: pss / 2 },
	context: { team, league: {} },
	volume: pss,
	salary: undefined,
});

test("only players with a share of the busiest player's volume are in the pool", () => {
	const subject = entry(1, 100);
	const pool = buildSeasonPool(
		[entry(2, 400), entry(3, 119), entry(4, 120), entry(5, 0)],
		subject,
		SHARE,
	);
	assert.deepStrictEqual(
		pool.qualified.map((e) => e.pid),
		[2, 4],
	);
	assert.strictEqual(pool.subject.pid, 1);
});

test("the league is the sum of everyone at the position, subject included, and every entry sees it", () => {
	const subject = entry(1, 100);
	const pool = buildSeasonPool([entry(2, 400)], subject, SHARE);
	assert.strictEqual(pool.league.pss, 500);
	assert.strictEqual(pool.league.pssCmp, 250);
	assert.strictEqual(pool.subject.context.league.pss, 500);
	assert.isTrue(pool.qualified.every((e) => e.context.league.pss === 500));
});

test("the subject keeps his own team context", () => {
	const pool = buildSeasonPool(
		[entry(2, 400)],
		entry(1, 350, { tgt: 12 }),
		SHARE,
	);
	assert.strictEqual(pool.subject.context.team.tgt, 12);
	assert.isTrue(pool.qualified.some((e) => e.pid === 1));
});
