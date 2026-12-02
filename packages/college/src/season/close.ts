import { meanOr, populationSd, last } from "@fne/kernel";
import type { PlayerRatings } from "@fne/football";
import { buildAwards } from "../awards/awards.ts";
import {
	scheduleFactor,
	strengthOfSchedule,
	teamSums,
	usageShare,
} from "../stats/context.ts";
import {
	type Person,
	productionScore,
	type TeamTotals,
	teamTotalsOf,
} from "../stats/production.ts";
import { toPerson, type PersonSource } from "../stats/person.ts";
import { type Candidate, surprises } from "../stats/surprise.ts";
import type {
	CollegeAward,
	CollegeCareer,
	CollegePlayer,
	CollegeSeason,
	CollegeSeasonInjury,
	CollegeSeasonRow,
	CollegeStanding,
	CollegeTeam,
	CollegeTeamSeason,
} from "../types.ts";
import { rateTeams } from "./ranking.ts";
import { type LoggedInjury, type SeasonSim } from "./seasonTypes.ts";
import { playedGames } from "./seasonState.ts";
import { conferenceChampions } from "./postseason.ts";
import { buildStandings } from "./standings.ts";

// A row of the injury list a player carries into the pro league
export type CareerInjury = {
	season: number;
	games: number;
	type: string;
	ovrDrop?: number;
	potDrop?: number;
	severity?: "minor" | "moderate" | "significant";
};

// What closing a season reads of a player
export type ClosePlayer = CollegePlayer &
	PersonSource & { injuries: CareerInjury[] };

// What closing a season reads of the world it played in
export type CloseState = {
	season: number;
	teams: CollegeTeam[];
	players: ClosePlayer[];
	sim: SeasonSim;
};

// The rating of a row after its ratings changed, which is the pro league's
export type RateRow = Pick<ClosePlayer, "born" | "pos" | "ratings">;
export type RateRatings = (row: RateRow) => void;

// What the close changes on a player: a new ratings row after a lasting loss, and the fields it sets
export type ClosePatch = {
	appendRatings?: PlayerRatings;
	set: { collegeCareer: CollegeCareer; injuries?: CareerInjury[] };
};

export type SeasonClose = {
	awards: CollegeAward[];
	players: { pid: number; patch: ClosePatch }[];
	teams: CollegeTeam[];
};

type Totals = Record<string, number>;

// What closing needs to know about the season, worked out once
type Facts = {
	season: number;
	totals: Map<number, Totals>;
	people: Map<number, Person>;
	injuries: Map<number, LoggedInjury[]>;
	awards: CollegeAward[];
	awardsByPid: Map<number, CollegeAward[]>;
	standings: Map<number, CollegeStanding>;
	teamStats: Map<number, TeamTotals>;
	sums: Map<number, Totals>;
	sos: Map<number, number>;
	sosMean: number;
	sosSd: number;
	// Every program, the national champion first and the rest by rating
	order: number[];
	conferenceChampions: Set<number>;
	// His production against what his overall predicts, by player, fitted over the whole season
	surprises: Map<number, number>;
};

type Closing = Omit<Facts, "surprises">;

const MAX_LEVEL = 100;
const MID_LEVEL = MAX_LEVEL / 2;

const groupBy = <T>(items: T[], keyOf: (item: T) => number) => {
	const groups = new Map<number, T[]>();
	for (const item of items) {
		groups.set(keyOf(item), [...(groups.get(keyOf(item)) ?? []), item]);
	}
	return groups;
};

const spread = (values: number[]) => ({
	mean: meanOr(values, 0),
	sd: populationSd(values) ?? 0,
});

const finalOrder = (rating: Map<number, number>, champion?: number) =>
	[...rating.keys()].sort(
		(a, b) =>
			Number(b === champion) - Number(a === champion) ||
			rating.get(b)! - rating.get(a)! ||
			a - b,
	);

const scheduleFacts = (state: CloseState, doc: CollegeSeason) => {
	const { teams } = state;
	const played = playedGames(state.sim.weeks);
	const rating = rateTeams(teams, played);
	const sos = strengthOfSchedule(played, rating);
	const { mean, sd } = spread([...sos.values()]);
	return {
		sos,
		sosMean: mean,
		sosSd: sd,
		order: finalOrder(rating, doc.postseason?.champion),
		conferenceChampions: new Set(conferenceChampions(teams, played)),
		standings: doc.standings ?? buildStandings(teams, played),
	};
};

