import { GAMES_PER_BLOCK, TEAMS_PER_GAME } from "../constants.ts";
import { range } from "../../../src/common/utils.ts";
import type {
	FourthDown,
	GameResult,
	LogSnap,
	Play,
	TwoPointTry,
} from "../types.ts";
import {
	drawMatchup,
	developTeam,
	genLeague,
	initGameSim,
	leagueSize,
	type Matchup,
} from "../../../src/test/engine/calibrationLeague.ts";
import type { GameSim } from "@fne/football/sim";
import { extractLog } from "./calibrationLog.ts";
import { extractSnaps, type TeamSlot } from "./calibrationPlays.ts";
import { readTha, recordRatings } from "./calibrationRatings.ts";
import {
	toRosterGame,
	type PlayerRatings,
	type RosterGame,
} from "../ratingLinks.ts";

const BLOCKS_PER_SET = 3;
export const gamesPerSet = () =>
	(GAMES_PER_BLOCK * BLOCKS_PER_SET * leagueSize()) / TEAMS_PER_GAME;

export type GameRunResult = ReturnType<GameSim["run"]>;

export type SimHooks = {
	onSim?: (sim: GameSim) => void;
	onResult?: (result: GameRunResult) => void;
};

export type SimData = {
	plays: Play[];
	fourthDowns: FourthDown[];
	games: GameResult[];
	rosterGames: RosterGame[];
	ratings: Map<string, PlayerRatings>;
	nullifiedSnaps: number;
	twoPoints: TwoPointTry[];
	snapLog: LogSnap[];
	gameIds: string[];
};

const countGames = (schedule: readonly Matchup[], numTeams: number) => {
	const counts = range(numTeams).map(() => 0);
	for (const matchup of schedule) {
		for (const tid of matchup) {
			counts[tid]! += 1;
		}
	}
	return counts;
};

const blockOf = (gamesPlayed: number) =>
	Math.floor(gamesPlayed / GAMES_PER_BLOCK);

const endsTrackedBlock = (played: number, total: number) =>
	played % GAMES_PER_BLOCK === 0 && played < total;

const makeSlotter =
	(setIndex: number, totals: readonly number[], played: readonly number[]) =>
	(tid: number, gameIndex: number, side: number): TeamSlot => ({
		block: blockOf(played[tid]!),
		tracked: blockOf(played[tid]!) < blockOf(totals[tid]!),
		teamGame: `${setIndex}:${gameIndex}:${side}`,
		team: `${setIndex}:${tid}`,
	});

const simulateGame = async (
	data: SimData,
	hooks: SimHooks,
	setIndex: number,
	gameIndex: number,
	matchup: Matchup,
	slot: ReturnType<typeof makeSlotter>,
	tha: ReadonlyMap<number, number>,
) => {
	const clockStops: boolean[] = [];
	const { sim, ovrs } = await initGameSim(matchup, true, ({ clockStopped }) => {
		clockStops.push(clockStopped);
	});
	hooks.onSim?.(sim);
	const slots = [
		slot(matchup[0], gameIndex, 0),
		slot(matchup[1], gameIndex, 1),
	] as const;
	recordRatings(
		data.ratings,
		sim,
		setIndex,
		[slots[0].block, slots[1].block],
		tha,
	);
	const result = sim.run();
	hooks.onResult?.(result);
	const snaps = extractSnaps(result.playByPlay ?? [], { setIndex, slots });
	data.plays.push(...snaps.plays);
	data.fourthDowns.push(...snaps.fourthDowns);
	data.nullifiedSnaps += snaps.nullifiedSnaps;
	data.twoPoints.push(...snaps.twoPoints);
	const gameId = `${setIndex}:${gameIndex}`;
	data.snapLog.push(...extractLog(result.playByPlay ?? [], gameId, clockStops));
	data.gameIds.push(gameId);
	const scores = [result.team[0].stat.pts, result.team[1].stat.pts] as const;
	data.games.push({
		scores,
		teams: [`${setIndex}:${matchup[0]}`, `${setIndex}:${matchup[1]}`],
	});
	data.rosterGames.push(toRosterGame(scores, ovrs));
};

export const playSchedule = async (
	data: SimData,
	hooks: SimHooks,
	setIndex: number,
	numTeams: number,
	schedule: readonly Matchup[],
) => {
	let tha = await readTha();
	const totals = countGames(schedule, numTeams);
	const played = range(numTeams).map(() => 0);
	const slot = makeSlotter(setIndex, totals, played);
	for (const [gameIndex, matchup] of schedule.entries()) {
		await simulateGame(data, hooks, setIndex, gameIndex, matchup, slot, tha);
		for (const tid of matchup) {
			played[tid]! += 1;
			if (endsTrackedBlock(played[tid]!, totals[tid]!)) {
				await developTeam(tid);
				tha = await readTha();
			}
		}
	}
};

const simulateSet = async (
	data: SimData,
	hooks: SimHooks,
	setIndex: number,
	gamesInSet: number,
) => {
	const numTeams = await genLeague();
	const schedule = range(gamesInSet).map(() => drawMatchup(numTeams));
	await playSchedule(data, hooks, setIndex, numTeams, schedule);
};

export const emptyData = (): SimData => ({
	plays: [],
	fourthDowns: [],
	games: [],
	rosterGames: [],
	ratings: new Map(),
	nullifiedSnaps: 0,
	twoPoints: [],
	snapLog: [],
	gameIds: [],
});

export const simulate = async (
	games: number,
	hooks: SimHooks = {},
): Promise<SimData> => {
	const data = emptyData();
	const perSet = gamesPerSet();
	for (let setIndex = 0; setIndex * perSet < games; setIndex += 1) {
		const done = setIndex * perSet;
		await simulateSet(data, hooks, setIndex, Math.min(perSet, games - done));
		console.log(`Simulated ${Math.min(done + perSet, games)}/${games} games`);
	}
	return data;
};
