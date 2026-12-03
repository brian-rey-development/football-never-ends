import type { NewLeagueTeam } from "../../../common/newLeagueTypes.ts";
import type { LeagueFileTeam } from "../../../common/leagueFileTypes.ts";
import { orderBy } from "../../../common/utils.ts";
import { helpers } from "../../util/helpers.ts";

const DEFAULT_POP = 1;

export const teamsDefault: NewLeagueTeam[] = helpers.addPopRank(
	helpers.getTeamsDefault(),
);

// Pop may be hidden in the last season, like in manageTeams import, and files are permissive about its type
export const withParsedPop = (team: LeagueFileTeam): LeagueFileTeam => {
	const rawPop: unknown = Object.hasOwn(team, "pop")
		? team.pop
		: team.seasons?.at(-1)?.pop;
	const parsed =
		typeof rawPop === "number"
			? rawPop
			: helpers.localeParseFloat(String(rawPop));
	const pop = Number.isNaN(parsed) ? DEFAULT_POP : parsed;

	return { ...team, pop: helpers.localeParseFloat(pop.toFixed(2)) };
};

export const getTeamRegionName = (teams: NewLeagueTeam[], tid: number) => {
	const t = teams.find((t) => t.tid === tid);
	if (!t) {
		return "";
	}
	return `${t.region} ${t.name}`;
};

export const getNewTid = (
	prevTeamRegionName: string,
	newTeams: NewLeagueTeam[],
) => {
	const newTeamsSorted = orderBy(
		newTeams.filter((t) => !t.disabled),
		["region", "name"],
	);

	// First look for exact match
	let closestNewTeam = newTeamsSorted.find(
		(t) => prevTeamRegionName === `${t.region} ${t.name}`,
	);

	// Second look for exact region match
	if (!closestNewTeam) {
		closestNewTeam = newTeamsSorted.find((t) =>
			prevTeamRegionName.startsWith(t.region),
		);
	}

	// Fallback, just get me something close
	if (!closestNewTeam) {
		closestNewTeam = newTeamsSorted.find(
			(t) => prevTeamRegionName <= `${t.region} ${t.name}`,
		);
	}

	return closestNewTeam ? closestNewTeam.tid : newTeams.length - 1;
};
