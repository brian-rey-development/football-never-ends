import { parseChunks } from "../../analysis/calibration-football/csv.ts";
import {
	FIRST_SEASON,
	NFLVERSE_GAMES_URL,
	franchise,
	latestFullSeason,
} from "./nflReference.ts";
import {
	FRONT_SEVEN,
	REFERENCE_GAMES,
	ageMetrics,
	draftMetrics,
	gameMetrics,
	groupBy,
	leaderMetrics,
	minOf,
	seasonGamesOf,
	stabilityMetrics,
	teamMetrics,
	type DraftPick,
	type Estimates,
	type PlayerSeason,
	type StatLine,
	type TeamSeason,
} from "./scorecardMetrics.ts";

// NFL side of the league scorecard, from nflverse files (CC-BY 4.0). The raw csv files are downloaded into a cache outside the repository by writeNflScorecard.ts and only the estimates are committed.
const RELEASES = "https://github.com/nflverse/nflverse-data/releases/download";
// The 2012 snap count file is empty, so 2013 is the first season with every player's snaps
export const FIRST_SNAP_SEASON = 2013;
const LEADER_SEASONS = 10;
const STARTERS_PER_SIDE = 11;
const SNAP_SHARES = ["offense_pct", "defense_pct"] as const;
const REGULAR_SEASON = "REG";
const FINAL = "SB";

export const nflFiles = (lastSeason: number) => {
	const range = (first: number) =>
		Array.from({ length: lastSeason - first + 1 }, (_, i) => first + i);
	return {
		games: NFLVERSE_GAMES_URL,
		players: `${RELEASES}/players/players.csv`,
		draftPicks: `${RELEASES}/draft_picks/draft_picks.csv`,
		snaps: range(FIRST_SNAP_SEASON).map(
			(season) => `${RELEASES}/snap_counts/snap_counts_${season}.csv`,
		),
		stats: range(FIRST_SEASON).map(
			(season) => `${RELEASES}/stats_player/stats_player_reg_${season}.csv`,
		),
	};
};

type NflCsv = {
	games: string;
	players: string;
	draftPicks: string;
	snaps: string[];
	stats: string[];
};

type Row = (column: string) => string;

export const readTable = (csv: string): Row[] => {
	const [header = [], ...records] = [...parseChunks([csv])];
	const index = new Map(header.map((name, i) => [name, i]));
	const at = (column: string) => {
		const i = index.get(column);
		if (i === undefined) {
			throw new Error(`csv has no ${column} column`);
		}
		return i;
	};
	return records.map((record) => (column) => record[at(column)] ?? "");
};

const num = (text: string) => (text === "" || text === "NA" ? 0 : Number(text));

const numOrNaN = (text: string) =>
	text === "" || text === "NA" ? Number.NaN : Number(text);

type Scored = {
	season: number;
	type: string;
	home: string;
	away: string;
	homePts: number;
	awayPts: number;
	posted: number;
};

const scoredGames = (csv: string, first: number, last: number): Scored[] =>
	readTable(csv)
		.filter((row) => row("home_score") !== "" && row("away_score") !== "")
		.map((row) => ({
			season: Number(row("season")),
			type: row("game_type"),
			home: franchise(row("home_team")),
			away: franchise(row("away_team")),
			homePts: Number(row("home_score")),
			awayPts: Number(row("away_score")),
			posted: numOrNaN(row("spread_line")),
		}))
		.filter((game) => game.season >= first && game.season <= last);

const emptySeason = (season: number, team: string): TeamSeason => ({
	season,
	team,
	wins: 0,
	losses: 0,
	ties: 0,
	playoffs: false,
	finalist: false,
	champion: false,
});

const addGame = (row: TeamSeason, game: Scored, own: number, other: number) => {
	if (game.type !== REGULAR_SEASON) {
		row.playoffs = true;
		row.finalist ||= game.type === FINAL;
		row.champion ||= game.type === FINAL && own > other;
		return;
	}
	row.wins += own > other ? 1 : 0;
	row.losses += own < other ? 1 : 0;
	row.ties += own === other ? 1 : 0;
};

export const nflTeamSeasons = (games: readonly Scored[]): TeamSeason[] => {
	const table = new Map<string, TeamSeason>();
	const rowOf = (season: number, team: string) => {
		const key = `${season}|${team}`;
		const row = table.get(key) ?? emptySeason(season, team);
		table.set(key, row);
		return row;
	};
	for (const game of games) {
		addGame(rowOf(game.season, game.home), game, game.homePts, game.awayPts);
		addGame(rowOf(game.season, game.away), game, game.awayPts, game.homePts);
	}
	return [...table.values()];
};