const peopleFacts = (
	state: CloseState,
	doc: CollegeSeason,
	standings: CollegeStanding[],
) => {
	const { sim } = state;
	const people = state.players.map(toPerson);
	const ranking = doc.rankings?.at(-1) ?? { week: 0, teams: [] };
	const { teams } = state;
	const { totals } = sim;
	const awards =
		doc.awards ?? buildAwards({ people, totals, teams, standings, ranking });
	return {
		people: new Map(people.map((person) => [person.pid, person])),
		awards,
		awardsByPid: Map.groupBy(awards, (award) => award.pid),
		teamStats: teamTotalsOf(people, totals, standings),
		sums: teamSums(new Map(people.map((p) => [p.pid, p.ctid])), totals),
	};
};

const production = (person: Person, totals: Totals, facts: Closing) => {
	const { ctid, pos } = person;
	const team = facts.teamStats.get(ctid)!;
	const sos = facts.sos.get(ctid) ?? 0;
	const factor = scheduleFactor(sos, facts.sosMean, facts.sosSd);
	return {
		sos,
		share: usageShare(pos, totals, facts.sums.get(ctid) ?? {}, team.games),
		adjusted: productionScore(pos, totals, team) * factor,
	};
};

const candidateOf = (p: ClosePlayer, facts: Closing): Candidate => {
	const person = facts.people.get(p.pid)!;
	const { share, adjusted } = production(
		person,
		facts.totals.get(p.pid)!,
		facts,
	);
	return {
		pid: p.pid,
		pos: person.pos,
		ovr: last(p.ratings).ovr,
		share,
		adjusted,
	};
};

const surprisesOf = (players: ClosePlayer[], facts: Closing) =>
	surprises(
		players
			.filter((p) => facts.totals.has(p.pid))
			.map((p) => candidateOf(p, facts)),
	);

const factsOf = (doc: CollegeSeason, state: CloseState): Facts => {
	const schedule = scheduleFacts(state, doc);
	const closing: Closing = {
		season: state.season,
		totals: state.sim.totals,
		injuries: groupBy(state.sim.injuries, (injury) => injury.pid),
		...schedule,
		...peopleFacts(state, doc, schedule.standings),
		standings: new Map(schedule.standings.map((row) => [row.ctid, row])),
	};
	return { ...closing, surprises: surprisesOf(state.players, closing) };
};

type Ratings = PlayerRatings;

// A loss can only lower what a player may become, as in the pro game
const capPotential = (next: Ratings, before: Ratings) => {
	next.pot = Math.min(next.pot, before.pot);
	for (const [pos, pot] of Object.entries(before.pots ?? {})) {
		const mine = next.pots as Record<string, number>;
		mine[pos] = Math.min(mine[pos] ?? pot, pot);
	}
};

const afterLoss = (
	p: ClosePlayer,
	row: Ratings,
	loss: Record<string, number>,
	rate: RateRatings,
) => {
	const next = structuredClone(row);
	const values = next as Record<string, number>;
	for (const [key, points] of Object.entries(loss)) {
		values[key] = Math.max(0, values[key]! - points);
	}
	const [first = next, ...rest] = [...p.ratings.slice(0, -1), next];
	rate({ ...p, ratings: [first, ...rest] });
	capPotential(next, row);
	return next;
};

type Hurt = { row: Ratings; injuries: CollegeSeasonInjury[] };

const hurtBy = (
	p: ClosePlayer,
	hurt: Hurt,
	injury: LoggedInjury,
	rate: RateRatings,
): Hurt => {
	const { week, type, gamesRemaining: games } = injury;
	if (!injury.ratingLoss) {
		return { ...hurt, injuries: [...hurt.injuries, { week, type, games }] };
	}
	const row = afterLoss(p, hurt.row, injury.ratingLoss, rate);
	const drops = {
		ovrDrop: hurt.row.ovr - row.ovr,
		potDrop: hurt.row.pot - row.pot,
	};
	return { row, injuries: [...hurt.injuries, { week, type, games, ...drops }] };
};

