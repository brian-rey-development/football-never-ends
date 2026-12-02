import { mean } from "@fne/kernel";
import type { CollegeRanking, CollegeTeam } from "../types.ts";
import type { PlayedGame } from "./standings.ts";

// Points a team is expected to gain from playing at home, taken out of a result before it is rated
const HOME_EDGE = 2.5;
// A win is worth this many points on top of the margin, so an unbeaten team is not passed by a beaten one that ran up scores
const WIN_BONUS = 7;
const MARGIN_CAP = 24;
// Before results exist a team is rated by its prestige, as if it had played this many games at that level
const PRIOR_GAMES = 3;
const POINTS_PER_PRESTIGE = 0.3;
const SWEEPS = 60;
export const RANKED = 25;

type Outcome = { opponent: number; value: number };

const capped = (margin: number) =>
	Math.sign(margin) * Math.min(Math.abs(margin) + WIN_BONUS, MARGIN_CAP);

const outcomesOf = (game: PlayedGame): [number, Outcome][] => {
	const edge = game.neutral ? 0 : HOME_EDGE;
	const value = capped(game.score[0] - game.score[1]) - edge;
	return [
		[game.home, { opponent: game.away, value }],
		[game.away, { opponent: game.home, value: -value }],
	];
};

const inOrder = (games: PlayedGame[]) =>
	[...games].sort(
		(a, b) => a.week - b.week || a.home - b.home || a.away - b.away,
	);

const outcomesByTeam = (games: PlayedGame[]) => {
	const byTeam = new Map<number, Outcome[]>();
	for (const [ctid, outcome] of inOrder(games).flatMap(outcomesOf)) {
		const played = byTeam.get(ctid);
		if (played) {
			played.push(outcome);
		} else {
			byTeam.set(ctid, [outcome]);
		}
	}
	return byTeam;
};

const priors = (teams: CollegeTeam[]) => {
	const center = mean(teams.map((team) => team.prestige)) ?? Number.NaN;
	return new Map(
		teams.map((team) => [
			team.ctid,
			(team.prestige - center) * POINTS_PER_PRESTIGE,
		]),
	);
};

type Schedule = { opponents: Int32Array; values: Float64Array };

// Opponents as places in the sweep order, so a sweep reads arrays and no map
const scheduleOf = (
	played: Outcome[],
	place: ReadonlyMap<number, number>,
): Schedule => ({
	opponents: Int32Array.from(played, (o) => place.get(o.opponent)!),
	values: Float64Array.from(played, (o) => o.value),
});

const sweepOnce = (
	rating: Float64Array,
	start: Float64Array,
	schedules: Schedule[],
) => {
	for (let i = 0; i < schedules.length; i++) {
		const { opponents, values } = schedules[i]!;
		let sum = start[i]!;
		for (let j = 0; j < opponents.length; j++) {
			sum = sum + rating[opponents[j]!]! + values[j]!;
		}
		rating[i] = sum / (PRIOR_GAMES + opponents.length);
	}
};

// Least squares over capped results with the prestige prior, solved by sweeping the teams in order of number. The prior makes the solution unique. The sums run in the same order as they did over a map, so the ratings are the same to the last digit.
export const rateTeams = (
	teams: CollegeTeam[],
	games: PlayedGame[],
): Map<number, number> => {
	const prior = priors(teams);
	const outcomes = outcomesByTeam(games);
	const ctids = teams.map((team) => team.ctid).sort((a, b) => a - b);
	const place = new Map(ctids.map((ctid, i) => [ctid, i]));
	const rating = Float64Array.from(ctids, (ctid) => prior.get(ctid)!);
	const start = rating.map((value) => PRIOR_GAMES * value);
	const schedules = ctids.map((ctid) =>
		scheduleOf(outcomes.get(ctid) ?? [], place),
	);
	for (let sweep = 0; sweep < SWEEPS; sweep++) {
		sweepOnce(rating, start, schedules);
	}
	return new Map(
		teams.map((team) => [team.ctid, rating[place.get(team.ctid)!]!]),
	);
};

export const rankTeams = (
	teams: CollegeTeam[],
	games: PlayedGame[],
	week: number,
	count = RANKED,
): CollegeRanking => {
	const rating = rateTeams(teams, games);
	const ranked = [...rating]
		.map(([ctid, value]) => ({ ctid, rating: value }))
		.sort((a, b) => b.rating - a.rating || a.ctid - b.ctid);
	return { week, teams: ranked.slice(0, count) };
};

// A ranking by rating can leave the team that won the title behind one it beat, which no final ranking does
export const crownChampion = (
	ranking: CollegeRanking,
	champion: number | undefined,
): CollegeRanking => {
	const place = ranking.teams.findIndex((team) => team.ctid === champion);
	if (place <= 0) {
		return ranking;
	}
	const others = ranking.teams.filter((team) => team.ctid !== champion);
	return { ...ranking, teams: [ranking.teams[place]!, ...others] };
};
