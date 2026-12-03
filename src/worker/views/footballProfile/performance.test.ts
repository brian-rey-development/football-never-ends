import {
	buildSeasonPool,
	type PoolEntry,
	type ProfileGames,
	toAxis,
	getPositionConfig,
} from "@fne/football";
import { assert, test } from "vitest";
import { shapePerformance } from "./performance.ts";
const QB = getPositionConfig("QB")!;
const KICKER = getPositionConfig("K")!;
const SEASON = 2031;

const quarterback = (pid: number, pss: number, yds: number): PoolEntry => {
	const totals = {
		gp: 10,
		gs: 10,
		advGp: 10,
		pss,
		pssYds: yds,
		pssCmp: pss / 2,
	};
	return {
		pid,
		name: `QB ${pid}`,
		mine: false,
		totals,
		context: { team: { pss }, league: {} },
		volume: QB.volume(totals),
		salary: undefined,
	};
};

const poolOf = () =>
	buildSeasonPool(
		[
			quarterback(2, 300, 2400),
			quarterback(3, 280, 2800),
			quarterback(4, 10, 50),
		],
		quarterback(1, 290, 2600),
		QB.minVolumeShare,
	);

const input = {
	season: SEASON,
	team: "TST",
	games: undefined,
	market: undefined,
};

test("a player in the pool gets his season, his rank among the pool and a lead", () => {
	const shaped = shapePerformance(QB, "QB", poolOf(), input);
	assert.strictEqual(shaped.season, SEASON);
	assert.strictEqual(shaped.team, "TST");
	assert.strictEqual(shaped.gp, 10);
	assert.isTrue(shaped.qualified);
	assert.strictEqual(shaped.poolSize, 3);
	assert.strictEqual(shaped.seasonLine[0]!.label, "Games");
	assert.isDefined(shaped.lead);
	const yardsPg = shaped.groups
		.flatMap((group) => group.metrics)
		.find((metric) => metric.key === "passYdsPg")!;
	assert.strictEqual(yardsPg.value, 260);
	assert.strictEqual(yardsPg.percentile, 50);
});

test("a player below the cut has values but no percentile", () => {
	const pool = buildSeasonPool(
		[quarterback(2, 300, 2400)],
		quarterback(1, 20, 90),
		QB.minVolumeShare,
	);
	const shaped = shapePerformance(QB, "QB", pool, input);
	assert.isFalse(shaped.qualified);
	const metrics = shaped.groups.flatMap((group) => group.metrics);
	assert.isTrue(metrics.every((metric) => metric.percentile === undefined));
});

test("games and market are handed through as given, and only a kicker has kicks", () => {
	const games: ProfileGames = {
		metric: toAxis(QB.game),
		reference: 1,
		columns: [],
		rows: [],
	};
	const shaped = shapePerformance(QB, "QB", poolOf(), { ...input, games });
	assert.strictEqual(shaped.games, games);
	assert.isUndefined(shaped.kicks);
	const kicker = shapePerformance(KICKER, "K", poolOf(), input);
	assert.lengthOf(kicker.kicks!, 4);
});
