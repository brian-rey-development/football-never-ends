import { mean, pearson, sd } from "../../src/test/harness/stats.ts";

// League and season level numbers that one sim league and the NFL can both be measured on. Every function takes plain rows and returns estimates keyed by metric, so the same code measures both sides.

// df is the degrees of freedom behind se, which is what a comparison of two estimates needs to pick its threshold
export type Estimate = { value: number; se: number; n: number; df: number };
export type Estimates = Record<string, Estimate>;

export type TeamSeason = {
	season: number;
	team: string;
	wins: number;
	losses: number;
	ties: number;
	playoffs: boolean;
	finalist: boolean;
	champion: boolean;
};

// Regular season games. posted is a home margin somebody expected before kickoff, a betting line or a fit on team ratings, NaN when unknown.
export type Game = {
	season: number;
	home: string;
	away: string;
	homePts: number;
	awayPts: number;
	posted: number;
};

export type StatLine = {
	season: number;
	id: string;
	att: number;
	cmp: number;
	passYds: number;
	passTd: number;
	carries: number;
	rushYds: number;
	recYds: number;
	sacks: number;
};

// entrySeason is the first season the player could have played, NaN when unknown. age is NaN when unknown.
export type PlayerSeason = {
	season: number;
	id: string;
	group: string;
	age: number;
	entrySeason: number;
	games: number;
	starts: number;
};

export type DraftPick = { id: string; firstSeason: number; round: number };

// Season counts are compared at the length of the current NFL season
export const REFERENCE_GAMES = 17;
// An NFL edge rusher is listed as a linebacker in a 3-4 and as a lineman in the sim, so the line and the linebackers are read as one group
export const FRONT_SEVEN = "F7";
export const POSITION_GROUPS = [
	"QB",
	"RB",
	"WR",
	"TE",
	"OL",
	FRONT_SEVEN,
	"DB",
] as const;
// Seasons a new league needs before a row is read. Records and stats settle in two, but the random players a league starts with keep shaping ages and careers until most of them have retired.
export const SETTLED_WARMUP = 2;
export const COHORT_WARMUP = 10;

const TWELVE_WINS = 11.5 / REFERENCE_GAMES;
const FOUR_WINS = 4.5 / REFERENCE_GAMES;
const WINDOW_SEASONS = 10;
const CLOSE_LINE = 3.5;
const BIG_LINE = 7.5;
const BLOWOUT_MARGIN = 17;
const ONE_SCORE_MARGIN = 8;
const PASSER_YARDS = 4000;
const RUSHER_YARDS = 1000;
const QUALIFIED_ATTEMPTS = 200;
const QUALIFIED_CARRIES = 100;
const STARTER_GAMES = 8;
const ROOKIE_DEAL_SEASONS = 4;
const ROUND_BANDS = [
	{ key: "draftHitRound1", rounds: [1] },
	{ key: "draftHitRound2to3", rounds: [2, 3] },
	{ key: "draftHitRound4to7", rounds: [4, 5, 6, 7] },
] as const;

export const fromSamples = (samples: readonly number[]): Estimate => {
	const xs = samples.filter((x) => Number.isFinite(x));
	return {
		value: xs.length > 0 ? mean(xs) : Number.NaN,
		se: sd(xs) / Math.sqrt(xs.length),
		n: xs.length,
		df: xs.length - 1,
	};
};

// Spreading a long array into Math.min overflows the call stack, so the extremes are folded
export const minOf = (xs: readonly number[]) =>
	xs.reduce((least, x) => Math.min(least, x), Infinity);

export const maxOf = (xs: readonly number[]) =>
	xs.reduce((most, x) => Math.max(most, x), -Infinity);

export const groupBy = <T, K>(rows: readonly T[], key: (row: T) => K) => {
	const groups = new Map<K, T[]>();
	for (const row of rows) {
		const group = groups.get(key(row));
		if (group) {
			group.push(row);
		} else {
			groups.set(key(row), [row]);
		}
	}
	return groups;
};

