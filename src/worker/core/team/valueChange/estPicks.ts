import g from "../../../util/g.ts";
import { idb } from "../../../db/idb.ts";
import type { Team } from "../../../../common/types/team.ts";
import type { TeamSeasonRecord } from "../getHypotheticalTeam.ts";
import type { PickEstimates, TeamOvr } from "./types.ts";
import {
	getEstWinPercent,
	getProjectedTeam,
	ovrIndexToEstWinPercent,
} from "./winPercent.ts";

type EstPicksTeamInfo = {
	t: Team;
	noDraftPick: boolean;
	teamOvrWinp: number;
	teamSeason: TeamSeasonRecord | undefined;
};

const getWinPercentRow = (
	info: EstPicksTeamInfo,
	futureDraft: boolean,
	season: number,
) => {
	const wp = getEstWinPercent({ futureDraft, ...info });
	return {
		tid: info.t.tid,
		wp,
		projectedTeam: getProjectedTeam({ ...info, futureDraft, season, wp }),
	};
};

// Estimate the order of the picks by team
const getPickEstimates = (
	teamInfos: EstPicksTeamInfo[],
	futureDraft: boolean,
): PickEstimates => {
	const season = futureDraft ? g.get("season") + 1 : g.get("season");
	const wps = teamInfos.map((info) =>
		getWinPercentRow(info, futureDraft, season),
	);

	// Get rank order of wps http://stackoverflow.com/a/14834599/786644
	wps.sort((a, b) => a.wp - b.wp);

	// For each team, what is their estimated draft position?
	const estPicks: Record<number, number> = {};
	for (const [i, wp] of wps.entries()) {
		estPicks[wp.tid] = i + 1;
	}

	return { estPicks, season, wps };
};

// This happens if a team has no players on it - just assume they are the worst
const getTeamOvrIndex = (teamOvrsSorted: TeamOvr[], tid: number) => {
	const index = teamOvrsSorted.findIndex((t) => t.tid === tid);
	return index < 0 ? teamOvrsSorted.length - 1 : index;
};

const toEstPicksTeamInfo =
	(teamOvrsSorted: TeamOvr[], allTeamSeasons: TeamSeasonRecord[]) =>
	(t: Team): EstPicksTeamInfo => ({
		t,
		noDraftPick:
			g.get("challengeNoDraftPicks") && g.get("userTids").includes(t.tid),
		// 25% to 75% based on rank
		teamOvrWinp: ovrIndexToEstWinPercent(
			getTeamOvrIndex(teamOvrsSorted, t.tid),
		),
		teamSeason: allTeamSeasons.find((teamSeason) => teamSeason.tid === t.tid),
	});

export const getEstPicks = async (teamOvrsSorted: TeamOvr[]) => {
	const teams = (await idb.cache.teams.getAll()).filter((t) => !t.disabled);

	const allTeamSeasons = await idb.cache.teamSeasons.indexGetAll(
		"teamSeasonsBySeasonTid",
		[[g.get("season")], [g.get("season"), "Z"]],
	);

	const teamInfos = teams.map(
		toEstPicksTeamInfo(teamOvrsSorted, allTeamSeasons),
	);

	return {
		...getPickEstimates(teamInfos, false),

		// For drafts after the current season's draft
		future: getPickEstimates(teamInfos, true),
	};
};
