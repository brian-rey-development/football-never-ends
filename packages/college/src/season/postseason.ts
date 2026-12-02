import type {
	CollegePostGame,
	CollegePostseason,
	CollegeTeam,
} from "../types.ts";
import { rateTeams } from "./ranking.ts";
import { REGULAR_WEEKS, type ScheduledGame } from "../schedule/schedule.ts";
import { buildStandings, divisionOrder, type PlayedGame } from "./standings.ts";

export const TITLE_WEEK = REGULAR_WEEKS + 1;
export const FIRST_ROUND_WEEK = TITLE_WEEK + 1;
const QUARTER_WEEK = FIRST_ROUND_WEEK + 1;
const SEMI_WEEK = QUARTER_WEEK + 1;
export const SEASON_WEEKS = SEMI_WEEK + 1;
export const PLAYOFF_WEEKS = [
	FIRST_ROUND_WEEK,
	QUARTER_WEEK,
	SEMI_WEEK,
	SEASON_WEEKS,
];

const BOWL_WINS = 6;
const FULL_FIELD = 12;
const SMALL_FIELD = 4;
const PAIR_FIELD = 2;
// A world too small for twelve playoff teams plays two semifinals and a final
const FULL_FIELD_TEAMS = 24;
const AUTO_BIDS: Record<number, number> = { [FULL_FIELD]: 5, [SMALL_FIELD]: 1 };
// Seeds by position in the field. The first round winner of each pair meets the resting seed beside it, and the bracket is fixed from then on.
const FIRST_ROUND: [number, number][] = [
	[4, 11],
	[5, 10],
	[6, 9],
	[7, 8],
];
const RESTING = [3, 2, 1, 0];
const SEMI_PAIRS: [number, number][] = [
	[3, 0],
	[2, 1],
];
export const BOWL_LABEL = "Bowl";
const ROUND_LABEL: Record<number, string> = {
	[FIRST_ROUND_WEEK]: "Playoff First Round",
	[QUARTER_WEEK]: "Playoff Quarterfinal",
	[SEMI_WEEK]: "Playoff Semifinal",
	[SEASON_WEEKS]: "National Championship",
};

type Pair = [number, number];

const through = (games: PlayedGame[], week: number) =>
	games.filter((game) => game.week <= week);

const winnerOf = (game: PlayedGame) =>
	game.score[0] > game.score[1] ? game.home : game.away;

const byRating = (rating: Map<number, number>) => (a: number, b: number) =>
	rating.get(b)! - rating.get(a)! || a - b;

const conferences = (teams: CollegeTeam[]) =>
	new Map(teams.map((team) => [team.ctid, team.conference]));

const titleLabel = (conference: string) => `${conference} Championship`;

// The winner of every division, by conference
const divisionWinners = (teams: CollegeTeam[], regular: PlayedGame[]) => {
	const order = divisionOrder(teams, buildStandings(teams, regular), regular);
	const conferenceOf = conferences(teams);
	const winners = new Map<string, number[]>();
	for (const [first] of order.values()) {
		const conference = conferenceOf.get(first!)!;
		winners.set(conference, [...(winners.get(conference) ?? []), first!]);
	}
	return winners;
};

const titleGames = (
	teams: CollegeTeam[],
	played: PlayedGame[],
): ScheduledGame[] => {
	const regular = through(played, REGULAR_WEEKS);
	const best = byRating(rateTeams(teams, regular));
	return [...divisionWinners(teams, regular)]
		.filter(([, winners]) => winners.length >= PAIR_FIELD)
		.map(([conference, winners]) => {
			const [home, away] = [...winners].sort(best);
			return {
				week: TITLE_WEEK,
				home: home!,
				away: away!,
				conference: false,
				neutral: true,
				label: titleLabel(conference),
			};
		});
};

