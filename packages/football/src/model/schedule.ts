import { mean, sum } from "@fne/kernel";
import { getGamePrediction, getWinProbability } from "./gamePrediction.ts";
import { isAllStarGame, isTradeDeadline } from "./specialGames.ts";

export type Outcome = "W" | "L" | "T";

type RecordCounts = { won: number; lost: number; tied: number };

type TeamSide = {
	tid: number;
	ovr?: number;
	won?: number;
	lost?: number;
	tied?: number;
	otl?: number;
	pts?: number;
	sPts?: number;
	playoffs?: unknown;
};

export type CompletedInput = {
	gid: number;
	season: number;
	playoffs?: boolean;
	neutralSite?: boolean;
	teams: readonly [TeamSide, TeamSide];
};

export type UpcomingInput = {
	gid: number;
	finals?: boolean;
	teams: readonly [TeamSide, TeamSide];
};

export type PredictionSettings = {
	homeCourtAdvantage: number;
	neutralSite: "never" | "finals" | "playoffs";
	numPeriods: number;
	quarterLength: number;
	inPlayoffs: boolean;
};

export type ScheduleGame = {
	kind: "game";
	gid: number;
	season: number;
	week: number | undefined;
	playoffs: boolean;
	home: boolean;
	oppTid: number;
	oppRecord: RecordCounts | undefined;
	winProb: number | undefined;
	// Betting line for this team, negative when favored
	line: number | undefined;
	result: { outcome: Outcome; pts: number; oppPts: number } | undefined;
};

export type ScheduleEvent = {
	kind: "tradeDeadline" | "allStar";
	gid: number;
	season: number;
	completed: boolean;
};

export type ScheduleRow = ScheduleGame | ScheduleEvent;

export type ScheduleSummary = {
	rows: ScheduleRow[];
	record: RecordCounts;
	pointsFor: number;
	pointsAgainst: number;
	lastFive: Outcome[];
	streak: { outcome: Outcome; length: number } | undefined;
	remaining: { total: number; home: number; away: number };
	expectedWins: number | undefined;
	oneScore: RecordCounts;
	averageMargin: number | undefined;
	currentWeek: number | undefined;
	totalWeeks: number;
};

// Eight points is the most a single touchdown with a two-point conversion can make up
export const ONE_SCORE_MARGIN = 8;
const LAST_N = 5;

const sideOf = (teams: readonly [TeamSide, TeamSide], tid: number) =>
	teams[0].tid === tid ? 0 : 1;

const recordOf = (t: TeamSide): RecordCounts | undefined =>
	t.won === undefined || t.lost === undefined
		? undefined
		: { won: t.won, lost: t.lost, tied: t.tied ?? 0 };

const outcomeOf = (pts: number, oppPts: number): Outcome =>
	pts > oppPts ? "W" : pts < oppPts ? "L" : "T";

const isEvent = (teams: readonly [TeamSide, TeamSide]) =>
	isAllStarGame(teams[0].tid, teams[1].tid) ||
	isTradeDeadline(teams[0].tid, teams[1].tid);

const eventOf = (
	game: { gid: number; season: number; teams: readonly [TeamSide, TeamSide] },
	completed: boolean,
): ScheduleEvent => ({
	kind: isTradeDeadline(game.teams[0].tid, game.teams[1].tid)
		? "tradeDeadline"
		: "allStar",
	gid: game.gid,
	season: game.season,
	completed,
});

const predictHomeGame = (
	[home, away]: readonly [TeamSide, TeamSide],
	neutral: boolean,
	settings: PredictionSettings,
) => {
	if (home.ovr === undefined || away.ovr === undefined) {
		return undefined;
	}
	return getGamePrediction({
		homeCourtAdvantage: settings.homeCourtAdvantage,
		neutral,
		numPeriods: settings.numPeriods,
		ovrs: [home.ovr, away.ovr],
		quarterLength: settings.quarterLength,
	});
};

// Probability and spread for the team on the given side, from the pregame ratings
const predictionFor = (
	teams: readonly [TeamSide, TeamSide],
	side: 0 | 1,
	neutral: boolean,
	settings: PredictionSettings,
) => {
	const prediction = predictHomeGame(teams, neutral, settings);
	if (!prediction) {
		return { winProb: undefined, line: undefined };
	}
	const homeProb = getWinProbability(prediction);
	return side === 0
		? { winProb: homeProb, line: -prediction.spread }
		: { winProb: 1 - homeProb, line: prediction.spread };
};

const upcomingNeutral = (game: UpcomingInput, settings: PredictionSettings) =>
	(settings.neutralSite === "finals" && !!game.finals) ||
	(settings.neutralSite === "playoffs" && settings.inPlayoffs);

const resultOf = (self: TeamSide, opp: TeamSide) => {
	const pts = self.pts ?? 0;
	const oppPts = opp.pts ?? 0;
	return {
		outcome: outcomeOf(pts + (self.sPts ?? 0), oppPts + (opp.sPts ?? 0)),
		pts,
		oppPts,
	};
};

const gameRowBase = (
	gid: number,
	season: number,
	side: 0 | 1,
	opp: TeamSide,
) => ({
	kind: "game" as const,
	gid,
	season,
	week: undefined,
	home: side === 0,
	oppTid: opp.tid,
	oppRecord: recordOf(opp),
});