const seasonRow = (
	p: ClosePlayer,
	person: Person,
	facts: Facts,
	injuries: CollegeSeasonInjury[],
): CollegeSeasonRow => {
	const totals = facts.totals.get(p.pid) ?? {};
	const { sos, share, adjusted } = production(person, totals, facts);
	return {
		season: facts.season,
		ctid: person.ctid,
		gp: totals.gp ?? 0,
		gs: totals.gs ?? 0,
		stats: totals,
		age: facts.season - p.born.year,
		sos,
		share,
		adjusted,
		surprise: facts.surprises.get(p.pid) ?? 0,
		injuries,
	};
};

// An all-conference team is named after its conference on a player's own record
const careerAward = (award: CollegeAward, season: number) => ({
	season,
	type: award.conference ? `All-${award.conference} First Team` : award.type,
});

const careerAfter = (p: ClosePlayer, facts: Facts, hurt: Hurt) => {
	const career = p.collegeCareer!;
	const row = seasonRow(p, facts.people.get(p.pid)!, facts, hurt.injuries);
	const won = facts.awardsByPid.get(p.pid) ?? [];
	return {
		...career,
		seasons: [...career.seasons, row],
		awards: [...career.awards, ...won.map((a) => careerAward(a, row.season))],
	};
};

// The injury list is what the pro game reads as a player's medical history, so college injuries arrive at the draft on it
const listed = (p: ClosePlayer, facts: Facts, hurt: Hurt) => {
	if (hurt.injuries.length === 0) {
		return {};
	}
	const mine = hurt.injuries.map(({ week: _, ...injury }) => ({
		season: facts.season,
		...injury,
	}));
	return { injuries: [...p.injuries, ...mine] };
};

const closedPatch = (
	p: ClosePlayer,
	facts: Facts,
	rate: RateRatings,
): ClosePatch | undefined => {
	const logged = facts.injuries.get(p.pid) ?? [];
	if (!facts.totals.has(p.pid) && logged.length === 0) {
		return undefined;
	}
	const before = last(p.ratings);
	const start: Hurt = { row: before, injuries: [] };
	const hurt = logged.reduce((sofar, i) => hurtBy(p, sofar, i, rate), start);
	const set = {
		collegeCareer: careerAfter(p, facts, hurt),
		...listed(p, facts, hurt),
	};
	return hurt.row === before ? { set } : { appendRatings: hurt.row, set };
};

const titleOf = (ctid: number, facts: Facts) => {
	const conference = facts.conferenceChampions.has(ctid);
	const national =
		facts.order[0] === ctid && facts.conferenceChampions.size > 0;
	if (!conference && !national) {
		return {};
	}
	return {
		title: national ? ("national" as const) : ("conference" as const),
		...(conference ? { conferenceTitle: true as const } : {}),
	};
};

const historyLine = (team: CollegeTeam, facts: Facts): CollegeTeamSeason => {
	const { won, lost, confWon, confLost } = facts.standings.get(team.ctid)!;
	const rank = facts.order.indexOf(team.ctid) + 1;
	const below = facts.order.length - rank;
	const others = facts.order.length - 1;
	return {
		season: facts.season,
		won,
		lost,
		confWon,
		confLost,
		rank,
		level: others > 0 ? (MAX_LEVEL * below) / others : MID_LEVEL,
		...titleOf(team.ctid, facts),
		coach: team.regime.coach,
	};
};

// Everything the close writes is worked out before any of it is staged, so a failure in the work leaves no player changed and the season still open
const closedPlayers = (state: CloseState, facts: Facts, rate: RateRatings) =>
	state.players.flatMap((p) => {
		const patch = closedPatch(p, facts, rate);
		return patch ? [{ pid: p.pid, patch }] : [];
	});

const closedTeams = (state: CloseState, facts: Facts) =>
	state.teams.map((team) => ({
		...team,
		history: [...team.history, historyLine(team, facts)],
	}));

// Everything the close of a season writes, worked out before any of it is staged, so a failure in the work leaves no player changed and the season still open. Rating a player after a lasting loss draws, so it runs inside a seeded stream.
export const planClose = (
	doc: CollegeSeason,
	state: CloseState,
	rate: RateRatings,
): SeasonClose => {
	const facts = factsOf(doc, state);
	return {
		awards: facts.awards,
		players: closedPlayers(state, facts, rate),
		teams: closedTeams(state, facts),
	};
};
