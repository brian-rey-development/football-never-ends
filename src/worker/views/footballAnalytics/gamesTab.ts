import type {
	AnalyticsTeam,
	GameControl,
	GameDetail,
	GameDrive,
	GameRow,
	GamesTabData,
	GameStat,
	SummaryDrive,
} from "@fne/football";
import type { Game } from "../../../common/types/game.ts";
import { boxScoreStat } from "../../../common/boxScoreStat.ts";
import type { SeasonData } from "./load.ts";
import {
	oneScoreRecord,
	resultOf,
	sidesOf,
	teamGames,
	weekOfDay,
} from "./weeks.ts";

const EN_DASH = "–";
const THOUSANDTHS = 1000;
const MIDFIELD = 50;
const FIELD = 100;
const SECONDS_PER_MINUTE = 60;
// A win counts as a comeback when the team's win probability fell this low, and a loss as a blown lead when it rose this high
const COMEBACK_WP = 0.25;
const BLOWN_WP = 0.75;

type TeamOf = (tid: number) => AnalyticsTeam;

const teamIndex = (game: Game, tid: number) =>
	game.teams[0].tid === tid ? 0 : 1;

const ownWp = (game: Game, tid: number) => {
	const wp = game.matchSummary?.wp;
	if (!wp || wp.length === 0) {
		return undefined;
	}
	const home = teamIndex(game, tid) === 0;
	return wp.map((v) => (home ? v / THOUSANDTHS : 1 - v / THOUSANDTHS));
};

const largestSwing = (wp: number[]) =>
	wp.slice(1).reduce((max, v, i) => Math.max(max, Math.abs(v - wp[i]!)), 0);

const HALF = 2;

const secondHalf = (snaps: number[] | undefined) =>
	snaps?.slice(Math.floor(snaps.length / HALF));

const toRow = (
	game: Game,
	week: number,
	tid: number,
	teamOf: TeamOf,
): GameRow => {
	const { own, opp } = sidesOf(game, tid);
	const wp = ownWp(game, tid);
	// The last value is the final whistle, 0 or 1, so the average and the extremes read only the snaps
	const snaps = wp && wp.length > 1 ? wp.slice(0, -1) : wp;
	const late = secondHalf(snaps);
	return {
		gid: game.gid,
		week,
		opponent: teamOf(opp.tid),
		home: teamIndex(game, tid) === 0,
		result: resultOf(own.pts, opp.pts),
		score: `${own.pts}${EN_DASH}${opp.pts}`,
		avgWp: snaps ? snaps.reduce((a, b) => a + b, 0) / snaps.length : undefined,
		low: snaps ? Math.min(...snaps) : undefined,
		high: snaps ? Math.max(...snaps) : undefined,
		swing: wp ? largestSwing(wp) : undefined,
		lateLow: late && late.length > 0 ? Math.min(...late) : undefined,
		lateHigh: late && late.length > 0 ? Math.max(...late) : undefined,
		ownPts: own.pts,
		oppPts: opp.pts,
	};
};

export const gameRows = (tid: number, games: Game[], teamOf: TeamOf) => {
	const weeks = weekOfDay(games);
	return teamGames(tid, games).map((game) =>
		toRow(game, weeks.get(game.day ?? 0) ?? 0, tid, teamOf),
	);
};

export const gameControl = (rows: GameRow[]): GameControl => ({
	oneScore: oneScoreRecord(
		rows.map((row) => ({ own: row.ownPts, opp: row.oppPts })),
	),
	comebacks: rows.filter(
		(row) => row.result === "W" && (row.lateLow ?? 1) <= COMEBACK_WP,
	).length,
	blown: rows.filter(
		(row) => row.result === "L" && (row.lateHigh ?? 0) >= BLOWN_WP,
	).length,
});

const startLabel = (start: number) => {
	if (start === MIDFIELD) {
		return "50";
	}
	return start < MIDFIELD ? `Own ${start}` : `Opp ${FIELD - start}`;
};

