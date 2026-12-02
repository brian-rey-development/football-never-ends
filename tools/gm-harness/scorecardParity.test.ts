import { assert, describe, test } from "vitest";
import type {
	GameTuple,
	ScorecardData,
	StatTuple,
} from "../../src/test/harness/scorecardData.ts";
import { METRICS, leagueMetrics } from "./scorecardMetrics.ts";
import { buildNflScorecard } from "./scorecardNfl.ts";

type NflCsv = Parameters<typeof buildNflScorecard>[0];
import { toLeagueTables, type SimRun } from "./scorecardSim.ts";

// One small league written out twice, as the result file of a sim league and as the nflverse csv files, so the two readers are held to the same numbers

const TEAMS = [0, 1, 2, 3];
const FIRST = 2014;
const LAST = 2023;
const SEASONS = Array.from({ length: LAST - FIRST + 1 }, (_, i) => FIRST + i);
const ROUNDS = 17;
const GAMES_PER_SEASON = (ROUNDS * TEAMS.length) / 2;
const ROUND_PAIRS: [number, number][][] = [
	[
		[0, 1],
		[2, 3],
	],
	[
		[0, 2],
		[1, 3],
	],
	[
		[0, 3],
		[1, 2],
	],
];
const ENTRY_EVERY = 2;
const SEASONS_AS_BACKUP = 2;
const TOLERANCE = 1e-9;

type Played = {
	season: number;
	round: number;
	final: boolean;
	home: number;
	away: number;
	homePts: number;
	awayPts: number;
};

const roller = (seed: number) => {
	let state = seed;
	return (sides: number) => {
		state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
		return Math.floor((state / 2 ** 32) * sides);
	};
};

const ovrOf = (season: number, team: number) =>
	50 + ((season * 3 + team * 5) % 9);

const regularSeason = (season: number, roll: (sides: number) => number) =>
	Array.from({ length: ROUNDS }, (_, round) =>
		(ROUND_PAIRS[round % ROUND_PAIRS.length] ?? []).map(([a, b]): Played => {
			const [home, away] = round % 2 === 0 ? [a, b] : [b, a];
			return {
				season,
				round,
				final: false,
				home,
				away,
				homePts: 17 + roll(15) + ovrOf(season, home) - ovrOf(season, away),
				awayPts: 14 + roll(15),
			};
		}),
	).flat();

const recordOf = (games: readonly Played[], team: number) => {
	const own = games
		.filter((game) => game.home === team || game.away === team)
		.map((g) => (g.home === team ? 1 : -1) * (g.homePts - g.awayPts));
	return {
		won: own.filter((margin) => margin > 0).length,
		lost: own.filter((margin) => margin < 0).length,
		tied: own.filter((margin) => margin === 0).length,
	};
};

// The two teams with the most wins play the final, and the home team wins it every other season
const finalOf = (season: number, games: readonly Played[]): Played => {
	const [home = 0, away = 1] = TEAMS.toSorted(
		(a, b) => recordOf(games, b).won - recordOf(games, a).won,
	);
	const homeWins = season % 2 === 0;
	return {
		season,
		round: ROUNDS,
		final: true,
		home,
		away,
		homePts: homeWins ? 27 : 20,
		awayPts: homeWins ? 20 : 27,
	};
};

const playSeasons = () => {
	const roll = roller(3);
	return SEASONS.flatMap((season) => {
		const games = regularSeason(season, roll);
		return [...games, finalOf(season, games)];
	});
};

type Side = "offense" | "defense" | "none";
type Slot = { sim: string; nfl: string; side: Side };

const SLOTS: Slot[] = [
	{ sim: "QB", nfl: "QB", side: "offense" },
	{ sim: "WR", nfl: "WR", side: "offense" },
	{ sim: "OL", nfl: "T", side: "offense" },
	{ sim: "DL", nfl: "DE", side: "defense" },
	{ sim: "LB", nfl: "OLB", side: "defense" },
	{ sim: "S", nfl: "FS", side: "defense" },
	{ sim: "K", nfl: "K", side: "none" },
];

// round 0 is an undrafted player and seasons 0 a pick who never played
type Career = {
	pid: number;
	team: number;
	slot: number;
	entry: number;
	born: number;
	round: number;
	seasons: number;
};

