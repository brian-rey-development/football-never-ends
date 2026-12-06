import { mean, populationSd } from "@fne/kernel";
import type {
	CollegeAward,
	CollegeHonor,
	CollegeLeader,
	CollegeRanking,
	CollegeStanding,
	CollegeTeam,
} from "../types.ts";
import { STARTERS } from "../roster/depth.ts";
import { PLAN_POSITIONS, type PlanPosition } from "../roster/positionPlan.ts";
import {
	type Person,
	productionScore,
	type TeamTotals,
	teamTotals,
	teamTotalsOf,
} from "../stats/production.ts";

type Totals = Map<number, Record<string, number>>;

export const LEADER_CATEGORIES: { category: string; key: string | string[] }[] =
	[
		{ category: "Passing Yards", key: "pssYds" },
		{ category: "Passing Touchdowns", key: "pssTD" },
		{ category: "Rushing Yards", key: "rusYds" },
		{ category: "Rushing Touchdowns", key: "rusTD" },
		{ category: "Receiving Yards", key: "recYds" },
		{ category: "Receptions", key: "rec" },
		{ category: "Tackles", key: ["defTckSolo", "defTckAst"] },
		{ category: "Sacks", key: "defSk" },
		{ category: "Interceptions", key: "defInt" },
	];

const DEFAULT_LEADERS = 10;
export const PLAYER_OF_THE_YEAR = "Player of the Year";
export const NATIONAL_TEAM = "All-America First Team";
const CONFERENCE_TEAM = "All-Conference First Team";
// Weight of the team's success beside the player's z-score. One point is a standard deviation of his position.
const TEAM_WEIGHT = 0.5;
// Player of the Year is a skill-position award, as the Heisman has been: one defender has won it in its history and no lineman or kicker. A standard deviation of tackles is easier to reach than one of passing, so a z-score over all positions lets a linebacker with a hot season win it, and no pull small enough to keep fair would stop him. Defenders have their own group awards.
const POSITION_PULL: Partial<Record<PlanPosition, number>> = {
	QB: 1.25,
	RB: 1.15,
	WR: 1.1,
};
// How the team's success splits between its record and its place in the national ranking
const RECORD_SHARE = 0.5;

const GROUP_AWARDS: { type: string; positions: PlanPosition[] }[] = [
	{ type: "Best Quarterback", positions: ["QB"] },
	{ type: "Best Running Back", positions: ["RB"] },
	{ type: "Best Receiver", positions: ["WR", "TE"] },
	{ type: "Best Offensive Lineman", positions: ["OL"] },
	{ type: "Best Defensive Lineman", positions: ["DL"] },
	{ type: "Best Linebacker", positions: ["LB"] },
	{ type: "Best Defensive Back", positions: ["CB", "S"] },
	{ type: "Best Kicker", positions: ["K"] },
	{ type: "Best Punter", positions: ["P"] },
];

const byPid = (a: Person, b: Person) => a.pid - b.pid;

const honorOf = (p: Person, value: number): CollegeHonor => ({
	pid: p.pid,
	name: p.name,
	pos: p.pos,
	ctid: p.ctid,
	value,
});

const countOf = (totals: Totals, pid: number, key: string | string[]) =>
	[key].flat().reduce((sum, stat) => sum + (totals.get(pid)?.[stat] ?? 0), 0);

export const buildLeaders = (
	totals: Totals,
	people: Person[],
	count = DEFAULT_LEADERS,
): CollegeLeader[] =>
	LEADER_CATEGORIES.map(({ category, key }) => ({
		category,
		players: [...people]
			.sort(byPid)
			.map((p) => honorOf(p, countOf(totals, p.pid, key)))
			.filter((honor) => honor.value > 0)
			.sort((a, b) => b.value - a.value || a.pid - b.pid)
			.slice(0, count),
	}));

type Scored = { person: Person; value: number; z: number };
type Valued = { person: Person; value: number; regular: boolean };

const KICKING_POSITIONS: PlanPosition[] = ["K", "P"];

// A kicker or punter has no starts, so playing at all makes him a regular
const isRegular = (p: Person, totals: Record<string, number>) =>
	KICKING_POSITIONS.includes(p.pos)
		? (totals.gp ?? 0) > 0
		: (totals.gs ?? 0) > 0;

const standardizer = (values: number[]) => {
	const center = mean(values) ?? Number.NaN;
	const spread = populationSd(values) ?? Number.NaN;
	return (v: number) => (spread > 0 ? (v - center) / spread : 0);
};

