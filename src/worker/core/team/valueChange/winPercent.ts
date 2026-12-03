import { clamp } from "@fne/kernel";
import { PHASE } from "../../../../common/constants.ts";
import g from "../../../util/g.ts";
import helpers from "../../../util/helpers.ts";
import type { Team } from "../../../../common/types/team.ts";
import type { TeamSeasonRecord } from "../getHypotheticalTeam.ts";
import type { ProjectedTeam } from "../pickProbsCache.ts";

export const ovrIndexToEstWinPercent = (teamOvrIndex: number) => {
	return (
		0.25 +
		(0.5 * (g.get("numActiveTeams") - 1 - teamOvrIndex)) /
			(g.get("numActiveTeams") - 1)
	);
};

// After the regular season, rosters keep changing but the record doesn't, so it says less about how good a team will be in future seasons
const OFFSEASON_RECORD_WEIGHT = 0.25;

// Weighted average of the share of the season played and the share of the rating. After the regular season, rosters keep changing but the record doesn't, so a future draft trusts the record less
const getRecordWeight = (gp: number, futureDraft: boolean) => {
	const recordWeight = clamp(gp / g.get("numGames"), 0, 1);
	return futureDraft && g.get("phase") > PHASE.PLAYOFFS
		? Math.min(recordWeight, OFFSEASON_RECORD_WEIGHT)
		: recordWeight;
};

type WinPercentInputs = {
	futureDraft: boolean;
	teamOvrWinp: number;
	teamSeason:
		| Pick<TeamSeasonRecord, "won" | "lost" | "tied" | "otl">
		| undefined;
};

// Weighted average of current season record and team rating, based on how much of the current season is complete. futureDraft means this is for a draft after the current season's draft
export const getEstWinPercent = ({
	futureDraft,
	teamOvrWinp,
	teamSeason,
}: WinPercentInputs) => {
	const gp = teamSeason ? helpers.getTeamSeasonGp(teamSeason) : 0;

	if (!teamSeason || gp === 0) {
		// Expansion team?
		return teamOvrWinp;
	}

	const recordWeight = getRecordWeight(gp, futureDraft);
	return (
		recordWeight * helpers.calcWinp(teamSeason) +
		(1 - recordWeight) * teamOvrWinp
	);
};

// Uncertainty (standard deviation) in how good a team really is, in units of winning percentage. These are just rough guesses! Uncertainty from the randomness of individual games is handled separately.
const TEAM_QUALITY_STD_CURRENT_SEASON = 0.05;
const TEAM_QUALITY_STD_FUTURE_SEASON = 0.1;

const getProjectedTeamSeason = (
	t: Pick<Team, "tid" | "cid" | "did">,
	currentTeamSeason: TeamSeasonRecord | undefined,
): ProjectedTeam["teamSeason"] => ({
	tid: t.tid,
	cid: currentTeamSeason?.cid ?? t.cid,
	did: currentTeamSeason?.did ?? t.did,
	won: currentTeamSeason?.won ?? 0,
	lost: currentTeamSeason?.lost ?? 0,
	otl: currentTeamSeason?.otl ?? 0,
	tied: currentTeamSeason?.tied ?? 0,
	wonDiv: currentTeamSeason?.wonDiv ?? 0,
	lostDiv: currentTeamSeason?.lostDiv ?? 0,
	otlDiv: currentTeamSeason?.otlDiv ?? 0,
	tiedDiv: currentTeamSeason?.tiedDiv ?? 0,
	wonConf: currentTeamSeason?.wonConf ?? 0,
	lostConf: currentTeamSeason?.lostConf ?? 0,
	otlConf: currentTeamSeason?.otlConf ?? 0,
	tiedConf: currentTeamSeason?.tiedConf ?? 0,
});

type ProjectedTeamInputs = {
	futureDraft: boolean;
	noDraftPick: boolean;

	// See PickEstimates
	season: number;

	t: Pick<Team, "tid" | "cid" | "did">;
	teamOvrWinp: number;
	teamSeason: TeamSeasonRecord | undefined;
	wp: number;
};

const getGamesLeft = (
	teamSeason: TeamSeasonRecord | undefined,
	season: number,
) => {
	const gp = teamSeason ? helpers.getTeamSeasonGp(teamSeason) : 0;
	return Math.max(g.get("numGames", season) - gp, 0);
};

// Randomness in the results of the remaining games, which is larger when there are fewer games. Bound winp so it never looks like a team has no chance of winning or losing a game.
const getWinpStd = (winp: number, gamesLeft: number, futureDraft: boolean) => {
	const winpBounded = clamp(winp, 0.1, 0.9);
	const varianceGames =
		gamesLeft > 0 ? (winpBounded * (1 - winpBounded)) / gamesLeft : 0;

	const stdTeamQuality = futureDraft
		? TEAM_QUALITY_STD_FUTURE_SEASON
		: TEAM_QUALITY_STD_CURRENT_SEASON;
	return Math.sqrt(varianceGames + stdTeamQuality ** 2);
};

// What the simulation in getFirstRoundSlotProbs needs to know about a team: the results of games already played, how many games are left, and how we expect it to do in those games. Early in the season anything can happen. Late in the season there are few games left to change things, and some things can't change at all, like if a team has already clinched a playoff spot.
export const getProjectedTeam = (
	inputs: ProjectedTeamInputs,
): ProjectedTeam => {
	const { futureDraft, t, teamOvrWinp, teamSeason, wp } = inputs;

	// For a future draft, the whole season is left to play
	const currentTeamSeason = futureDraft ? undefined : teamSeason;
	const gamesLeft = getGamesLeft(currentTeamSeason, inputs.season);

	// For this season, what happened so far is in currentTeamSeason, so this is just about the rest of the season. For a future season, wp already includes everything we know.
	const winp = futureDraft ? wp : teamOvrWinp;

	return {
		teamSeason: getProjectedTeamSeason(t, currentTeamSeason),
		gamesLeft,
		winp,
		winpStd: getWinpStd(winp, gamesLeft, futureDraft),
		noDraftPick: inputs.noDraftPick,
	};
};