const careersOf = (team: number, slot: number): Career[] => {
	const first = FIRST - 4 + ((team + slot) % ENTRY_EVERY);
	const entries = (LAST - first) / ENTRY_EVERY + 1;
	return Array.from({ length: Math.floor(entries) }, (_, i) => {
		const entry = first + i * ENTRY_EVERY;
		return {
			pid: entry * 100 + team * 10 + slot,
			team,
			slot,
			entry,
			born: entry - 21 - ((team + slot) % 4),
			round: (i + team * 3 + slot) % 8,
			seasons: (i + team * 2 + slot * 3) % 6,
		};
	});
};

const CAREERS = TEAMS.flatMap((team) =>
	SLOTS.flatMap((_, slot) => careersOf(team, slot)),
);

const slotOf = (career: Career): Slot =>
	SLOTS[career.slot] ?? { sim: "", nfl: "", side: "none" };

const playsIn = (career: Career, season: number) =>
	season >= FIRST &&
	season >= career.entry &&
	season < career.entry + career.seasons;

// A player backs up for two seasons, starting 9 or 4 games, and then starts every game
const startsIn = (career: Career, season: number) => {
	if (slotOf(career).side === "none") {
		return 0;
	}
	if (season - career.entry >= SEASONS_AS_BACKUP) {
		return ROUNDS;
	}
	return (career.entry + career.team + career.slot) % 3 === 0 ? 9 : 4;
};

const played = CAREERS.flatMap((career) =>
	SEASONS.filter((season) => playsIn(career, season)).map((season) => ({
		career,
		season,
		starts: startsIn(career, season),
	})),
);

type Volume = [
	att: number,
	cmp: number,
	passYds: number,
	passTd: number,
	carries: number,
	rushYds: number,
	recYds: number,
	sacks: number,
];

const passerVolume = (pid: number, season: number, starts: number): Volume => {
	const att = 30 * starts + 20 + (pid % 7);
	const carries = 6 * starts + (pid % 4);
	return [
		att,
		Math.round(att * (0.55 + 0.02 * (pid % 7))) + ((season + pid) % 5),
		att * (6 + (pid % 3)) + ((season * 37 + pid) % 200),
		starts + (pid % 5),
		carries,
		carries * 4 + ((season * 13 + pid) % 60),
		0,
		0,
	];
};

const volumeOf = (career: Career, season: number, starts: number) => {
	const { sim } = slotOf(career);
	const { pid } = career;
	if (sim === "QB") {
		return passerVolume(pid, season, starts);
	}
	if (sim === "WR") {
		const yards = 60 * starts + ((season * 29 + pid) % 100);
		return [0, 0, 0, 0, 0, 0, yards, 0] satisfies Volume;
	}
	if (sim === "DL") {
		return [0, 0, 0, 0, 0, 0, 0, (starts + pid + season) % 12] satisfies Volume;
	}
	return undefined;
};

const volumes = played.flatMap(({ career, season, starts }) => {
	const volume = volumeOf(career, season, starts);
	return volume ? [{ pid: career.pid, season, volume }] : [];
});

const toSimRun = (games: readonly Played[]): SimRun => {
	const scorecard: ScorecardData = {
		games: games.map((g): GameTuple => [
			g.season,
			g.final ? 1 : 0,
			g.home,
			g.away,
			g.homePts,
			g.awayPts,
			ovrOf(g.season, g.home),
			ovrOf(g.season, g.away),
		]),
		players: CAREERS.map((c) => [
			c.pid,
			c.born,
			c.entry - 1,
			c.round,
			slotOf(c).sim,
		]),
		playerSeasons: played.map(({ career, season, starts }) => [
			career.pid,
			season,
			slotOf(career).sim,
			ROUNDS,
			starts,
		]),
		statLines: volumes.map(({ pid, season, volume }): StatTuple => [
			pid,
			season,
			...volume,
		]),
	};
	return { seed: 1, teamSeasons: simTeamSeasons(games), scorecard };
};

const simTeamSeasons = (games: readonly Played[]) =>
	SEASONS.flatMap((season) => {
		const inSeason = games.filter((game) => game.season === season);
		const regular = inSeason.filter((game) => !game.final);
		const final = inSeason.find((game) => game.final);
		const champion =
			final && (final.homePts > final.awayPts ? final.home : final.away);
		return TEAMS.map((tid) => ({
			season,
			tid,
			...recordOf(regular, tid),
			madePlayoffs: final?.home === tid || final?.away === tid,
			wonTitle: champion === tid,
		}));
	});

const csv = (header: string, lines: readonly string[]) =>
	[header, ...lines].join("\n");

const gameId = (game: Played) => `${game.season}_${game.round}_${game.home}`;

