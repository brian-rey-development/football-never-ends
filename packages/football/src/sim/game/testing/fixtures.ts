import { keys } from "@fne/kernel";
import { POSITION_COUNTS, POSITIONS } from "../../../constants.ts";
import { playerStats } from "../../../stats/playerStats.ts";
import { teamStats } from "../../../stats/teamStats.ts";
import type { Position, PrimaryPosition } from "../../../types.ts";
import { emptyTeamComposites, playerComposites } from "../../composites.ts";
import { SEASON_STAT_KEYS, zeroStats } from "../../statLines.ts";
import type { PlayerGameSim, TeamGameSim, TeamStatLine } from "../../types.ts";
import type { GameSimSettings } from "../settings.ts";

export const TEST_SETTINGS: GameSimSettings = {
	numPeriods: 4,
	quarterLength: 15,
	overtimeLength: 10,
	overtimeType: "bothPossess",
	maxOvertimes: Infinity,
	shootoutRounds: 0,
	twoPointConversions: true,
	scrimmageTouchbackKickoff: 35,
	homeCourtAdvantage: 1,
	pace: 1,
	passFactor: 1,
	passYdsFactor: 1,
	rushYdsFactor: 1,
	completionFactor: 1,
	scrambleFactor: 1,
	sackFactor: 1,
	intFactor: 1,
	fumbleFactor: 1,
	foulRateFactor: 1,
	fgAccuracyFactor: 1,
	fourthDownFactor: 1,
	onsideFactor: 1,
	onsideRecoveryFactor: 1,
	lid: 0,
	season: 2025,
};

const AVERAGE_COMPOSITE = 0.6;
const AVERAGE_OVR = 50;
const PLAYER_AGE = 26;
const RETURNERS: Partial<Record<Position, PrimaryPosition>> = {
	KR: "WR",
	PR: "WR",
};

const playerStat = () => zeroStats(playerStats.raw);

const teamStat = (): TeamStatLine =>
	Object.assign(
		zeroStats(teamStats.raw.filter((key) => !key.startsWith("opp"))),
		{ ptsQtrs: [0] },
	);

// A player rated the same in every composite, so outcomes come from the draws and not from who is on the field
export const makePlayer = (
	id: number,
	pos: PrimaryPosition,
): PlayerGameSim => ({
	id,
	name: `${pos} ${id}`,
	age: PLAYER_AGE,
	pos,
	valueNoPot: AVERAGE_OVR,
	stat: playerStat(),
	compositeRating: playerComposites(() => 0),
	skills: [],
	injured: false,
	newInjury: false,
	injury: { type: "Healthy", gamesRemaining: 0, playingThrough: false },
	ptModifier: 1,
	ovrs: Object.fromEntries(POSITIONS.map((p) => [p, AVERAGE_OVR])) as Record<
		Position,
		number
	>,
	seasonStats: zeroStats(SEASON_STAT_KEYS),
	energy: 1,
	injuryRate: 0,
});

const withAverageComposites = (p: PlayerGameSim) => {
	for (const key of keys(p.compositeRating)) {
		p.compositeRating[key] = AVERAGE_COMPOSITE;
	}
	return p;
};

const roster = (tid: number) =>
	Object.entries(POSITION_COUNTS).flatMap(([pos, count], posIndex) =>
		Array.from({ length: count }, (_, i) =>
			withAverageComposites(
				makePlayer(tid * 1000 + posIndex * 100 + i, pos as PrimaryPosition),
			),
		),
	);

const depthChart = (players: PlayerGameSim[]) =>
	Object.fromEntries(
		POSITIONS.map((pos) => {
			const source = RETURNERS[pos] ?? pos;
			return [pos, players.filter((p) => p.pos === source)];
		}),
	) as Record<Position, PlayerGameSim[]>;

// A full roster with a depth chart, built from plain objects so a game can run without a league
const makeTeam = (tid: number): TeamGameSim => {
	const player = roster(tid);
	return {
		id: tid,
		pace: 0,
		stat: teamStat(),
		player,
		compositeRating: emptyTeamComposites(),
		depth: depthChart(player),
	};
};

export const makeTeams = (): [TeamGameSim, TeamGameSim] => [
	makeTeam(0),
	makeTeam(1),
];
