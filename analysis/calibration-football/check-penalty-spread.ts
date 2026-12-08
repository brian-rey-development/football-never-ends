// Measures how far NFL teams differ in how often they are flagged, net of luck, and how much of that goes with the head coach, which sizes PENALTY_SPREAD_PER_SD in src/worker/core/executive/coach/effects.ts. A team's rate is its flags over the plays it was on the field for, relative to the league rate of its season.
// Run with `node analysis/calibration-football/check-penalty-spread.ts`. It downloads the seasons it lacks into .cache/.
import { mean, sampleSd, sum } from "@fne/kernel";
import { ensureDownloaded, readNflRows } from "./nflCache.ts";
import { REGULAR_SEASON } from "./nflRows.ts";
import type { RowReader } from "./rowReader.ts";
import { pearson } from "./stats.ts";

const FIRST_SEASON = 2015;
const SEASON_COUNT = 11;
const SEASONS = Array.from(
	{ length: SEASON_COUNT },
	(_, i) => FIRST_SEASON + i,
);
const PLAY_TYPES = new Set([
	"pass",
	"run",
	"punt",
	"field_goal",
	"kickoff",
	"extra_point",
	"qb_kneel",
	"qb_spike",
	"no_play",
]);
const COLUMNS = [
	"season_type",
	"game_id",
	"week",
	"posteam",
	"defteam",
	"play_type",
	"timeout",
	"penalty",
	"penalty_team",
	"home_team",
	"away_team",
	"home_coach",
	"away_coach",
] as const;
const BOOTSTRAP_DRAWS = 4000;
const BOOTSTRAP_TAIL = 0.05;
const LEHMER_MULTIPLIER = 48_271;
const LEHMER_MODULUS = 2_147_483_647;
const DECIMALS = 3;

type Row = RowReader<(typeof COLUMNS)[number]>;
type Game = { week: number; flags: number; plays: number };
type TeamSeason = {
	season: number;
	team: string;
	coach: string;
	games: Map<string, Game>;
};
type League = Map<string, TeamSeason>;

const teamOf = (league: League, season: number, team: string, row: Row) => {
	const key = `${season} ${team}`;
	let found = league.get(key);
	if (!found) {
		const side = team === row.text("home_team") ? "home" : "away";
		const coach = row.text(`${side}_coach`);
		found = { season, team, coach, games: new Map() };
		league.set(key, found);
	}
	return found;
};

const gameOf = (league: League, season: number, team: string, row: Row) => {
	const { games } = teamOf(league, season, team, row);
	const id = row.text("game_id");
	let game = games.get(id);
	if (!game) {
		game = { week: row.number("week") ?? 0, flags: 0, plays: 0 };
		games.set(id, game);
	}
	return game;
};

// A timeout row is not a play unless a flag came with it
const countPlay = (league: League, season: number, row: Row) => {
	const sides = [row.id("posteam"), row.id("defteam")];
	const idle = row.flag("timeout") && !row.flag("penalty");
	if (!PLAY_TYPES.has(row.text("play_type")) || idle) {
		return;
	}
	if (sides.every((team) => team !== undefined)) {
		for (const team of sides) {
			gameOf(league, season, team!, row).plays += 1;
		}
	}
};

const countFlag = (league: League, season: number, row: Row) => {
	const team = row.id("penalty_team");
	if (!row.flag("penalty") || team === undefined) {
		return;
	}
	if (team !== row.text("home_team") && team !== row.text("away_team")) {
		throw new Error(`Unknown penalized team ${team}`);
	}
	gameOf(league, season, team, row).flags += 1;
};

const readSeason = async (league: League, season: number) => {
	const path = await ensureDownloaded(season);
	for await (const row of readNflRows(path, COLUMNS)) {
		if (row.text("season_type") === REGULAR_SEASON) {
			countPlay(league, season, row);
			countFlag(league, season, row);
		}
	}
};

const gamesOf = (t: TeamSeason) =>
	[...t.games.values()].toSorted((a, b) => a.week - b.week);

const rate = (games: readonly Game[]) =>
	sum(games.map((g) => g.flags)) / sum(games.map((g) => g.plays));

const leagueRates = (teams: readonly TeamSeason[]) =>
	new Map(
		SEASONS.map((season) => [
			season,
			rate(teams.filter((t) => t.season === season).flatMap(gamesOf)),
		]),
	);

type Rated = TeamSeason & {
	relative: number;
	noise: number;
	halves: [number, number];
};