const gamesCsv = (games: readonly Played[]) =>
	csv(
		"game_id,season,game_type,away_team,away_score,home_team,home_score,spread_line",
		games.map((g) =>
			[
				gameId(g),
				g.season,
				g.final ? "SB" : "REG",
				g.away,
				g.awayPts,
				g.home,
				g.homePts,
				ovrOf(g.season, g.home) - ovrOf(g.season, g.away),
			].join(","),
		),
	);

// A starter has most of the snaps of his side, and everybody else plays only on special teams
const snapLines = (game: Played) =>
	played
		.filter(
			({ career, season }) =>
				season === game.season &&
				(career.team === game.home || career.team === game.away),
		)
		.map(({ career, starts }) => {
			const { nfl, side } = slotOf(career);
			const share = game.round < starts ? 0.9 : 0;
			const offense = side === "offense" ? share : 0;
			const defense = side === "defense" ? share : 0;
			return `${gameId(game)},${game.season},REG,Player ${career.pid},${career.pid},${nfl},${career.team},${offense},${defense}`;
		});

const snapsCsv = (games: readonly Played[], season: number) =>
	csv(
		"game_id,season,game_type,player,pfr_player_id,position,team,offense_pct,defense_pct",
		games
			.filter((game) => game.season === season && !game.final)
			.flatMap(snapLines),
	);

const statsCsv = (season: number) =>
	csv(
		"player_id,season,attempts,completions,passing_yards,passing_tds,carries,rushing_yards,receiving_yards,def_sacks",
		volumes
			.filter((line) => line.season === season)
			.map(({ pid, volume }) => [pid, season, ...volume].join(",")),
	);

// The NFL drafts a player in the spring of his first season, the sim at the end of the season before it
const toNflCsv = (games: readonly Played[]): NflCsv => ({
	games: gamesCsv(games),
	players: csv(
		"gsis_id,pfr_id,birth_date,rookie_season",
		CAREERS.map((c) => `00-${c.pid},${c.pid},${c.born}-06-01,${c.entry}`),
	),
	draftPicks: csv(
		"season,round,pick,pfr_player_id,position",
		CAREERS.filter((c) => c.round > 0).map(
			(c, i) => `${c.entry},${c.round},${i + 1},${c.pid},${slotOf(c).nfl}`,
		),
	),
	snaps: SEASONS.map((season) => snapsCsv(games, season)),
	stats: SEASONS.map(statsCsv),
});

const same = (a: number, b: number) =>
	(Number.isNaN(a) && Number.isNaN(b)) || Math.abs(a - b) < TOLERANCE;

describe("one league through the sim reader and the NFL reader", () => {
	const games = playSeasons();
	const run = toSimRun(games);
	// The posted line of the sim is fitted on the rating gap, and with this fit it is the gap itself, which is what the csv gives as spread_line
	const sim = leagueMetrics(
		toLeagueTables(run, { intercept: 0, slope: 1 }, FIRST),
	);
	const nfl = buildNflScorecard(toNflCsv(games), GAMES_PER_SEASON).metrics;

	test("every row of the table is the same number on both sides", () => {
		const differing = METRICS.filter(({ key }) => {
			const [s, n] = [sim[key], nfl[key]];
			return (
				!s ||
				!n ||
				!same(s.value, n.value) ||
				!same(s.se, n.se) ||
				!same(s.df, n.df) ||
				s.n !== n.n
			);
		}).map(({ key }) => `${key} ${sim[key]?.value} ${nfl[key]?.value}`);
		assert.deepEqual(differing, []);
	});

	test("the league gives a number for the age, career, draft and line rows", () => {
		const measured = [
			"starterAgeQB",
			"starterAgeF7",
			"starterAgeDB",
			"careerSeasonsQB",
			"careerSeasonsF7",
			"draftHitRound1",
			"draftHitRound2to3",
			"draftHitRound4to7",
			"stabilityCmpPct",
			"stabilityYdsPerCarry",
			"expectedMarginSd",
			"residualMarginSd",
			"postedExpectedMarginSd",
			"teamStrengthSd",
			"championsPer10",
			"playoffTurnover",
		];
		for (const key of measured) {
			assert.isTrue(Number.isFinite(nfl[key]?.value), key);
		}
	});

	test("the draft rows see hits and misses, and the careers end", () => {
		const hitRate = nfl.draftHitRound4to7?.value ?? 0;
		assert.isAbove(hitRate, 0);
		assert.isBelow(hitRate, 1);
		assert.isAbove(nfl.careerSeasonsF7?.value ?? 0, 1);
		assert.isAbove(nfl.starterAgeQB?.value ?? 0, 21);
	});
});
