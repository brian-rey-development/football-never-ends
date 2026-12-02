import { fisherCi95, mean, pearson, sd } from "../../src/test/harness/stats.ts";

// Source of the numbers the balance gate compares the sim with.
// Data is the nflverse games table (CC-BY 4.0, https://github.com/nflverse/nfldata), downloaded once by hand with `node tools/gm-harness/writeNflReference.ts`. The raw csv is never committed, only the per team season sums and the two constants.
export const NFLVERSE_GAMES_URL =
	"https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv";
export const FIRST_SEASON = 2002;
const MIN_GAMES_IN_FULL_SEASON = 256;
const REGULAR_SEASON = "REG";

// 2002 is the first season with 32 teams. Relocated franchises keep one identity so a team's next season is its own.
const FRANCHISE_ALIASES: Record<string, string> = {
	OAK: "LV",
	SD: "LAC",
	STL: "LA",
};

export type TeamSeason = {
	season: number;
	team: string;
	wins: number;
	losses: number;
	ties: number;
};

type GameRow = {
	season: number;
	away: string;
	awayScore: number;
	home: string;
	homeScore: number;
};

type RawGame = { gameType: string; scored: boolean; game: GameRow };

const NEEDED_COLUMNS = [
	"season",
	"game_type",
	"away_team",
	"away_score",
	"home_team",
	"home_score",
] as const;

// Only the leading columns are read, and none of them is quoted, so a plain split is safe even though later columns (stadium) can hold commas.
const readRows = (csv: string): RawGame[] => {
	const [header, ...lines] = csv.trim().split(/\r?\n/);
	const names = (header ?? "").split(",");
	const col = Object.fromEntries(
		NEEDED_COLUMNS.map((name) => {
			const index = names.indexOf(name);
			if (index < 0) {
				throw new Error(`games csv has no ${name} column`);
			}
			return [name, index];
		}),
	) as Record<(typeof NEEDED_COLUMNS)[number], number>;
	return lines.map((line) => {
		const f = line.split(",");
		const awayScore = f[col.away_score] ?? "";
		const homeScore = f[col.home_score] ?? "";
		return {
			gameType: f[col.game_type] ?? "",
			scored: awayScore !== "" && homeScore !== "",
			game: {
				season: Number(f[col.season]),
				away: f[col.away_team] ?? "",
				awayScore: Number(awayScore),
				home: f[col.home_team] ?? "",
				homeScore: Number(homeScore),
			},
		};
	});
};

export const parseGames = (csv: string): GameRow[] =>
	readRows(csv)
		.filter((r) => r.gameType === REGULAR_SEASON && r.scored)
		.map((r) => r.game);

export const latestFullSeason = (
	csv: string,
	minGames = MIN_GAMES_IN_FULL_SEASON,
): number => {
	const bySeason = new Map<number, { games: number; unscored: number }>();
	for (const r of readRows(csv)) {
		if (r.gameType !== REGULAR_SEASON) {
			continue;
		}
		const s = bySeason.get(r.game.season) ?? { games: 0, unscored: 0 };
		bySeason.set(r.game.season, {
			games: s.games + 1,
			unscored: s.unscored + (r.scored ? 0 : 1),
		});
	}
	const full = [...bySeason]
		.filter(([, s]) => s.unscored === 0 && s.games >= minGames)
		.map(([season]) => season);
	if (full.length === 0) {
		throw new Error("games csv has no full season");
	}
	return Math.max(...full);
};

export const franchise = (code: string) => FRANCHISE_ALIASES[code] ?? code;

const addResult = (
	table: Map<string, TeamSeason>,
	season: number,
	code: string,
	own: number,
	other: number,
) => {
	const team = franchise(code);
	const key = `${season}|${team}`;
	const row = table.get(key) ?? { season, team, wins: 0, losses: 0, ties: 0 };
	if (own > other) {
		row.wins += 1;
	} else if (own < other) {
		row.losses += 1;
	} else {
		row.ties += 1;
	}
	table.set(key, row);
};