const completedRow = (
	game: CompletedInput,
	tid: number,
	settings: PredictionSettings,
): ScheduleGame => {
	const side = sideOf(game.teams, tid);
	const self = game.teams[side];
	const opp = game.teams[1 - side]!;
	return {
		...gameRowBase(game.gid, game.season, side, opp),
		playoffs: !!game.playoffs,
		...predictionFor(game.teams, side, !!game.neutralSite, settings),
		result: resultOf(self, opp),
	};
};

export const upcomingRow = (
	game: UpcomingInput,
	season: number,
	tid: number,
	settings: PredictionSettings,
): ScheduleGame => {
	const side = sideOf(game.teams, tid);
	const opp = game.teams[1 - side]!;
	const neutral = upcomingNeutral(game, settings);
	return {
		...gameRowBase(game.gid, season, side, opp),
		playoffs: !!game.teams[0].playoffs,
		...predictionFor(game.teams, side, neutral, settings),
		result: undefined,
	};
};

// Regular season games are numbered in order, so a week is the team's nth game
const numberWeeks = (rows: ScheduleRow[]): ScheduleRow[] => {
	let week = 0;
	return rows.map((row) => {
		if (row.kind !== "game" || row.playoffs) {
			return row;
		}
		week += 1;
		return { ...row, week };
	});
};

const buildRows = (
	tid: number,
	season: number,
	completed: readonly CompletedInput[],
	upcoming: readonly UpcomingInput[],
	settings: PredictionSettings,
) => {
	const past = completed
		.toReversed()
		.map((game) =>
			isEvent(game.teams)
				? eventOf(game, true)
				: completedRow(game, tid, settings),
		);
	const next = upcoming.map((game) =>
		isEvent(game.teams)
			? eventOf({ ...game, season }, false)
			: upcomingRow(game, season, tid, settings),
	);
	return numberWeeks([...past, ...next]);
};

export const isGame = (row: ScheduleRow): row is ScheduleGame =>
	row.kind === "game";

type RecentResult = -1 | 0 | 1 | "OTL";

export type TeamForm = {
	ptsPerGame: number | undefined;
	oppPtsPerGame: number | undefined;
	lastFive: Outcome[];
};

const outcomeOfRecent = (result: RecentResult): Outcome =>
	result === 1 ? "W" : result === -1 ? "T" : "L";

// A team season keeps its recent results newest first, and a form line reads oldest to newest
export const teamFormOf = (team: {
	gp: number;
	pts: number;
	oppPts: number;
	lastTen: readonly RecentResult[];
}): TeamForm => ({
	ptsPerGame: team.gp > 0 ? team.pts / team.gp : undefined,
	oppPtsPerGame: team.gp > 0 ? team.oppPts / team.gp : undefined,
	lastFive: team.lastTen.slice(0, LAST_N).map(outcomeOfRecent).toReversed(),
});

const countOutcomes = (outcomes: readonly Outcome[]): RecordCounts => ({
	won: outcomes.filter((o) => o === "W").length,
	lost: outcomes.filter((o) => o === "L").length,
	tied: outcomes.filter((o) => o === "T").length,
});

const streakOf = (outcomes: readonly Outcome[]) => {
	const latest = outcomes.at(-1);
	if (latest === undefined) {
		return undefined;
	}
	const before = outcomes.findLastIndex((o) => o !== latest);
	return { outcome: latest, length: outcomes.length - 1 - before };
};

const remainingOf = (games: readonly ScheduleGame[]) => ({
	total: games.length,
	home: games.filter((g) => g.home).length,
	away: games.filter((g) => !g.home).length,
});

const expectedWinsOf = (games: readonly ScheduleGame[]) =>
	games.length === 0 || games.some((g) => g.winProb === undefined)
		? undefined
		: sum(games.map((g) => g.winProb!));

const marginOf = (g: ScheduleGame) =>
	g.result ? g.result.pts - g.result.oppPts : 0;

const summarizePlayed = (played: readonly ScheduleGame[]) => {
	const outcomes = played.map((g) => g.result!.outcome);
	const close = played.filter((g) => Math.abs(marginOf(g)) <= ONE_SCORE_MARGIN);
	return {
		record: countOutcomes(outcomes),
		pointsFor: sum(played.map((g) => g.result!.pts)),
		pointsAgainst: sum(played.map((g) => g.result!.oppPts)),
		lastFive: outcomes.slice(-LAST_N),
		streak: streakOf(outcomes),
		oneScore: countOutcomes(close.map((g) => g.result!.outcome)),
		averageMargin: mean(played.map(marginOf)),
	};
};

export const buildScheduleSummary = ({
	tid,
	season,
	completed,
	upcoming,
	settings,
}: {
	tid: number;
	season: number;
	completed: readonly CompletedInput[];
	upcoming: readonly UpcomingInput[];
	settings: PredictionSettings;
}): ScheduleSummary => {
	const rows = buildRows(tid, season, completed, upcoming, settings);
	const regular = rows.filter(isGame).filter((g) => !g.playoffs);
	const ahead = regular.filter((g) => g.result === undefined);
	return {
		rows,
		...summarizePlayed(regular.filter((g) => g.result !== undefined)),
		remaining: remainingOf(ahead),
		expectedWins: expectedWinsOf(ahead),
		currentWeek: ahead[0]?.week,
		totalWeeks: regular.length,
	};
};