// The winner of a conference's title game, or its best division winner when it has no title game or has not played it yet
export const conferenceChampions = (
	teams: CollegeTeam[],
	played: PlayedGame[],
) => {
	const regular = through(played, REGULAR_WEEKS);
	const best = byRating(rateTeams(teams, regular));
	const conferenceOf = conferences(teams);
	const titled = new Map(
		played
			.filter((game) => game.week === TITLE_WEEK)
			.map((game) => [conferenceOf.get(game.home)!, winnerOf(game)]),
	);
	return [...divisionWinners(teams, regular)].map(
		([conference, winners]) =>
			titled.get(conference) ?? [...winners].sort(best)[0]!,
	);
};

const fieldSize = (teamCount: number) => {
	if (teamCount >= FULL_FIELD_TEAMS) {
		return FULL_FIELD;
	}
	return teamCount >= SMALL_FIELD ? SMALL_FIELD : PAIR_FIELD;
};

// Seeded by the ranking after the title games, with a place kept for the best conference champions. Later results never change it.
export const playoffField = (
	teams: CollegeTeam[],
	played: PlayedGame[],
): number[] => {
	const games = through(played, TITLE_WEEK);
	const order = teams
		.map((team) => team.ctid)
		.sort(byRating(rateTeams(teams, games)));
	const size = Math.min(fieldSize(teams.length), teams.length);
	const champs = new Set(conferenceChampions(teams, games));
	const bids = order
		.filter((ctid) => champs.has(ctid))
		.slice(0, AUTO_BIDS[size] ?? 0);
	const others = order.filter((ctid) => !bids.includes(ctid));
	const field = new Set([...bids, ...others.slice(0, size - bids.length)]);
	return order.filter((ctid) => field.has(ctid));
};

const winnersOf = (pairs: Pair[], played: PlayedGame[], week: number) =>
	pairs.flatMap((pair) => {
		const game = played.find(
			(g) => g.week === week && pair.includes(g.home) && pair.includes(g.away),
		);
		return game ? [winnerOf(game)] : [];
	});

const firstRound = (field: number[]): Pair[] =>
	FIRST_ROUND.map(([a, b]) => [field[a]!, field[b]!]);

const quarters = (field: number[], played: PlayedGame[]): Pair[] => {
	const pairs = firstRound(field);
	const winners = winnersOf(pairs, played, FIRST_ROUND_WEEK);
	return winners.length < pairs.length
		? []
		: winners.map((ctid, i) => [field[RESTING[i]!]!, ctid]);
};

const semis = (field: number[], played: PlayedGame[]): Pair[] => {
	const full = field.length === FULL_FIELD;
	const alive = full
		? winnersOf(quarters(field, played), played, QUARTER_WEEK)
		: field;
	return alive.length < SMALL_FIELD
		? []
		: SEMI_PAIRS.map(([a, b]) => [alive[a]!, alive[b]!]);
};

const final = (field: number[], played: PlayedGame[]): Pair[] => {
	if (field.length === PAIR_FIELD) {
		return [[field[0]!, field[1]!]];
	}
	const winners = winnersOf(semis(field, played), played, SEMI_WEEK);
	return winners.length < PAIR_FIELD ? [] : [[winners[0]!, winners[1]!]];
};

const roundPairs = (week: number, field: number[], played: PlayedGame[]) => {
	const full = field.length === FULL_FIELD;
	if (week === FIRST_ROUND_WEEK) {
		return full ? firstRound(field) : [];
	}
	if (week === QUARTER_WEEK) {
		return full ? quarters(field, played) : [];
	}
	if (week === SEMI_WEEK) {
		return field.length >= SMALL_FIELD ? semis(field, played) : [];
	}
	return field.length >= PAIR_FIELD ? final(field, played) : [];
};

// The first round is played at the better seed, and every later game on neutral ground with the better seed listed as home
const playoffGame = (week: number, pair: Pair, field: number[]) => {
	const [home, away] = [...pair].sort(
		(a, b) => field.indexOf(a) - field.indexOf(b),
	);
	return {
		week,
		home: home!,
		away: away!,
		conference: false,
		neutral: week !== FIRST_ROUND_WEEK,
		label: ROUND_LABEL[week]!,
	};
};