type Seasonal = { season: number };

const bySeason = <T extends Seasonal>(rows: readonly T[]) =>
	[...groupBy(rows, (row) => row.season)].sort(([a], [b]) => a - b);

const perSeason = <T extends Seasonal>(
	rows: readonly T[],
	sample: (inSeason: T[], season: number) => number,
) => bySeason(rows).map(([season, inSeason]) => sample(inSeason, season));

const perSeasonPair = <T extends Seasonal>(
	rows: readonly T[],
	sample: (previous: T[], now: T[]) => number,
) => {
	const seasons = new Map(bySeason(rows));
	return [...seasons].flatMap(([season, now]) => {
		const previous = seasons.get(season - 1);
		return previous ? [sample(previous, now)] : [];
	});
};

const share = <T>(rows: readonly T[], test: (row: T) => boolean) =>
	rows.length > 0 ? rows.filter(test).length / rows.length : Number.NaN;

export const winPct = (row: TeamSeason) =>
	(row.wins + row.ties / 2) / (row.wins + row.losses + row.ties);

const persistence = (previous: TeamSeason[], now: TeamSeason[]) => {
	const before = new Map(previous.map((row) => [row.team, winPct(row)]));
	const kept = now.filter((row) => before.has(row.team));
	return pearson(
		kept.map((row) => before.get(row.team) ?? Number.NaN),
		kept.map(winPct),
	);
};

const turnover = (previous: TeamSeason[], now: TeamSeason[]) => {
	const before = new Set(
		previous.filter((row) => row.playoffs).map((row) => row.team),
	);
	return share(
		now.filter((row) => row.playoffs),
		(row) => !before.has(row.team),
	);
};

const repeatFinalists = (previous: TeamSeason[], now: TeamSeason[]) => {
	const before = new Set(
		previous.filter((row) => row.finalist).map((row) => row.team),
	);
	return (
		WINDOW_SEASONS *
		now.filter((row) => row.finalist && before.has(row.team)).length
	);
};

// Overlapping windows are not independent, so the standard error counts only the windows that fit side by side
const distinctChampions = (rows: readonly TeamSeason[]): Estimate => {
	const champions = bySeason(rows).map(
		([, inSeason]) => inSeason.find((row) => row.champion)?.team,
	);
	const windows: number[] = [];
	for (let i = 0; i + WINDOW_SEASONS <= champions.length; i++) {
		const inWindow = champions.slice(i, i + WINDOW_SEASONS);
		if (inWindow.every((team) => team !== undefined)) {
			windows.push(new Set(inWindow).size);
		}
	}
	const independent = Math.max(1, champions.length / WINDOW_SEASONS);
	return {
		...fromSamples(windows),
		se: sd(windows) / Math.sqrt(independent),
		df: independent - 1,
	};
};

export const teamMetrics = (rows: readonly TeamSeason[]): Estimates => ({
	winSd: fromSamples(
		perSeason(rows, (s) => sd(s.map(winPct)) * REFERENCE_GAMES),
	),
	winPersistence: fromSamples(perSeasonPair(rows, persistence)),
	playoffTurnover: fromSamples(perSeasonPair(rows, turnover)),
	teams12Plus: fromSamples(
		perSeason(rows, (s) => s.filter((r) => winPct(r) > TWELVE_WINS).length),
	),
	teams4Minus: fromSamples(
		perSeason(rows, (s) => s.filter((r) => winPct(r) < FOUR_WINS).length),
	),
	championsPer10: distinctChampions(rows),
	repeatFinalistsPer10: fromSamples(perSeasonPair(rows, repeatFinalists)),
});

const margin = (game: Game) => game.homePts - game.awayPts;

type Lined = { season: number; margin: number; line: number };

const hasFavourite = (row: Lined) =>
	Number.isFinite(row.line) && row.line !== 0;

