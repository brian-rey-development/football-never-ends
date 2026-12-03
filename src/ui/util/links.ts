import type { LeagueUrlParts } from "@fne/contract";
import { helpers } from "./helpers.ts";
import { realtimeUpdate } from "./realtimeUpdate.ts";

export type UrlParts = Readonly<LeagueUrlParts>;

// Every in-league navigation goes through here, so a page never builds its own realtimeUpdate call
export const navigateLeague = (parts: UrlParts) => {
	void realtimeUpdate([], helpers.leagueUrl(parts));
};

// "ATL_0", or the bare id when the team is gone, the one way a team is named in a URL
export const teamSlug = (tid: number) => helpers.getTeamUrlPart(tid);

export type TeamRoute = "roster" | "team_history" | "team_finances";

export const teamUrl = (route: TeamRoute, tid: number, season?: number) =>
	route === "team_history"
		? helpers.leagueUrl([route, teamSlug(tid)])
		: helpers.leagueUrl([route, teamSlug(tid), season]);

export const playerUrl = (pid: number) => helpers.leagueUrl(["player", pid]);

export const collegePlayerUrl = (pid: number) =>
	helpers.leagueUrl(["college_player", pid]);

// Kept apart from the router so pure modules and their tests can use it without a DOM
export { fullName } from "./names.ts";
