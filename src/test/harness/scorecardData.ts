// Rows the league scorecard reads. They are tuples and not objects because a twenty season league has about 35000 player seasons, which as objects would double the result file.
// This file imports nothing, so tools/gm-harness can load it under the node project.

export type GameTuple = [
	season: number,
	playoffs: 0 | 1,
	homeTid: number,
	awayTid: number,
	homePts: number,
	awayPts: number,
	homeOvr: number,
	awayOvr: number,
];

// draftRound is 0 for an undrafted player. pos is the position at the first rating row.
type PlayerTuple = [
	pid: number,
	bornYear: number,
	draftYear: number,
	draftRound: number,
	pos: string,
];

// Regular season only, one row per player and season, summed over the teams he played for
type PlayerSeasonTuple = [
	pid: number,
	season: number,
	pos: string,
	gp: number,
	gs: number,
];

export type StatTuple = [
	pid: number,
	season: number,
	att: number,
	cmp: number,
	passYds: number,
	passTd: number,
	carries: number,
	rushYds: number,
	recYds: number,
	sacks: number,
];

export type ScorecardData = {
	// In the order they were played, so the last playoff game of a season is its final
	games: GameTuple[];
	players: PlayerTuple[];
	playerSeasons: PlayerSeasonTuple[];
	// Only players with enough volume to lead the league or qualify for a rate stat
	statLines: StatTuple[];
};

export type StatRow = {
	season: number;
	playoffs: boolean;
	gp: number;
	gs: number;
	pss: number;
	pssCmp: number;
	pssYds: number;
	pssTD: number;
	rus: number;
	rusYds: number;
	recYds: number;
	defSk: number;
};

export type StatsPlayer = {
	pid: number;
	born: { year: number };
	draft: { year: number; round: number };
	ratings: { season: number; pos: string }[];
	stats: StatRow[];
};

// A player as the league stores him, whose stat rows it types as any
export type StoredPlayer = Omit<StatsPlayer, "stats"> & {
	stats: readonly unknown[];
};

export type ScoredGame = {
	gid: number;
	season: number;
	playoffs?: boolean;
	teams: { tid: number; pts: number; ovr: number }[];
};

const MIN_ATTEMPTS = 100;
const MIN_CARRIES = 50;
const MIN_RECEIVING_YARDS = 500;
const MIN_SACKS = 5;

const SUMMED = [
	"gp",
	"gs",
	"pss",
	"pssCmp",
	"pssYds",
	"pssTD",
	"rus",
	"rusYds",
	"recYds",
	"defSk",
] as const;

type Totals = Record<(typeof SUMMED)[number], number>;

const emptyTotals = (): Totals => ({
	gp: 0,
	gs: 0,
	pss: 0,
	pssCmp: 0,
	pssYds: 0,
	pssTD: 0,
	rus: 0,
	rusYds: 0,
	recYds: 0,
	defSk: 0,
});

const numberAt = (row: object, key: string, fallback?: number) => {
	const value: unknown = Reflect.get(row, key);
	if (typeof value === "number") {
		return value;
	}
	if (fallback === undefined) {
		throw new Error(`A player stat row has no numeric ${key}`);
	}
	return fallback;
};

// Counting stats a row does not carry are zero, but a row without a season is not a stat row
const toStatRow = (raw: unknown): StatRow => {
	if (typeof raw !== "object" || raw === null) {
		throw new Error("A player stat row is not an object");
	}
	const totals = emptyTotals();
	for (const key of SUMMED) {
		totals[key] = numberAt(raw, key, 0);
	}
	return {
		...totals,
		season: numberAt(raw, "season"),
		playoffs: Reflect.get(raw, "playoffs") === true,
	};
};

// The one place where the untyped stat rows of the league become typed rows, each field checked as it is read
export const toStatsPlayers = (
	players: readonly StoredPlayer[],
): StatsPlayer[] =>
	players.map((p) => ({
		pid: p.pid,
		born: p.born,
		draft: p.draft,
		ratings: p.ratings,
		stats: p.stats.map(toStatRow),
	}));

const seasonTotals = (p: StatsPlayer, seasons: ReadonlySet<number>) => {
	const bySeason = new Map<number, Totals>();
	for (const row of p.stats) {
		if (row.playoffs || !seasons.has(row.season)) {
			continue;
		}
		const totals = bySeason.get(row.season) ?? emptyTotals();
		for (const key of SUMMED) {
			totals[key] += row[key];
		}
		bySeason.set(row.season, totals);
	}
	return [...bySeason].filter(([, totals]) => totals.gp > 0);
};

const positionIn = (p: StatsPlayer, season: number) =>
	(p.ratings.find((row) => row.season === season) ?? p.ratings.at(-1))?.pos ??
	"";

const hasVolume = (t: Totals) =>
	t.pss >= MIN_ATTEMPTS ||
	t.rus >= MIN_CARRIES ||
	t.recYds >= MIN_RECEIVING_YARDS ||
	t.defSk >= MIN_SACKS;

const toStatTuple = (pid: number, season: number, t: Totals): StatTuple => [
	pid,
	season,
	t.pss,
	t.pssCmp,
	t.pssYds,
	t.pssTD,
	t.rus,
	t.rusYds,
	t.recYds,
	t.defSk,
];

const toPlayerTuple = (p: StatsPlayer): PlayerTuple => [
	p.pid,
	p.born.year,
	p.draft.year,
	p.draft.round,
	p.ratings[0]?.pos ?? "",
];

type PlayerTables = Pick<
	ScorecardData,
	"players" | "playerSeasons" | "statLines"
>;

const addPlayer = (
	tables: PlayerTables,
	p: StatsPlayer,
	played: [number, Totals][],
) => {
	tables.players.push(toPlayerTuple(p));
	for (const [season, t] of played) {
		tables.playerSeasons.push([
			p.pid,
			season,
			positionIn(p, season),
			t.gp,
			t.gs,
		]);
		if (hasVolume(t)) {
			tables.statLines.push(toStatTuple(p.pid, season, t));
		}
	}
};

// A player is kept when he played in one of the seasons or was drafted during them, so a pick who never played still counts as a miss
export const toPlayerTables = (
	players: readonly StatsPlayer[],
	seasons: readonly number[],
): PlayerTables => {
	const wanted = new Set(seasons);
	const tables: PlayerTables = {
		players: [],
		playerSeasons: [],
		statLines: [],
	};
	for (const p of players) {
		const played = seasonTotals(p, wanted);
		const drafted = p.draft.round > 0 && wanted.has(p.draft.year);
		if (played.length > 0 || drafted) {
			addPlayer(tables, p, played);
		}
	}
	return tables;
};

const toGameTuple = (game: ScoredGame): GameTuple[] => {
	const [home, away] = game.teams;
	// The all star game is played between the conference finals and the final, by teams with negative ids
	if (!home || !away || home.tid < 0 || away.tid < 0) {
		return [];
	}
	return [
		[
			game.season,
			game.playoffs ? 1 : 0,
			home.tid,
			away.tid,
			home.pts,
			away.pts,
			home.ovr,
			away.ovr,
		],
	];
};

export const toGameTuples = (games: readonly ScoredGame[]): GameTuple[] =>
	games.toSorted((a, b) => a.gid - b.gid).flatMap(toGameTuple);
