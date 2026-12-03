import type { CollegeSeason, CollegeStanding, CollegeTeam } from "@fne/college";
import {
	blankRecord,
	lookup,
	recordsOf,
	type Ranks,
	type Teams,
} from "./shared.ts";
import type { StandingGroup, StandingRow, Top25Row } from "./types.ts";

export const shapeTop25 = (teams: Teams, doc: CollegeSeason): Top25Row[] => {
	const byCtid = lookup(teams);
	const records = recordsOf(doc);
	return (doc.rankings?.at(-1)?.teams ?? []).map(({ ctid }, i) => {
		const team = byCtid.get(ctid);
		const record = records.get(ctid) ?? blankRecord(ctid);
		return {
			rank: i + 1,
			ctid,
			name: team?.name ?? "",
			abbrev: team?.abbrev ?? "",
			conference: team?.conference ?? "",
			won: record.won,
			lost: record.lost,
		};
	});
};

const rowOf = (
	team: CollegeTeam,
	record: CollegeStanding,
	rank: number | undefined,
): StandingRow => ({
	...record,
	name: team.name,
	abbrev: team.abbrev,
	...(rank === undefined ? {} : { rank }),
});

const groupKey = (team: CollegeTeam) => `${team.conference}\n${team.division}`;

const byGroupName = (a: StandingGroup, b: StandingGroup) =>
	a.conference.localeCompare(b.conference) ||
	a.division.localeCompare(b.division);

const addToGroups = (
	groups: Map<string, StandingGroup>,
	team: CollegeTeam,
	row: StandingRow,
) => {
	const { conference, division } = team;
	const group = groups.get(groupKey(team)) ?? {
		conference,
		division,
		teams: [],
	};
	groups.set(groupKey(team), { ...group, teams: [...group.teams, row] });
};

// The stored standings list each division in the order that picks its title game, which the page keeps. A program with no record yet comes last, by name.
const inStoredOrder = (teams: Teams, doc: CollegeSeason) => {
	const place = new Map((doc.standings ?? []).map((row, i) => [row.ctid, i]));
	const placeOf = (team: CollegeTeam) => place.get(team.ctid) ?? Infinity;
	return [...teams].sort(
		(a, b) => placeOf(a) - placeOf(b) || a.name.localeCompare(b.name),
	);
};

export const shapeStandings = (
	teams: Teams,
	doc: CollegeSeason,
	ranks: Ranks,
): StandingGroup[] => {
	const records = recordsOf(doc);
	const groups = new Map<string, StandingGroup>();
	for (const team of inStoredOrder(teams, doc)) {
		const record = records.get(team.ctid) ?? blankRecord(team.ctid);
		addToGroups(groups, team, rowOf(team, record, ranks.get(team.ctid)));
	}
	return [...groups.values()].sort(byGroupName);
};