// Delta-method variance of a ratio estimator from game to game, which counts clustering inside games and not only Poisson luck
const gameNoise = (games: readonly Game[], leagueRate: number) => {
	const r = rate(games);
	const n = games.length;
	const residual =
		sum(games.map((g) => (g.flags - r * g.plays) ** 2)) / (n - 1);
	return (n * residual) / sum(games.map((g) => g.plays)) ** 2 / leagueRate ** 2;
};

const ratedOf = (t: TeamSeason, leagueRate: number): Rated => {
	const games = gamesOf(t);
	const relative = (some: readonly Game[]) => rate(some) / leagueRate - 1;
	const half = (parity: number) =>
		relative(games.filter((_, i) => i % 2 === parity));
	return {
		...t,
		relative: relative(games),
		noise: gameNoise(games, leagueRate),
		halves: [half(0), half(1)],
	};
};

// The spread inside each season, with the luck of that many games taken out
const netSpread = (teams: readonly Rated[]) => {
	const variances = SEASONS.flatMap((season) => {
		const values = teams
			.filter((t) => t.season === season)
			.map((t) => t.relative);
		return values.length > 1 ? [sampleSd(values)! ** 2] : [];
	});
	const noise = mean(teams.map((t) => t.noise))!;
	return Math.sqrt(Math.max(0, mean(variances)! - noise));
};

// Franchises are resampled whole, since one franchise's seasons are not independent
const bootstrap = (teams: readonly Rated[]) => {
	let state = 1;
	const random = () => {
		state = (state * LEHMER_MULTIPLIER) % LEHMER_MODULUS;
		return state / LEHMER_MODULUS;
	};
	const franchises = [...Map.groupBy(teams, (t) => t.team).values()];
	const draw = () =>
		franchises.flatMap(
			() => franchises[Math.floor(random() * franchises.length)]!,
		);
	return Array.from({ length: BOOTSTRAP_DRAWS }, () =>
		netSpread(draw()),
	).toSorted((a, b) => a - b);
};

type Pair = { a: number; b: number; sameCoach: boolean };

const pairsOf = (teams: readonly Rated[]): Pair[] => {
	const byKey = new Map(teams.map((t) => [`${t.season} ${t.team}`, t]));
	return teams.flatMap((t) => {
		const next = byKey.get(`${t.season + 1} ${t.team}`);
		return next
			? [{ a: t.relative, b: next.relative, sameCoach: t.coach === next.coach }]
			: [];
	});
};

const persistentSd = (pairs: readonly Pair[]) =>
	Math.sqrt(Math.max(0, mean(pairs.map((p) => p.a * p.b))!));

// The part of the same-coach spread that a new head coach does not keep, taken in variance
const reportCoachShare = (pairs: readonly Pair[]) => {
	const same = persistentSd(pairs.filter((p) => p.sameCoach));
	const changed = persistentSd(pairs.filter((p) => !p.sameCoach));
	const gone = Math.sqrt(Math.max(0, same ** 2 - changed ** 2));
	console.log(`Goes away with a new head coach: ${gone.toFixed(DECIMALS)}`);
};

const reportPairs = (label: string, pairs: readonly Pair[]) => {
	const r = pearson(
		pairs.map((p) => p.a),
		pairs.map((p) => p.b),
	);
	console.log(
		`Year to year, ${label}: ${pairs.length} pairs, r ${r?.toFixed(DECIMALS)}, persistent sd ${persistentSd(pairs).toFixed(DECIMALS)}`,
	);
};

const reportSpread = (teams: readonly Rated[]) => {
	const sorted = bootstrap(teams);
	const at = (share: number) =>
		sorted[Math.round(share * sorted.length)]!.toFixed(DECIMALS);
	console.log(
		`Spread of ${teams.length} team seasons net of luck: ${netSpread(teams).toFixed(DECIMALS)} (bootstrap 90% ${at(BOOTSTRAP_TAIL)} to ${at(1 - BOOTSTRAP_TAIL)})`,
	);
	const halves = pearson(
		teams.map((t) => t.halves[0]),
		teams.map((t) => t.halves[1]),
	);
	console.log(`Split half r: ${halves?.toFixed(DECIMALS)}`);
};

const league: League = new Map();
for (const season of SEASONS) {
	await readSeason(league, season);
}
const rates = leagueRates([...league.values()]);
const teams = [...league.values()].map((t) => ratedOf(t, rates.get(t.season)!));
reportSpread(teams);
const pairs = pairsOf(teams);
reportPairs("all", pairs);
reportPairs(
	"same head coach",
	pairs.filter((p) => p.sameCoach),
);
reportPairs(
	"new head coach",
	pairs.filter((p) => !p.sameCoach),
);
reportCoachShare(pairs);