const favouriteWon = (row: Lined) =>
	Math.sign(row.margin) === Math.sign(row.line);

const favouriteWinRate =
	(low: number, high: number) =>
	(rows: Lined[]): number =>
		share(
			rows.filter(
				(row) =>
					hasFavourite(row) &&
					row.margin !== 0 &&
					Math.abs(row.line) >= low &&
					Math.abs(row.line) < high,
			),
			favouriteWon,
		);

const withLine = (rows: Lined[]) =>
	rows.filter((row) => Number.isFinite(row.line));

type Tally = { sum: number; games: number; home: number };

const tallyTeams = (games: readonly Game[]) => {
	const teams = new Map<string, Tally>();
	const add = (team: string, own: number, home: number) => {
		const tally = teams.get(team) ?? { sum: 0, games: 0, home: 0 };
		teams.set(team, {
			sum: tally.sum + own,
			games: tally.games + 1,
			home: tally.home + home,
		});
	};
	for (const game of games) {
		add(game.home, margin(game), 1);
		add(game.away, -margin(game), 0);
	}
	return teams;
};

// A team's mean margin in its other games of the season, with the home edge taken out of each
const restMean = (
	tally: Tally | undefined,
	own: number,
	wasHome: boolean,
	edge: number,
) => {
	const games = (tally?.games ?? 0) - 1;
	const home = (tally?.home ?? 0) - (wasHome ? 1 : 0);
	const net = (tally?.sum ?? 0) - own - edge * (home - (games - home));
	return games > 0 ? net / games : Number.NaN;
};

// The line of a game is what the other games of its season say, which is the mean home margin plus the gap between the two teams' mean margins, all three without the game itself. It needs no rating and no market, so a sim and the NFL are read the same way, and a game never sets its own line.
export const seasonLines = (games: readonly Game[]): number[] => {
	const total = games.reduce((sum, game) => sum + margin(game), 0);
	const teams = tallyTeams(games);
	return games.map((game) => {
		const own = margin(game);
		const edge = (total - own) / (games.length - 1);
		return (
			edge +
			restMean(teams.get(game.home), own, true, edge) -
			restMean(teams.get(game.away), -own, false, edge)
		);
	});
};

const ownLines = (games: readonly Game[]): Lined[] =>
	bySeason(games).flatMap(([season, inSeason]) => {
		const lines = seasonLines(inSeason);
		return inSeason.map((game, i) => ({
			season,
			margin: margin(game),
			line: lines[i] ?? Number.NaN,
		}));
	});

const postedLines = (games: readonly Game[]): Lined[] =>
	games.map((game) => ({
		season: game.season,
		margin: margin(game),
		line: game.posted,
	}));

type LineKeys = Record<
	"close" | "mid" | "big" | "bigShare" | "expected" | "residual",
	string
>;

const OWN_KEYS: LineKeys = {
	close: "favouriteWinClose",
	mid: "favouriteWinMid",
	big: "favouriteWinBig",
	bigShare: "bigLineShare",
	expected: "expectedMarginSd",
	residual: "residualMarginSd",
};

const POSTED_KEYS: LineKeys = {
	close: "postedFavouriteWinClose",
	mid: "postedFavouriteWinMid",
	big: "postedFavouriteWinBig",
	bigShare: "postedBigLineShare",
	expected: "postedExpectedMarginSd",
	residual: "postedResidualMarginSd",
};

const lineMetrics = (rows: readonly Lined[], keys: LineKeys): Estimates => {
	const each = (sample: (inSeason: Lined[]) => number) =>
		fromSamples(perSeason(rows, sample));
	return {
		[keys.close]: each(favouriteWinRate(0, CLOSE_LINE)),
		[keys.mid]: each(favouriteWinRate(CLOSE_LINE, BIG_LINE)),
		[keys.big]: each(favouriteWinRate(BIG_LINE, Infinity)),
		[keys.bigShare]: each((s) =>
			share(withLine(s), (row) => Math.abs(row.line) >= BIG_LINE),
		),
		[keys.expected]: each((s) => sd(withLine(s).map((row) => row.line))),
		[keys.residual]: each((s) =>
			sd(withLine(s).map((row) => row.margin - row.line)),
		),
	};
};

