import { ordinal } from "@fne/kernel";
import type { MarkTeam, TeamGroup, TeamSection } from "@fne/ui";
import { orderBy } from "../../../common/utils.ts";
import type { NewLeagueTeam } from "../../../common/newLeagueTypes.ts";
import type { Conf, Div } from "../../../common/types/gameAttributes.ts";

const POP_DECIMALS = 1;

export const teamFullName = (t: NewLeagueTeam) =>
	`${t.region} ${t.name}${t.season !== undefined ? ` (${t.season})` : ""}`;

export const teamMarkOf = (t: NewLeagueTeam): MarkTeam => ({
	abbrev: t.abbrev,
	imgURL: t.imgURL,
	imgURLSmall: t.imgURLSmall,
	color: t.colors?.[0],
});

const groupOf = (label: string, teams: NewLeagueTeam[]): TeamGroup => ({
	label,
	teams: orderBy(teams, ["region", "name"]).map((t) => ({
		id: t.tid,
		name: teamFullName(t),
		mark: teamMarkOf(t),
	})),
});

const conferenceSection = (
	conf: Conf,
	divs: Div[],
	teams: NewLeagueTeam[],
): TeamSection => ({
	label: conf.name,
	groups: divs
		.filter((div) => div.cid === conf.cid)
		.map((div) =>
			groupOf(
				div.name,
				teams.filter((t) => t.did === div.did),
			),
		)
		.filter((group) => group.teams.length > 0),
});

// Conferences in order, each with its divisions as rows. A team whose division is unknown, as in a hand-edited league file, still gets a place at the end
export const teamSections = (
	teams: NewLeagueTeam[],
	confs: Conf[],
	divs: Div[],
	otherLabel: string,
): TeamSection[] => {
	const placed = new Set(divs.map((div) => div.did));
	const others = teams.filter((t) => !placed.has(t.did));
	const sections = confs
		.map((conf) => conferenceSection(conf, divs, teams))
		.filter((section) => section.groups.length > 0);
	return others.length > 0
		? [...sections, { label: otherLabel, groups: [groupOf("", others)] }]
		: sections;
};

// Tied markets share a rank, as two teams in one city do, so the rank is a whole number with no half places
export const marketRank = (team: NewLeagueTeam, teams: NewLeagueTeam[]) => {
	const active = teams.filter((t) => !t.disabled);
	return {
		pop: team.pop.toFixed(POP_DECIMALS),
		rank: ordinal(1 + active.filter((t) => t.pop > team.pop).length),
		count: active.length,
	};
};
