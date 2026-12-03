import { meanOr, medianOr, populationVariance } from "@fne/kernel";
import type { RowReader } from "../calibration-football/rowReader.ts";

export const STYLE_COLUMNS = [
	"game_id",
	"pos_team",
	"def_pos_team",
	"offense_conference",
	"pass",
	"rush",
	"pos_team_score",
	"def_pos_team_score",
	"home_team_division",
	"away_team_division",
] as const;
type StyleColumn = (typeof STYLE_COLUMNS)[number];

type StylePlay = {
	gameId: string;
	offense: string;
	defense: string;
	conference: string;
	isPass: boolean;
	isRush: boolean;
	offenseScore: number;
	defenseScore: number;
	bothTopTier: boolean;
};

export type StyleTargets = {
	teams: number;
	games: number;
	passShare: {
		mean: number;
		sd: number;
		logOddsSd: number;
		min: number;
		max: number;
	};
	conferenceVarianceShare: number;
	chanceVarianceShare: number;
	playsPerTeamGame: number;
	pointsPerTeamGame: number;
	pointsPerPlay: number;
	margin: { mean: number; median: number; share21Plus: number };
	teamScoringSd: number;
};

const TOP_TIER_DIVISION = "fbs";
const MIN_GAMES = 8;
const TEAMS_PER_GAME = 2;
const BLOWOUT_MARGIN = 21;

export const toStylePlay = (row: RowReader<StyleColumn>): StylePlay => ({
	gameId: row.text("game_id"),
	offense: row.text("pos_team"),
	defense: row.text("def_pos_team"),
	conference: row.text("offense_conference"),
	isPass: row.flag("pass"),
	isRush: row.flag("rush"),
	offenseScore: row.number("pos_team_score") ?? 0,
	defenseScore: row.number("def_pos_team_score") ?? 0,
	bothTopTier:
		row.text("home_team_division") === TOP_TIER_DIVISION &&
		row.text("away_team_division") === TOP_TIER_DIVISION,
});

type TeamGame = { points: number; plays: number };
type TeamTotals = { passes: number; rushes: number; conference: string };

const varianceOrNaN = (values: readonly number[]) =>
	populationVariance(values) ?? Number.NaN;

const logOdds = (share: number) => Math.log(share / (1 - share));

const betweenGroupShare = (groups: readonly (readonly number[])[]) => {
	const all = groups.flat();
	const center = meanOr(all, Number.NaN);
	const between =
		groups.reduce(
			(total, g) => total + g.length * (meanOr(g, Number.NaN) - center) ** 2,
			0,
		) / all.length;
	return between / varianceOrNaN(all);
};

const groupBy = <T>(items: readonly T[], key: (item: T) => string) => {
	const groups = new Map<string, T[]>();
	for (const item of items) {
		groups.set(key(item), [...(groups.get(key(item)) ?? []), item]);
	}
	return [...groups.values()];
};

type State = {
	games: Map<string, Map<string, TeamGame>>;
	teams: Map<string, TeamTotals>;
};

const teamGame = (state: State, gameId: string, team: string) => {
	const game = state.games.get(gameId) ?? new Map<string, TeamGame>();
	state.games.set(gameId, game);
	const entry = game.get(team) ?? { points: 0, plays: 0 };
	game.set(team, entry);
	return entry;
};

const addPlay = (state: State, play: StylePlay) => {
	const offense = teamGame(state, play.gameId, play.offense);
	const defense = teamGame(state, play.gameId, play.defense);
	offense.points = Math.max(offense.points, play.offenseScore);
	defense.points = Math.max(defense.points, play.defenseScore);
	if (!play.isPass && !play.isRush) {
		return;
	}
	offense.plays += 1;
	const totals = state.teams.get(play.offense) ?? {
		passes: 0,
		rushes: 0,
		conference: play.conference,
	};
	totals.passes += play.isPass ? 1 : 0;
	totals.rushes += play.isRush ? 1 : 0;
	state.teams.set(play.offense, totals);
};

const completeGames = (state: State) =>
	[...state.games.values()].filter((game) => game.size === TEAMS_PER_GAME);

const qualifiedTeams = (state: State) => {
	const gamesPlayed = new Map<string, number>();
	for (const game of completeGames(state)) {
		for (const team of game.keys()) {
			gamesPlayed.set(team, (gamesPlayed.get(team) ?? 0) + 1);
		}
	}
	return [...state.teams.keys()].filter(
		(team) => (gamesPlayed.get(team) ?? 0) >= MIN_GAMES,
	);
};

const passShareOf = (totals: TeamTotals) =>
	totals.passes / (totals.passes + totals.rushes);

const styleSpread = (state: State, teams: readonly string[]) => {
	const rows = teams.map((team) => {
		const totals = state.teams.get(team)!;
		return { share: passShareOf(totals), conference: totals.conference };
	});
	const shares = rows.map((r) => r.share);
	const byConference = groupBy(rows, (r) => r.conference);
	return {
		passShare: {
			mean: meanOr(shares, Number.NaN),
			sd: Math.sqrt(varianceOrNaN(shares)),
			logOddsSd: Math.sqrt(varianceOrNaN(shares.map(logOdds))),
			min: Math.min(...shares),
			max: Math.max(...shares),
		},
		conferenceVarianceShare: betweenGroupShare(
			byConference.map((group) => group.map((r) => logOdds(r.share))),
		),
		chanceVarianceShare: (byConference.length - 1) / (teams.length - 1),
	};
};

const scoring = (state: State, teams: readonly string[]) => {
	const games = completeGames(state);
	const teamGames = games.flatMap((game) => [...game.values()]);
	const margins = games.map((game) => {
		const [a, b] = [...game.values()];
		return Math.abs(a!.points - b!.points);
	});
	const pointsPerTeamGame = meanOr(
		teamGames.map((g) => g.points),
		Number.NaN,
	);
	const playsPerTeamGame = meanOr(
		teamGames.map((g) => g.plays),
		Number.NaN,
	);
	const teamAverages = teams.map((team) =>
		meanOr(
			games.flatMap((game) => (game.has(team) ? [game.get(team)!.points] : [])),
			Number.NaN,
		),
	);
	return {
		games: games.length,
		playsPerTeamGame,
		pointsPerTeamGame,
		pointsPerPlay: pointsPerTeamGame / playsPerTeamGame,
		margin: {
			mean: meanOr(margins, Number.NaN),
			median: medianOr(margins, Number.NaN),
			share21Plus:
				margins.filter((m) => m >= BLOWOUT_MARGIN).length / margins.length,
		},
		teamScoringSd: Math.sqrt(varianceOrNaN(teamAverages)),
	};
};

const EMPTY: StyleTargets = {
	teams: 0,
	games: 0,
	passShare: { mean: 0, sd: 0, logOddsSd: 0, min: 0, max: 0 },
	conferenceVarianceShare: 0,
	chanceVarianceShare: 0,
	playsPerTeamGame: 0,
	pointsPerTeamGame: 0,
	pointsPerPlay: 0,
	margin: { mean: 0, median: 0, share21Plus: 0 },
	teamScoringSd: 0,
};

export const styleCollector = () => {
	const state: State = { games: new Map(), teams: new Map() };
	return {
		add: (play: StylePlay) => {
			if (play.bothTopTier) {
				addPlay(state, play);
			}
		},
		result: (): StyleTargets => {
			const teams = qualifiedTeams(state);
			return teams.length < TEAMS_PER_GAME
				? EMPTY
				: {
						teams: teams.length,
						...styleSpread(state, teams),
						...scoring(state, teams),
					};
		},
	};
};