const variance = (xs: readonly number[]) => sd(xs) ** 2;

// A team's mean margin over n games varies by its own strength plus what its opponents and luck leave after averaging, so var(team mean) = strength * (1 - 1/n) + var(game margin) / n. Solving for strength needs no rating, which makes it comparable between a sim and the NFL.
export const strengthVariance = (games: Game[]) => {
	const homeEdge = mean(games.map(margin));
	const own = new Map<string, number[]>();
	for (const game of games) {
		const net = margin(game) - homeEdge;
		own.set(game.home, [...(own.get(game.home) ?? []), net]);
		own.set(game.away, [...(own.get(game.away) ?? []), -net]);
	}
	const teams = [...own.values()];
	const perTeam = mean(teams.map((xs) => xs.length));
	const total = variance(games.map(margin));
	const strength =
		(variance(teams.map(mean)) - total / perTeam) / (1 - 1 / perTeam);
	return { total, strength: Math.max(0, strength) };
};

const noiseSd = (games: Game[]) => {
	const { total, strength } = strengthVariance(games);
	return Math.sqrt(Math.max(0, total - 2 * strength));
};

const scoreMetrics = (games: readonly Game[]): Estimates => ({
	blowoutShare: fromSamples(
		perSeason(games, (s) =>
			share(s, (game) => Math.abs(margin(game)) >= BLOWOUT_MARGIN),
		),
	),
	oneScoreShare: fromSamples(
		perSeason(games, (s) =>
			share(s, (game) => Math.abs(margin(game)) <= ONE_SCORE_MARGIN),
		),
	),
	marginSd: fromSamples(perSeason(games, (s) => sd(s.map(margin)))),
	teamStrengthSd: fromSamples(
		perSeason(games, (s) => Math.sqrt(strengthVariance(s).strength)),
	),
	gameNoiseSd: fromSamples(perSeason(games, noiseSd)),
});

// The favourite and expected margin rows are read off the line the scores themselves give, and once more off the posted line under their own keys, which are for reading only because a betting market and a fit on ratings are not the same kind of line
export const gameMetrics = (games: readonly Game[]): Estimates => ({
	...lineMetrics(ownLines(games), OWN_KEYS),
	...lineMetrics(postedLines(games), POSTED_KEYS),
	...scoreMetrics(games),
});

type StatKey = Exclude<keyof StatLine, "season" | "id">;

// seasonGames maps a season to the games each team played, so a 16 game season is read at the pace of 17
export const leaderMetrics = (
	lines: readonly StatLine[],
	seasonGames: ReadonlyMap<number, number>,
): Estimates => {
	const paced = (season: number, value: number) =>
		(value * REFERENCE_GAMES) / (seasonGames.get(season) ?? REFERENCE_GAMES);
	const leader = (key: StatKey) =>
		fromSamples(
			perSeason(lines, (s, season) =>
				paced(season, maxOf(s.map((line) => line[key]))),
			),
		);
	const count = (key: StatKey, floor: number) =>
		fromSamples(
			perSeason(
				lines,
				(s, season) =>
					s.filter((line) => paced(season, line[key]) >= floor).length,
			),
		);
	return {
		leaderPassYds: leader("passYds"),
		leaderRushYds: leader("rushYds"),
		leaderRecYds: leader("recYds"),
		leaderSacks: leader("sacks"),
		leaderPassTd: leader("passTd"),
		passers4000: count("passYds", PASSER_YARDS),
		rushers1000: count("rushYds", RUSHER_YARDS),
	};
};