// The best team left meets the next best from another conference, when there is one
const pairUp = (ordered: number[], conferenceOf: Map<number, string>) => {
	const left = [...ordered];
	const pairs: Pair[] = [];
	while (left.length >= PAIR_FIELD) {
		const first = left.shift()!;
		const other = left.findIndex(
			(ctid) => conferenceOf.get(ctid) !== conferenceOf.get(first),
		);
		const [second] = left.splice(Math.max(other, 0), 1);
		pairs.push([first, second!]);
	}
	return pairs;
};

const bowlGames = (
	teams: CollegeTeam[],
	played: PlayedGame[],
	field: number[],
): ScheduledGame[] => {
	const games = through(played, TITLE_WEEK);
	const eligible = buildStandings(teams, games)
		.filter((row) => row.won >= BOWL_WINS && !field.includes(row.ctid))
		.map((row) => row.ctid)
		.sort(byRating(rateTeams(teams, games)));
	return pairUp(eligible, conferences(teams)).map(([home, away]) => ({
		week: FIRST_ROUND_WEEK,
		home,
		away,
		conference: false,
		neutral: true,
		label: BOWL_LABEL,
	}));
};

// The games of a postseason week, from the results so far. Nothing is drawn, so the same results always give the same games.
export const postseasonGames = (
	week: number,
	teams: CollegeTeam[],
	played: PlayedGame[],
): ScheduledGame[] => {
	if (week === TITLE_WEEK) {
		return titleGames(teams, played);
	}
	if (week < TITLE_WEEK || week > SEASON_WEEKS) {
		return [];
	}
	const field = playoffField(teams, played);
	const playoff = roundPairs(week, field, played).map((pair) =>
		playoffGame(week, pair, field),
	);
	return week === FIRST_ROUND_WEEK
		? [...playoff, ...bowlGames(teams, played, field)]
		: playoff;
};

const isBowl = (game: PlayedGame, field: number[]) =>
	game.week === FIRST_ROUND_WEEK &&
	!(field.includes(game.home) && field.includes(game.away));

const labelOf = (game: PlayedGame, field: number[], conference: string) => {
	if (game.week === TITLE_WEEK) {
		return titleLabel(conference);
	}
	return isBowl(game, field) ? BOWL_LABEL : ROUND_LABEL[game.week]!;
};

const lastWeek = (played: PlayedGame[]) =>
	played.reduce((week, game) => Math.max(week, game.week), 0);

// What a page shows of the postseason once `throughWeek` has been played. Only played games are listed. A caller that already has the playoff field passes it, since the field is fixed once the title games are played.
export const buildPostseason = (
	teams: CollegeTeam[],
	played: PlayedGame[],
	throughWeek = lastWeek(played),
	known?: number[],
): CollegePostseason => {
	const seeds =
		known ?? (throughWeek >= TITLE_WEEK ? playoffField(teams, played) : []);
	const conferenceOf = conferences(teams);
	const post = (game: PlayedGame): CollegePostGame => ({
		week: game.week,
		home: game.home,
		away: game.away,
		neutral: game.week !== FIRST_ROUND_WEEK || isBowl(game, seeds),
		label: labelOf(game, seeds, conferenceOf.get(game.home)!),
		score: game.score,
	});
	const inWeek = (week: number) => played.filter((g) => g.week === week);
	const playoff = (week: number) =>
		inWeek(week).filter((game) => !isBowl(game, seeds));
	const [decider] = inWeek(SEASON_WEEKS);
	return {
		titleGames: inWeek(TITLE_WEEK).map(post),
		bowls: inWeek(FIRST_ROUND_WEEK)
			.filter((game) => isBowl(game, seeds))
			.map(post),
		playoff: {
			seeds,
			rounds: PLAYOFF_WEEKS.map((week) => playoff(week).map(post)).filter(
				(round) => round.length > 0,
			),
		},
		champion: decider && winnerOf(decider),
	};
};
