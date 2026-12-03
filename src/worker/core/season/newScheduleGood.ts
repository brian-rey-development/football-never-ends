import g from "../../util/g.ts";
import groupScheduleSeries from "./groupScheduleSeries.ts";
import groupScheduleCompact from "./groupScheduleCompact.ts";
import { finalize, type FinalizeParams } from "./scheduleGood/finalize.ts";
import { makeRequiredMatchups } from "./scheduleGood/requiredMatchups.ts";
import {
	getNumGamesTargetsByDid,
	groupTeamsByDid,
} from "./scheduleGood/targets.ts";
import type {
	Matchup,
	MyTeam,
	NewScheduleGoodSettings,
	PlannedTargets,
} from "./scheduleGood/types.ts";

export const TOO_MANY_TEAMS_TOO_SLOW = 200;

const planTargets = (
	teams: MyTeam[],
	settings: NewScheduleGoodSettings,
	ignoreNumGamesDivConf: boolean,
): PlannedTargets | string => {
	const grouped = groupTeamsByDid(teams, settings, ignoreNumGamesDivConf);
	const targets = getNumGamesTargetsByDid(
		teams,
		grouped,
		settings,
		ignoreNumGamesDivConf,
	);
	if (typeof targets === "string") {
		return targets;
	}
	return { teamsGroupedByDid: grouped, numGamesTargetsByDid: targets };
};

// Everything in the plan is deterministic, randomness is only introduced when it is finalized
const planMatchups = (
	teams: MyTeam[],
	settings: NewScheduleGoodSettings,
	ignoreNumGamesDivConf: boolean,
) => {
	const targets = planTargets(teams, settings, ignoreNumGamesDivConf);
	if (typeof targets === "string") {
		return targets;
	}

	const params: FinalizeParams = {
		...targets,
		ignoreNumGamesDivConf,
		settings,
		teams,
	};
	return { params, required: makeRequiredMatchups(teams, targets) };
};

const newScheduleGood = (
	teams: MyTeam[],
	settings: NewScheduleGoodSettings,
	ignoreNumGamesDivConf: boolean = false,
): Matchup[] | string => {
	const plan = planMatchups(teams, settings, ignoreNumGamesDivConf);
	if (typeof plan === "string") {
		return plan;
	}

	const tidsDone2 = finalize(plan.params, plan.required);
	if (typeof tidsDone2 === "string") {
		return tidsDone2;
	}

	return [...plan.required.tidsDone, ...tidsDone2];
};

const getCurrentSettings = (): NewScheduleGoodSettings => ({
	divs: g.get("divs"),
	numGames: g.get("numGames"),
	numGamesConf: g.get("numGamesConf"),
	numGamesDiv: g.get("numGamesDiv"),
});

// A first failure is retried while ignoring the division and conference game settings, and kept as a warning
const generateMatchups = (
	teams: MyTeam[],
	settings: NewScheduleGoodSettings,
) => {
	if (teams.length >= TOO_MANY_TEAMS_TOO_SLOW) {
		const warning = "Too many teams to generate a good schedule.";
		return { tids: newScheduleGood(teams, settings, true), warning };
	}

	const tids = newScheduleGood(teams, settings);
	if (typeof tids !== "string") {
		return { tids, warning: undefined };
	}
	return { tids: newScheduleGood(teams, settings, true), warning: tids };
};

const groupMatchups = (tids: Matchup[]) =>
	// Extra check is for unit tests
	Object.hasOwn(g, "groupScheduleSeries") && g.get("groupScheduleSeries")
		? groupScheduleSeries(tids)
		: // For football, ideally we'd have explicit bye weeks, but failing that we should at least make the schedule as compact as possible. Whereas the code below makes it only somewhat compact.
			groupScheduleCompact(tids);

const newSchedule = (
	teams: MyTeam[],
	settingsInput?: NewScheduleGoodSettings,
) => {
	const settings = settingsInput ?? getCurrentSettings();
	const { tids, warning } = generateMatchups(teams, settings);

	if (typeof tids === "string") {
		throw new Error("newScheduleGood double fail");
	}

	return { tids: groupMatchups(tids), warning };
};

export default newSchedule;