type Pair = { id: string; now: number; next: number };

const MIN_PLAYERS_FOR_SE = 4;

const correlationOf = (pairs: readonly Pair[]) =>
	pairs.length > 1
		? pearson(
				pairs.map((pair) => pair.now),
				pairs.map((pair) => pair.next),
			)
		: Number.NaN;

// Two consecutive pairs of one player share a season, so the pairs are not independent. The standard error is a jackknife that leaves out one player at a time, with all of his pairs.
export const clusteredCorrelation = (pairs: readonly Pair[]): Estimate => {
	const ids = [...new Set(pairs.map((pair) => pair.id))];
	const without = ids
		.map((id) => correlationOf(pairs.filter((pair) => pair.id !== id)))
		.filter((r) => Number.isFinite(r));
	const center = mean(without);
	const squares = without.reduce((sum, r) => sum + (r - center) ** 2, 0);
	const players = without.length;
	return {
		value: correlationOf(pairs),
		se:
			players >= MIN_PLAYERS_FOR_SE
				? Math.sqrt(((players - 1) / players) * squares)
				: Number.NaN,
		n: pairs.length,
		df: ids.length - 1,
	};
};

const yearToYear = (
	lines: readonly StatLine[],
	qualifies: (line: StatLine) => boolean,
	rate: (line: StatLine) => number,
): Estimate => {
	const qualified = lines.filter(qualifies);
	const byKey = new Map(
		qualified.map((line) => [`${line.id}|${line.season}`, line]),
	);
	return clusteredCorrelation(
		qualified.flatMap((line) => {
			const next = byKey.get(`${line.id}|${line.season + 1}`);
			return next ? [{ id: line.id, now: rate(line), next: rate(next) }] : [];
		}),
	);
};

export const stabilityMetrics = (lines: readonly StatLine[]): Estimates => {
	const passer = (line: StatLine) => line.att >= QUALIFIED_ATTEMPTS;
	const rusher = (line: StatLine) => line.carries >= QUALIFIED_CARRIES;
	return {
		stabilityCmpPct: yearToYear(lines, passer, (l) => l.cmp / l.att),
		stabilityYdsPerAtt: yearToYear(lines, passer, (l) => l.passYds / l.att),
		stabilityYdsPerCarry: yearToYear(
			lines,
			rusher,
			(l) => l.rushYds / l.carries,
		),
	};
};

const starterAge = (rows: PlayerSeason[]) => {
	const aged = rows.filter((row) => Number.isFinite(row.age) && row.starts > 0);
	const starts = aged.reduce((total, row) => total + row.starts, 0);
	return starts > 0
		? aged.reduce((total, row) => total + row.age * row.starts, 0) / starts
		: Number.NaN;
};

// A first appearance is a debut only when the player could not have played before the data starts. Without an entry season, the first season of the data cannot tell a rookie from a veteran.
export const debuts = (rows: readonly PlayerSeason[]): PlayerSeason[] => {
	const first = new Map<string, PlayerSeason>();
	for (const row of rows) {
		const seen = first.get(row.id);
		if (!seen || row.season < seen.season) {
			first.set(row.id, row);
		}
	}
	const start = minOf(rows.map((row) => row.season));
	return [...first.values()].filter((row) =>
		Number.isFinite(row.entrySeason)
			? row.entrySeason >= start
			: row.season > start,
	);
};

// In a steady league the players active in a season divided by the players who enter per season is the mean career length, and unlike counting careers it does not need to see them end
const careerLength = (
	rows: readonly PlayerSeason[],
	entered: readonly PlayerSeason[],
): Estimate => {
	const perSeasonRatio = perSeason(rows, (s, season) => {
		const fresh = entered.filter((row) => row.season === season).length;
		return fresh > 0 ? s.length / fresh : Number.NaN;
	});
	return {
		...fromSamples(perSeasonRatio),
		value: entered.length > 0 ? rows.length / entered.length : Number.NaN,
	};
};