const toStatLine = (row: Row): StatLine => ({
	season: Number(row("season")),
	id: row("player_id"),
	att: num(row("attempts")),
	cmp: num(row("completions")),
	passYds: num(row("passing_yards")),
	passTd: num(row("passing_tds")),
	carries: num(row("carries")),
	rushYds: num(row("rushing_yards")),
	recYds: num(row("receiving_yards")),
	sacks: num(row("def_sacks")),
});

const GROUP_OF: Record<string, string> = {
	QB: "QB",
	RB: "RB",
	HB: "RB",
	FB: "RB",
	WR: "WR",
	TE: "TE",
	T: "OL",
	G: "OL",
	C: "OL",
	OL: "OL",
	OT: "OL",
	OG: "OL",
	DE: FRONT_SEVEN,
	DT: FRONT_SEVEN,
	NT: FRONT_SEVEN,
	DL: FRONT_SEVEN,
	LB: FRONT_SEVEN,
	OLB: FRONT_SEVEN,
	ILB: FRONT_SEVEN,
	MLB: FRONT_SEVEN,
	CB: "DB",
	S: "DB",
	SS: "DB",
	FS: "DB",
	DB: "DB",
	SAF: "DB",
};
const OTHER_GROUP = "ST";

// Snap counts list a player who moved along the line as "C/G", and the first position is the one he is listed at
export const groupOf = (position: string) =>
	GROUP_OF[position.split("/")[0] ?? ""] ?? OTHER_GROUP;

type Bio = { born: number; entrySeason: number };

const bios = (players: readonly Row[]) =>
	new Map<string, Bio>(
		players
			.filter((row) => row("pfr_id") !== "")
			.map((row) => [
				row("pfr_id"),
				{
					born: numOrNaN(row("birth_date").slice(0, 4)),
					entrySeason: numOrNaN(row("rookie_season")),
				},
			]),
	);

// nflverse has no games started column and the sim marks the eleven who line up first on each side, so a start is being one of the eleven of a team with the largest share of its offense or of its defense snaps in a game
const starters = (snaps: readonly Row[]): Set<Row> => {
	const started = new Set<Row>();
	const teamGames = groupBy(snaps, (row) => `${row("game_id")}|${row("team")}`);
	for (const rows of teamGames.values()) {
		for (const side of SNAP_SHARES) {
			rows
				.filter((row) => num(row(side)) > 0)
				.toSorted((a, b) => num(b(side)) - num(a(side)))
				.slice(0, STARTERS_PER_SIDE)
				.forEach((row) => started.add(row));
		}
	}
	return started;
};

const newSeason = (row: Row, known: Bio | undefined): PlayerSeason => {
	const season = Number(row("season"));
	return {
		season,
		id: row("pfr_player_id"),
		group: groupOf(row("position")),
		age: season - (known?.born ?? Number.NaN),
		entrySeason: known?.entrySeason ?? Number.NaN,
		games: 0,
		starts: 0,
	};
};

// A player without an id still takes one of the eleven places of his team, so the starters are picked before he is dropped
export const nflPlayerSeasons = (
	snaps: readonly Row[],
	players: readonly Row[],
): PlayerSeason[] => {
	const bio = bios(players);
	const regular = snaps.filter((row) => row("game_type") === REGULAR_SEASON);
	const started = starters(regular);
	const table = new Map<string, PlayerSeason>();
	for (const row of regular) {
		const id = row("pfr_player_id");
		if (id === "") {
			continue;
		}
		const key = `${id}|${row("season")}`;
		const line = table.get(key) ?? newSeason(row, bio.get(id));
		line.games += 1;
		line.starts += started.has(row) ? 1 : 0;
		table.set(key, line);
	}
	return [...table.values()];
};

export const nflDraftPicks = (picks: readonly Row[]): DraftPick[] =>
	picks
		.filter((row) => groupOf(row("position")) !== OTHER_GROUP)
		.map((row) => ({
			id: row("pfr_player_id") || `pick-${row("season")}-${row("pick")}`,
			firstSeason: Number(row("season")),
			round: Number(row("round")),
		}));

// The sim plays the current playoff format, so turnover is read only from the seasons that share the latest field size
const currentFormat = (rows: readonly TeamSeason[], last: number) => {
	const fieldSize = (season: number) =>
		rows.filter((row) => row.season === season && row.playoffs).length;
	const seasons = [...new Set(rows.map((row) => row.season))];
	const first = minOf(
		seasons.filter((season) => fieldSize(season) === fieldSize(last)),
	);
	return { first, rows: rows.filter((row) => row.season >= first) };
};

