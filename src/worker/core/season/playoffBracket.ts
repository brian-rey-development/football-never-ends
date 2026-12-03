import type {
	ByConf,
	PlayInTournament,
	PlayoffSeries,
	PlayoffSeriesTeam,
} from "../../../common/types/playoffs.ts";
import { helpers } from "../../../common/helpers.ts";
import { chunk } from "../../../common/utils.ts";

// Rules for how teams move through the playoff bracket. These are shared by the real playoffs and by anything that simulates them, so they don't need any game state beyond what is passed in.

// Play 2 home (true) then 2 away (false) and repeat, but ensure that the better team always gets the last game.
export const betterSeedHome = (
	numGamesPlayoffSeries: number,
	gameNum: number,
) => {
	// For series lengths like 3, 7, 11, 15, etc., special case last 3 games to ensure the home team always gets the last game
	const needsSpecialEnding = (numGamesPlayoffSeries + 1) % 4 === 0;

	if (needsSpecialEnding) {
		// Special case for last 3 games
		if (gameNum >= numGamesPlayoffSeries - 3) {
			return (
				gameNum === numGamesPlayoffSeries - 3 ||
				gameNum === numGamesPlayoffSeries - 1
			);
		}
	}

	const num = Math.floor(gameNum / 2);
	return num % 2 === 0;
};

type PlayInGame = PlayInTournament[number];

// Only for a play-in game that has been played, since each is a single game
export const getPlayInWinnerLoser = ({ home, away }: PlayInGame) => {
	return home.won > 0
		? { winner: home, loser: away }
		: { winner: away, loser: home };
};

// The last game of a play-in tournament, once its first 2 games are done: the loser of the game between the top 2 teams hosts the winner of the game between the bottom 2 teams
export const getPlayInFinalGame = (playIn: PlayInTournament): PlayInGame => {
	const resetTeam = (t: PlayoffSeriesTeam) => ({
		...helpers.deepCopy(t),
		pts: undefined,
		won: 0,
	});

	return {
		home: resetTeam(getPlayInWinnerLoser(playIn[0]).loser),
		away: resetTeam(getPlayInWinnerLoser(playIn[1]).winner),
	};
};

// The winner of the game between the top 2 teams takes the first round spot held by playIn[0].home, and the winner of the last game takes the one held by playIn[0].away. The game between the bottom 2 teams does not send anyone to the playoffs.
export const getPlayInTargetTid = (
	playIn: PlayInTournament,
	gameIndex: number,
) => {
	if (gameIndex === 0) {
		return playIn[0].home.tid;
	}
	if (gameIndex === 2) {
		return playIn[0].away.tid;
	}
};

// Mutates firstRound to put the winner of a play-in game in the spot it was playing for
export const placePlayInWinner = (
	firstRound: PlayoffSeries["series"][number],
	targetTid: number,
	winner: PlayoffSeriesTeam,
) => {
	for (const matchup of firstRound) {
		for (const type of ["home", "away"] as const) {
			const matchupTeam = matchup[type];
			if (matchupTeam?.pendingPlayIn && matchupTeam.tid === targetTid) {
				matchup[type] = {
					...winner,
					seed: matchupTeam.seed,
					won: 0,
					pts: undefined,
					pendingPlayIn: undefined,
				};
			}
		}
	}
};

type OrderAcrossConfs<T> = (teams: T[]) => T[] | Promise<T[]>;

type ReseedInputs<T> = {
	orderAcrossConfs: OrderAcrossConfs<T>;
	playoffsByConf: ByConf;
	acrossConfs: boolean;
	teamsWon: T[];
};

// Each 2 teams are a matchup (best team, worst team, 2nd best team, 2nd worst team, etc). The parity of how many teams are already placed carries over between groups.
const pairBestWithWorst = <T>(ordered: T[], numPlaced: number) => {
	const paired: T[] = [];
	while (ordered.length > 0) {
		const takeBest = (numPlaced + paired.length) % 2 === 0;
		paired.push(takeBest ? ordered.shift()! : ordered.pop()!);
	}
	return paired;
};

// This matters for more than just home/away if you have 4 conferences, because then the actual matchups in the semifinals depend on it
const orderGroup = async <T extends PlayoffSeriesTeam>(
	group: T[],
	{ acrossConfs, orderAcrossConfs }: ReseedInputs<T>,
) =>
	acrossConfs
		? [...(await orderAcrossConfs(group))]
		: group.toSorted((a, b) => a.seed - b.seed);

// Within the conference rounds, only reseed within each conference
const reseedTeams = async <T extends PlayoffSeriesTeam>(
	inputs: ReseedInputs<T>,
) => {
	const { playoffsByConf, acrossConfs, teamsWon } = inputs;
	const groups =
		playoffsByConf !== false && !acrossConfs
			? chunk(teamsWon, Math.ceil(teamsWon.length / playoffsByConf))
			: [teamsWon];

	const teams: T[] = [];
	for (const group of groups) {
		const ordered = await orderGroup(group, inputs);
		teams.push(...pairBestWithWorst(ordered, teams.length));
	}
	return teams;
};

type NextRoundInputs<T> = {
	orderAcrossConfs: OrderAcrossConfs<T>;
	playoffsByConf: ByConf;
	reseed: boolean;
	teamsWon: T[];
};

type Matchup<T> = { home: T; away: T };

// Seed ties should be impossible within a conference. Across conferences, ordering is needed even after reseeding, because reseeding may be disabled.
const makeMatchup = async <T extends PlayoffSeriesTeam>(
	[team1, team2]: T[],
	{ acrossConfs, orderAcrossConfs }: ReseedInputs<T>,
): Promise<Matchup<T>> => {
	if (!team1 || !team2) {
		throw new Error("Playoff matchup needs 2 teams");
	}
	const firstHome = acrossConfs
		? (await orderAcrossConfs([team1, team2]))[0]?.tid === team1.tid
		: team1.seed < team2.seed;
	return firstHome
		? { home: team1, away: team2 }
		: { home: team2, away: team1 };
};

/**
 * Matchups for the next round of the playoffs, from the winners of the current round in bracket order.
 *
 * orderAcrossConfs sorts teams best first. It's for when the remaining teams come from different conferences, because then their seeds are not comparable.
 */
export const getNextRoundMatchups = async <T extends PlayoffSeriesTeam>(
	inputs: NextRoundInputs<T>,
) => {
	const { playoffsByConf, teamsWon } = inputs;

	// Once all the intraconference rounds are done, the remaining teams are from different conferences
	const acrossConfs =
		playoffsByConf !== false && teamsWon.length <= playoffsByConf;
	const reseedInputs = { ...inputs, acrossConfs };
	const teams = inputs.reseed ? await reseedTeams(reseedInputs) : teamsWon;

	const matchups: Matchup<T>[] = [];
	for (const pair of chunk(teams, 2)) {
		matchups.push(await makeMatchup(pair, reseedInputs));
	}

	return matchups;
};