// The scale is that of the players who start, so a bench full of players with no production does not inflate the starters
const scoreGroup = (group: Valued[]): Scored[] => {
	const regulars = group.filter((entry) => entry.regular);
	const basis = regulars.length > 0 ? regulars : group;
	const z = standardizer(basis.map((entry) => entry.value));
	return group.map(({ person, value }) => ({ person, value, z: z(value) }));
};

const scorePeople = (
	people: Person[],
	totals: Totals,
	standings: CollegeStanding[],
): Scored[] => {
	const teams = teamTotalsOf(people, totals, standings);
	const noTeam = teamTotals(EMPTY.ctid, [], totals, EMPTY);
	const valued = [...people]
		.sort(byPid)
		.filter((p) => totals.has(p.pid))
		.map((person) =>
			valuedOf(
				person,
				totals.get(person.pid)!,
				teams.get(person.ctid) ?? noTeam,
			),
		);
	return PLAN_POSITIONS.flatMap((pos) =>
		scoreGroup(valued.filter((entry) => entry.person.pos === pos)),
	);
};

const valuedOf = (
	person: Person,
	own: Record<string, number>,
	team: TeamTotals,
): Valued => ({
	person,
	value: productionScore(person.pos, own, team),
	regular: isRegular(person, own),
});

const EMPTY: CollegeStanding = {
	ctid: -1,
	won: 0,
	lost: 0,
	confWon: 0,
	confLost: 0,
	pf: 0,
	pa: 0,
};

const successOf = (
	ctid: number,
	standings: CollegeStanding[],
	ranking: CollegeRanking,
) => {
	const row = standings.find((s) => s.ctid === ctid);
	const winShare =
		row && row.won + row.lost > 0 ? row.won / (row.won + row.lost) : 0;
	const place = ranking.teams.findIndex((t) => t.ctid === ctid);
	const rankShare = place < 0 ? 0 : 1 - place / ranking.teams.length;
	return RECORD_SHARE * winShare + (1 - RECORD_SHARE) * rankShare;
};

const awardOf = (
	entry: Scored,
	type: string,
	conference?: string,
): CollegeAward => ({
	...honorOf(entry.person, entry.value),
	type,
	...(conference === undefined ? {} : { conference }),
});

const best = (entries: Scored[], rank: (entry: Scored) => number) =>
	[...entries].sort(
		(a, b) => rank(b) - rank(a) || a.person.pid - b.person.pid,
	)[0];

const bestOf = (entries: Scored[], type: string, rank = (e: Scored) => e.z) => {
	const winner = best(entries, rank);
	return winner ? [awardOf(winner, type)] : [];
};

const firstTeam = (entries: Scored[], type: string, conference?: string) =>
	PLAN_POSITIONS.flatMap((pos) =>
		entries
			.filter((e) => e.person.pos === pos)
			.sort((a, b) => b.value - a.value || a.person.pid - b.person.pid)
			.slice(0, STARTERS[pos])
			.map((e) => awardOf(e, type, conference)),
	);

type AwardInput = {
	people: Person[];
	totals: Totals;
	teams: CollegeTeam[];
	standings: CollegeStanding[];
	ranking: CollegeRanking;
};

const conferenceTeams = (entries: Scored[], teams: CollegeTeam[]) =>
	[...new Set(teams.map((t) => t.conference))].sort().flatMap((conference) => {
		const members = new Set(
			teams.filter((t) => t.conference === conference).map((t) => t.ctid),
		);
		const mine = entries.filter((e) => members.has(e.person.ctid));
		return firstTeam(mine, CONFERENCE_TEAM, conference);
	});

const playerOfTheYear = (
	entries: Scored[],
	standings: CollegeStanding[],
	ranking: CollegeRanking,
) =>
	bestOf(
		entries.filter((e) => e.person.pos in POSITION_PULL),
		PLAYER_OF_THE_YEAR,
		(e) =>
			e.z * (POSITION_PULL[e.person.pos] ?? 0) +
			TEAM_WEIGHT * successOf(e.person.ctid, standings, ranking),
	);

const groupAwards = (entries: Scored[]) =>
	GROUP_AWARDS.flatMap(({ type, positions }) =>
		bestOf(
			entries.filter((e) => positions.includes(e.person.pos)),
			type,
		),
	);

export const buildAwards = ({
	people,
	totals,
	teams,
	standings,
	ranking,
}: AwardInput): CollegeAward[] => {
	const entries = scorePeople(people, totals, standings);
	return [
		...playerOfTheYear(entries, standings, ranking),
		...groupAwards(entries),
		...firstTeam(entries, NATIONAL_TEAM),
		...conferenceTeams(entries, teams),
	];
};