export const ageMetrics = (rows: readonly PlayerSeason[]): Estimates => {
	const entered = debuts(rows);
	const out: Estimates = {};
	for (const group of POSITION_GROUPS) {
		const inGroup = rows.filter((row) => row.group === group);
		out[`starterAge${group}`] = fromSamples(perSeason(inGroup, starterAge));
		out[`careerSeasons${group}`] = careerLength(
			inGroup,
			entered.filter((row) => row.group === group),
		);
	}
	return out;
};

const hitRates = (
	picks: readonly DraftPick[],
	rows: readonly PlayerSeason[],
	rounds: readonly number[],
) => {
	const started = new Set(
		rows
			.filter((row) => row.starts >= STARTER_GAMES)
			.map((row) => `${row.id}|${row.season}`),
	);
	const isHit = (pick: DraftPick) =>
		Array.from({ length: ROOKIE_DEAL_SEASONS }, (_, k) => k).some((k) =>
			started.has(`${pick.id}|${pick.firstSeason + k}`),
		);
	const inBand = picks.filter((pick) => rounds.includes(pick.round));
	return [...groupBy(inBand, (pick) => pick.firstSeason).values()].map(
		(classPicks) => share(classPicks, isHit),
	);
};

// A hit is a pick who started at least half a season in one of his first four seasons. Only classes whose four seasons are all in the data count.
export const draftMetrics = (
	picks: readonly DraftPick[],
	rows: readonly PlayerSeason[],
): Estimates => {
	const seasons = rows.map((row) => row.season);
	const first = minOf(seasons);
	const last = maxOf(seasons);
	const complete = picks.filter(
		(pick) =>
			pick.firstSeason >= first &&
			pick.firstSeason + ROOKIE_DEAL_SEASONS - 1 <= last,
	);
	return Object.fromEntries(
		ROUND_BANDS.map(({ key, rounds }) => [
			key,
			fromSamples(hitRates(complete, rows, rounds)),
		]),
	);
};

export type LeagueTables = {
	teamSeasons: TeamSeason[];
	games: Game[];
	statLines: StatLine[];
	playerSeasons: PlayerSeason[];
	draftPicks: DraftPick[];
};

export const seasonGamesOf = (rows: readonly TeamSeason[]) =>
	new Map(
		bySeason(rows).map(([season, inSeason]) => [
			season,
			maxOf(inSeason.map((r) => r.wins + r.losses + r.ties)),
		]),
	);

export const leagueMetrics = (league: LeagueTables): Estimates => ({
	...teamMetrics(league.teamSeasons),
	...gameMetrics(league.games),
	...leaderMetrics(league.statLines, seasonGamesOf(league.teamSeasons)),
	...stabilityMetrics(league.statLines),
	...ageMetrics(league.playerSeasons),
	...draftMetrics(league.draftPicks, league.playerSeasons),
});

// warmup is the number of seasons a new league plays before the row is read. A row marked info is shown without a verdict.
export type MetricInfo = {
	key: string;
	label: string;
	digits: number;
	warmup: number;
	info?: true;
};

type Row = Omit<MetricInfo, "warmup">;

const groupRows = (prefix: string, label: string, digits: number): Row[] =>
	POSITION_GROUPS.map((group) => ({
		key: `${prefix}${group}`,
		label: `${label} ${group}`,
		digits,
	}));

