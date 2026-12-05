import { makeSeededRandom } from "@fne/kernel";
import { shuffle } from "../../../src/common/random.ts";
import { range } from "../../../src/common/utils.ts";
import type { PlayerWithoutKey } from "../../../src/common/types/player.ts";
import {
	genRosterPlayers,
	loadRosters,
	type Matchup,
} from "../../../src/test/engine/calibrationLeague.ts";
import { resetG } from "../../../src/test/helpers.ts";
import type { SliceResult, SliceTask } from "../bench/protocol.ts";
import { LEAGUE_TEAMS } from "../bench/slicePlan.ts";
import { emptyData, playSchedule } from "./calibrationSim.ts";

export const generateRosters = async (seed: number): Promise<string> => {
	Math.random = makeSeededRandom(seed);
	return JSON.stringify(await genRosterPlayers());
};

const drawPodMatchup = (podTids: readonly number[]): Matchup => {
	const tids = [...podTids];
	shuffle(tids);
	return [tids[0]!, tids[1]!];
};

// Every slice starts from the cached rosters and its own random stream, and rebuilds the league state in full, so what an earlier slice of the same worker left behind cannot reach it
export const playSlice = async (
	task: SliceTask,
	rosters: string,
): Promise<SliceResult> => {
	resetG();
	const players: PlayerWithoutKey[] = JSON.parse(rosters);
	const numTeams = await loadRosters(players);
	if (numTeams !== LEAGUE_TEAMS) {
		throw new Error(
			`The league has ${numTeams} teams, the plan expects ${LEAGUE_TEAMS}`,
		);
	}
	Math.random = makeSeededRandom(task.seed);
	const schedule = range(task.games).map(() => drawPodMatchup(task.podTids));
	const data = emptyData();
	await playSchedule(data, {}, task.index, numTeams, schedule);
	return data;
};