export const sumTeamSeasons = (
	games: readonly GameRow[],
	firstSeason: number,
	lastSeason: number,
): TeamSeason[] => {
	const table = new Map<string, TeamSeason>();
	for (const g of games) {
		if (g.season < firstSeason || g.season > lastSeason) {
			continue;
		}
		addResult(table, g.season, g.away, g.awayScore, g.homeScore);
		addResult(table, g.season, g.home, g.homeScore, g.awayScore);
	}
	return [...table.values()].sort(
		(a, b) => a.season - b.season || a.team.localeCompare(b.team),
	);
};

const seasonsOf = (rows: readonly TeamSeason[]) =>
	[...new Set(rows.map((r) => r.season))].sort((a, b) => a - b);

export const spreadBySeason = (rows: readonly TeamSeason[]): number[] =>
	seasonsOf(rows).map((season) =>
		sd(rows.filter((r) => r.season === season).map((r) => r.wins)),
	);

export const winSpread = (rows: readonly TeamSeason[]): number =>
	mean(spreadBySeason(rows));

export const consecutivePairs = (rows: readonly TeamSeason[]) => {
	const wins = new Map(rows.map((r) => [`${r.season}|${r.team}`, r.wins]));
	return rows.flatMap((r) => {
		const next = wins.get(`${r.season + 1}|${r.team}`);
		return next === undefined ? [] : [{ wins: r.wins, nextWins: next }];
	});
};

export const winPersistence = (rows: readonly TeamSeason[]): number => {
	const pairs = consecutivePairs(rows);
	return pearson(
		pairs.map((p) => p.wins),
		pairs.map((p) => p.nextWins),
	);
};

export const buildReference = (
	csv: string,
	minGames = MIN_GAMES_IN_FULL_SEASON,
) => {
	const lastSeason = latestFullSeason(csv, minGames);
	const rows = sumTeamSeasons(parseGames(csv), FIRST_SEASON, lastSeason);
	const perSeasonSpread = spreadBySeason(rows);
	const pairs = consecutivePairs(rows).length;
	const persistence = winPersistence(rows);
	return {
		firstSeason: FIRST_SEASON,
		lastSeason,
		winSpread: winSpread(rows),
		winSpreadSe: sd(perSeasonSpread) / Math.sqrt(perSeasonSpread.length),
		perSeasonSpread,
		winPersistence: persistence,
		winPersistenceCi95: fisherCi95(persistence, pairs),
		persistencePairs: pairs,
		rows,
	};
};

export const fetchGamesCsv = async (): Promise<string> => {
	const response = await fetch(NFLVERSE_GAMES_URL);
	if (!response.ok) {
		throw new Error(`nflverse games.csv returned ${response.status}`);
	}
	return response.text();
};

export const fetchNflWins = async (): Promise<TeamSeason[]> =>
	buildReference(await fetchGamesCsv()).rows;

export const serializeReference = (
	ref: ReturnType<typeof buildReference>,
	retrievedOn: string,
): string => {
	const { rows, ...constants } = ref;
	const head = {
		source: NFLVERSE_GAMES_URL,
		license: "CC-BY 4.0, nflverse (https://github.com/nflverse/nfldata)",
		retrievedOn,
		method:
			"Regular season games of the 32 team era, summed per franchise (OAK to LV, SD to LAC, STL to LA). winSpread is the mean over seasons of the sample sd of wins across teams. winPersistence is the Pearson correlation of a team's wins with its next season's wins over all consecutive pairs.",
		...constants,
	};
	const body = rows.map((r) => `\t\t${JSON.stringify(r)}`).join(",\n");
	return `${JSON.stringify(head, null, "\t").replace(/\n}$/, `,\n\t"rows": [\n${body}\n\t]\n}`)}\n`;
};
