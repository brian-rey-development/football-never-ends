import { beforeAll, expect, test } from "vitest";
import {
	genTwoTeams,
	initGameSim,
} from "../../../test/engine/gameSimTestUtils.ts";
import { ADVANCED_RAW_STATS } from "@fne/football";
import { gameSimToBoxScore } from "./writeGameStats.ts";
import { runGameSim } from "./getGameResult.ts";

beforeAll(async () => {
	await genTwoTeams();
});

test("the box score keeps the match summary", async () => {
	const result = runGameSim(await initGameSim());
	const { gameStats: boxScore } = await gameSimToBoxScore(result, 0);
	expect(boxScore.matchSummary).toEqual(result.matchSummary);
	expect(boxScore.matchSummary?.v).toBe(1);
});

test("the box score leaves out advanced stats that are zero", async () => {
	const result = runGameSim(await initGameSim());
	const { gameStats } = await gameSimToBoxScore(result, 0);
	const keys = new Set<string>(ADVANCED_RAW_STATS);
	const rows = [
		...gameStats.teams,
		...gameStats.teams.flatMap((t) => t.players as Record<string, unknown>[]),
	] as Record<string, unknown>[];
	const zeros = rows.flatMap((row) =>
		Object.entries(row).filter(([k, v]) => keys.has(k) && v === 0),
	);
	expect(zeros).toEqual([]);
	expect(rows.some((row) => typeof row.drbEpa === "number")).toBe(true);
});