const LEAGUE_ROWS: readonly Row[] = [
	{ key: "winSd", label: "Team wins SD per season", digits: 2 },
	{ key: "winPersistence", label: "Year to year win correlation", digits: 3 },
	{ key: "playoffTurnover", label: "Playoff field turnover", digits: 3 },
	{ key: "teams12Plus", label: "Teams with 12+ wins", digits: 2 },
	{ key: "teams4Minus", label: "Teams with 4 or fewer wins", digits: 2 },
	{
		key: "favouriteWinClose",
		label: "Favourite wins, line under 3.5",
		digits: 3,
	},
	{ key: "favouriteWinMid", label: "Favourite wins, line 3.5 to 7", digits: 3 },
	{ key: "favouriteWinBig", label: "Favourite wins, line 7.5+", digits: 3 },
	{ key: "bigLineShare", label: "Games with a line of 7.5+", digits: 3 },
	{ key: "marginSd", label: "Game margin SD", digits: 2 },
	{ key: "expectedMarginSd", label: "Expected margin SD", digits: 2 },
	{ key: "residualMarginSd", label: "Margin SD around expected", digits: 2 },
	{ key: "teamStrengthSd", label: "Team strength SD, points", digits: 2 },
	{ key: "gameNoiseSd", label: "Game noise SD, points", digits: 2 },
	{ key: "blowoutShare", label: "Blowouts, 17+ points", digits: 3 },
	{ key: "oneScoreShare", label: "One score games, 8 or less", digits: 3 },
	{
		key: "postedFavouriteWinClose",
		label: "Posted favourite wins, under 3.5",
		digits: 3,
		info: true,
	},
	{
		key: "postedFavouriteWinMid",
		label: "Posted favourite wins, 3.5 to 7",
		digits: 3,
		info: true,
	},
	{
		key: "postedFavouriteWinBig",
		label: "Posted favourite wins, 7.5+",
		digits: 3,
		info: true,
	},
	{
		key: "postedBigLineShare",
		label: "Posted lines of 7.5+",
		digits: 3,
		info: true,
	},
	{
		key: "postedExpectedMarginSd",
		label: "Posted expected margin SD",
		digits: 2,
		info: true,
	},
	{
		key: "postedResidualMarginSd",
		label: "Margin SD around posted line",
		digits: 2,
		info: true,
	},
	{ key: "championsPer10", label: "Distinct champions per 10", digits: 2 },
	{ key: "repeatFinalistsPer10", label: "Repeat finalists per 10", digits: 2 },
	{ key: "leaderPassYds", label: "Leader passing yards", digits: 0 },
	{ key: "leaderRushYds", label: "Leader rushing yards", digits: 0 },
	{ key: "leaderRecYds", label: "Leader receiving yards", digits: 0 },
	{ key: "leaderSacks", label: "Leader sacks", digits: 1 },
	{ key: "leaderPassTd", label: "Leader passing TDs", digits: 1 },
	{ key: "passers4000", label: "4000 yard passers", digits: 2 },
	{ key: "rushers1000", label: "1000 yard rushers", digits: 2 },
	{ key: "stabilityCmpPct", label: "QB completion % stability", digits: 3 },
	{
		key: "stabilityYdsPerAtt",
		label: "QB yards per attempt stability",
		digits: 3,
	},
	{
		key: "stabilityYdsPerCarry",
		label: "Yards per carry stability",
		digits: 3,
	},
];

const COHORT_ROWS: readonly Row[] = [
	...groupRows("starterAge", "Starter age", 2),
	...groupRows("careerSeasons", "Career seasons", 2),
];

const DRAFT_ROWS: readonly Row[] = [
	{ key: "draftHitRound1", label: "Draft hit rate, round 1", digits: 3 },
	{ key: "draftHitRound2to3", label: "Draft hit rate, rounds 2-3", digits: 3 },
	{ key: "draftHitRound4to7", label: "Draft hit rate, rounds 4-7", digits: 3 },
];

const after = (warmup: number, rows: readonly Row[]): MetricInfo[] =>
	rows.map((row) => ({ ...row, warmup }));

// The order of the printed table
export const METRICS: readonly MetricInfo[] = [
	...after(SETTLED_WARMUP, LEAGUE_ROWS),
	...after(COHORT_WARMUP, COHORT_ROWS),
	...after(SETTLED_WARMUP, DRAFT_ROWS),
];
