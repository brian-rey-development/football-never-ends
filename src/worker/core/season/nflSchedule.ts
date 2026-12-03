import g from "../../util/g.ts";
import groupScheduleCompact from "./groupScheduleCompact.ts";
import { assignWeeksWithByes } from "./nflWeeks.ts";

export type NflScheduleTeam = {
	seasonAttrs: {
		cid: number;
		did: number;
	};
	tid: number;
	// Place in the division last season, 0 for the winner. Teams without one fall back to tid order.
	lastDivRank?: number;
};

type Matchup = [number, number];

// Teams of one division, ordered by place last season
type Div = number[];
type Conf = Div[];

const NUM_CONFS = 2;
const NUM_DIVS_PER_CONF = 4;
const NUM_TEAMS_PER_DIV = 4;
const NUM_GAMES = 17;
const NUM_GAMES_DIV = 6;
const NUM_GAMES_CONF = 6;
const NO_RANK = Number.MAX_SAFE_INTEGER;
const HALF_DIV = NUM_TEAMS_PER_DIV / 2;

// The three ways to pair up four divisions, one per year of the in-conference rotation
const CONF_ROTATION_PAIRINGS: readonly (readonly [number, number][])[] = [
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
const CONF_ROTATION_YEARS = CONF_ROTATION_PAIRINGS.length;
const OTHER_CONF_ROTATION_YEARS = NUM_DIVS_PER_CONF;

const groupBy = <T>(items: T[], getKey: (item: T) => number) => {
	const groups = new Map<number, T[]>();
	for (const item of items) {
		const key = getKey(item);
		groups.set(key, [...(groups.get(key) ?? []), item]);
	}
	return groups;
};

const sortedByKey = <T>(groups: Map<number, T[]>) =>
	[...groups.entries()].sort((a, b) => a[0] - b[0]).map(([, items]) => items);

const byLastPlace = (a: NflScheduleTeam, b: NflScheduleTeam) =>
	(a.lastDivRank ?? NO_RANK) - (b.lastDivRank ?? NO_RANK) || a.tid - b.tid;

// Conferences by cid, divisions by did, teams by last place. Undefined unless the league is 2 conferences of 4 divisions of 4 teams.
const groupLeague = (teams: NflScheduleTeam[]): Conf[] | undefined => {
	const confs = sortedByKey(groupBy(teams, (t) => t.seasonAttrs.cid)).map(
		(confTeams) =>
			sortedByKey(groupBy(confTeams, (t) => t.seasonAttrs.did)).map((div) =>
				div.sort(byLastPlace).map((t) => t.tid),
			),
	);

	const isNflShape =
		confs.length === NUM_CONFS &&
		confs.every(
			(divs) =>
				divs.length === NUM_DIVS_PER_CONF &&
				divs.every((div) => div.length === NUM_TEAMS_PER_DIV),
		);
	return isNflShape ? confs : undefined;
};

const pairsOf = (teams: number[]) =>
	teams.flatMap((a, i) => teams.slice(i + 1).map((b): Matchup => [a, b]));

const divisionGames = (div: Div): Matchup[] =>
	pairsOf(div).flatMap(([a, b]): Matchup[] => [
		[a, b],
		[b, a],
	]);

// Every team in one division plays every team in the other, 2 at home and 2 away for everyone. The shift changes which teams host.
const wholeDivisionGames = (a: Div, b: Div, shift: number): Matchup[] =>
	a.flatMap((teamA, i) =>
		b.map((teamB, j): Matchup => {
			const bHosts = (i + j + shift) % NUM_TEAMS_PER_DIV >= HALF_DIV;
			return bHosts ? [teamB, teamA] : [teamA, teamB];
		}),
	);

// Teams that finished in the same place play each other, one game per pair
const samePlaceGames = (a: Div, b: Div, aHosts: boolean): Matchup[] =>
	a.map((teamA, place): Matchup => {
		const teamB = b[place]!;
		return aHosts ? [teamA, teamB] : [teamB, teamA];
	});

const partnerOf = (pairing: readonly [number, number][], div: number) => {
	const pair = pairing.find((p) => p.includes(div))!;
	return pair[0] === div ? pair[1] : pair[0];
};

// Divisions that are neither a division's rotation partner nor itself form a 4-cycle. Directing that cycle gives every division one home and one road game against its neighbors.
const nonRotationCycle = (pairing: readonly [number, number][]) => {
	const partnerOfFirst = partnerOf(pairing, 0);
	const other = [1, 2, 3].find((d) => d !== partnerOfFirst)!;
	return [0, other, partnerOfFirst, partnerOf(pairing, other)];
};

const inConferenceGames = (conf: Conf, season: number): Matchup[] => {
	const pairing = CONF_ROTATION_PAIRINGS[season % CONF_ROTATION_YEARS]!;
	const rotation = pairing.flatMap(([x, y]) =>
		wholeDivisionGames(conf[x]!, conf[y]!, season),
	);

	const cycle = nonRotationCycle(pairing);
	const forward = season % 2 === 0;
	const samePlace = cycle.flatMap((from, k) => {
		const to = cycle[(k + 1) % cycle.length]!;
		return samePlaceGames(conf[from]!, conf[to]!, forward);
	});

	return [...rotation, ...samePlace];
};

// Division i of the first conference plays division i + shift of the other one for 4 games, and a different division of the other conference for the 17th game. One conference hosts all 17th games a year and the other hosts them the next.
const crossConferenceGames = (
	first: Conf,
	second: Conf,
	season: number,
): Matchup[] => {
	const rotationShift = season % OTHER_CONF_ROTATION_YEARS;
	const seventeenthShift =
		rotationShift + 1 + (season % (OTHER_CONF_ROTATION_YEARS - 1));
	const firstHosts = season % 2 === 0;

	return first.flatMap((div, i) => {
		const rotationDiv = second[(i + rotationShift) % NUM_DIVS_PER_CONF]!;
		const seventeenthDiv = second[(i + seventeenthShift) % NUM_DIVS_PER_CONF]!;
		return [
			...wholeDivisionGames(div, rotationDiv, season),
			...samePlaceGames(div, seventeenthDiv, firstHosts),
		];
	});
};

// All 272 regular season games as [homeTid, awayTid]
const genNflMatchups = ([first, second]: Conf[], season: number): Matchup[] => [
	...[first!, second!].flatMap((conf) => conf.flatMap(divisionGames)),
	...inConferenceGames(first!, season),
	...inConferenceGames(second!, season),
	...crossConferenceGames(first!, second!, season),
];

// Undefined when the league is not the standard 32 team setup, so the caller falls back to the generic generator
export const getNflSchedule = (
	teams: NflScheduleTeam[],
): Matchup[] | undefined => {
	if (
		g.get("numGames") !== NUM_GAMES ||
		g.get("numGamesDiv") !== NUM_GAMES_DIV ||
		g.get("numGamesConf") !== NUM_GAMES_CONF
	) {
		return undefined;
	}

	const confs = groupLeague(teams);
	if (!confs) {
		return undefined;
	}

	const matchups = genNflMatchups(confs, g.get("season"));
	return assignWeeksWithByes(matchups) ?? groupScheduleCompact(matchups);
};