// Twelve wins of sixteen is not twelve of seventeen, so the two win count rows only read the seasons of the current length
const currentLength = (rows: readonly TeamSeason[]) => {
	const games = seasonGamesOf(rows);
	return rows.filter((row) => games.get(row.season) === REFERENCE_GAMES);
};

const teamTargets = (rows: readonly TeamSeason[], last: number) => {
	const format = currentFormat(rows, last);
	const counts = teamMetrics(currentLength(rows));
	const metrics: Estimates = {
		...teamMetrics(rows),
		playoffTurnover: teamMetrics(format.rows).playoffTurnover!,
		teams12Plus: counts.teams12Plus!,
		teams4Minus: counts.teams4Minus!,
	};
	const firstCount = minOf(currentLength(rows).map((r) => r.season));
	return { metrics, firstFormat: format.first, firstCount };
};

const playerTargets = (csv: NflCsv, last: number): Estimates => {
	const lines = csv.stats.flatMap((text) => readTable(text).map(toStatLine));
	const playerSeasons = nflPlayerSeasons(
		csv.snaps.flatMap(readTable),
		readTable(csv.players),
	).filter((row) => row.season <= last);
	return {
		...stabilityMetrics(lines),
		...ageMetrics(playerSeasons),
		...draftMetrics(nflDraftPicks(readTable(csv.draftPicks)), playerSeasons),
	};
};

// minGames is only lowered by tests, whose seasons are a handful of games
export const buildNflScorecard = (csv: NflCsv, minGames?: number) => {
	const last = latestFullSeason(csv.games, minGames);
	const scored = scoredGames(csv.games, FIRST_SEASON, last);
	const teamSeasons = nflTeamSeasons(scored);
	const teams = teamTargets(teamSeasons, last);
	const firstLeader = last - LEADER_SEASONS + 1;
	const leaderLines = csv.stats
		.flatMap((text) => readTable(text).map(toStatLine))
		.filter((line) => line.season >= firstLeader);
	return {
		windows: {
			teamsAndGames: [FIRST_SEASON, last],
			playoffTurnover: [teams.firstFormat, last],
			winCounts: [teams.firstCount, last],
			leaders: [firstLeader, last],
			stability: [FIRST_SEASON, last],
			snapsAndDraft: [FIRST_SNAP_SEASON, last],
		},
		metrics: {
			...teams.metrics,
			...gameMetrics(scored.filter((g) => g.type === REGULAR_SEASON)),
			...leaderMetrics(leaderLines, seasonGamesOf(teamSeasons)),
			...playerTargets(csv, last),
		},
	};
};

const METHOD =
	"Each metric is the mean of per season values with the standard error of that mean and df one less than the seasons, except the stability rows (one pooled Pearson correlation of consecutive qualified seasons, 200 attempts or 100 carries, with a standard error that leaves out one player at a time) and career seasons (player seasons divided by debuts). Season counts are read at the pace of 17 games. The line of a game is the mean home margin of its season plus the gap between the two teams' mean margins, all without the game itself, and the favourite and expected margin rows are read off it. The rows whose key starts with posted read spread_line instead and are for reading only. The two win count rows read only the 17 game seasons and playoff turnover only the seasons of the current playoff format. A start is being one of the eleven of a team with the largest share of its offense or of its defense snaps in a game. DL and LB are one group, F7, because edge rushers are listed on either side of that line. A draft hit is a pick with 8 or more starts in one of his first four seasons.";

export const serializeNflScorecard = (
	built: ReturnType<typeof buildNflScorecard>,
	retrievedOn: string,
) => {
	const files = nflFiles(built.windows.teamsAndGames[1] ?? FIRST_SEASON);
	const body = {
		sources: [
			files.games,
			files.players,
			files.draftPicks,
			`${RELEASES}/snap_counts/snap_counts_{season}.csv`,
			`${RELEASES}/stats_player/stats_player_reg_{season}.csv`,
		],
		license:
			"CC-BY 4.0, nflverse (https://github.com/nflverse/nfldata and https://github.com/nflverse/nflverse-data). Snap counts and draft picks come to nflverse from Pro Football Reference.",
		retrievedOn,
		method: METHOD,
		...built,
	};
	return `${JSON.stringify(body, null, "\t")}\n`;
};