const clock = (raw: number) => {
	const seconds = Math.round(raw);
	return `${Math.floor(seconds / SECONDS_PER_MINUTE)}:${String(seconds % SECONDS_PER_MINUTE).padStart(2, "0")}`;
};

export const gameDrives = (game: Game, tid: number): GameDrive[] => {
	const t = teamIndex(game, tid);
	return (game.matchSummary?.drives ?? []).map(
		([side, start, plays, yards, seconds, result]: SummaryDrive, i) => ({
			n: i + 1,
			own: side === t,
			start: startLabel(start),
			plays,
			yards,
			time: clock(seconds),
			result,
		}),
	);
};

type Side = Game["teams"][number];
const v = (side: Side, key: string) => boxScoreStat(side, key) ?? 0;
const per = (num: number, den: number) => (den > 0 ? num / den : 0);
const plays = (side: Side) => v(side, "drb") + v(side, "rusPly");

const STATS: {
	key: string;
	label: string;
	format: GameStat["format"];
	value: (s: Side) => number;
}[] = [
	{
		key: "epaPlay",
		label: "EPA per play",
		format: "dec2",
		value: (s) => per(v(s, "drbEpa") + v(s, "rusEpa"), plays(s)),
	},
	{
		key: "success",
		label: "Success rate",
		format: "pct",
		value: (s) => per(v(s, "drbSucc") + v(s, "rusSucc"), plays(s)),
	},
	{
		key: "epaDropback",
		label: "EPA per dropback",
		format: "dec2",
		value: (s) => per(v(s, "drbEpa"), v(s, "drb")),
	},
	{
		key: "epaRun",
		label: "EPA per designed run",
		format: "dec2",
		value: (s) => per(v(s, "rusEpa"), v(s, "rusPly")),
	},
	{
		key: "yards",
		label: "Yards",
		format: "int",
		value: (s) => v(s, "pssYds") + v(s, "rusYds"),
	},
	{
		key: "passYards",
		label: "Passing yards",
		format: "int",
		value: (s) => v(s, "pssYds"),
	},
	{
		key: "rushYards",
		label: "Rushing yards",
		format: "int",
		value: (s) => v(s, "rusYds"),
	},
	{
		key: "sacks",
		label: "Sacks taken",
		format: "int",
		value: (s) => v(s, "pssSk"),
	},
	{
		key: "turnovers",
		label: "Turnovers",
		format: "int",
		value: (s) => v(s, "pssInt") + v(s, "fmbLost"),
	},
];

const VALUED: ReadonlySet<string> = new Set([
	"epaPlay",
	"success",
	"epaDropback",
	"epaRun",
]);

// A game played before advanced tracking has no valued plays, so its EPA and success rows are left out instead of shown as zero
const gameStats = (game: Game, tid: number): GameStat[] => {
	const { own, opp } = sidesOf(game, tid);
	const valued = plays(own) + plays(opp) > 0;
	return STATS.filter((stat) => valued || !VALUED.has(stat.key)).map(
		({ value, ...stat }) => ({ ...stat, own: value(own), opp: value(opp) }),
	);
};

const detailOf = (game: Game, row: GameRow, tid: number): GameDetail => ({
	row,
	wp: ownWp(game, tid),
	stats: gameStats(game, tid),
	drives: gameDrives(game, tid),
});

export const gamesTab = (
	tid: number,
	data: SeasonData,
	gid: number | undefined,
): GamesTabData => {
	const teamOf = (id: number) => data.teams.find((t) => t.tid === id)!;
	const rows = gameRows(tid, data.games, teamOf);
	const row = rows.find((r) => r.gid === gid) ?? rows.at(-1);
	const game = row ? data.games.find((g) => g.gid === row.gid) : undefined;
	return {
		control: gameControl(rows),
		games: rows,
		game: game && row ? detailOf(game, row, tid) : undefined,
	};
};
