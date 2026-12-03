import newScheduleGood, { TOO_MANY_TEAMS_TOO_SLOW } from "./newScheduleGood.ts";
import type { NewScheduleGoodSettings } from "./scheduleGood/types.ts";

type SettingsTeam = {
	disabled?: boolean;
	tid: number;
	cid: number;
	did: number;
};

const toScheduleTeams = (teams: SettingsTeam[]) =>
	teams
		.filter((t) => !t.disabled)
		.map((t) => ({
			tid: t.tid,
			seasonAttrs: { did: t.did, cid: t.cid },
		}));

const isCheckable = (
	scheduleTeams: unknown[],
	{ numGamesDiv, numGamesConf }: NewScheduleGoodSettings,
) =>
	numGamesDiv !== null &&
	numGamesConf !== null &&
	scheduleTeams.length < TOO_MANY_TEAMS_TOO_SLOW;

const getInitialNumGamesConfDivSettings = (
	teams: SettingsTeam[],
	settings: NewScheduleGoodSettings,
) => {
	const scheduleTeams = toScheduleTeams(teams);
	const { warning } = isCheckable(scheduleTeams, settings)
		? newScheduleGood(scheduleTeams, settings)
		: { warning: undefined };

	if (warning !== undefined) {
		return { altered: true, numGamesDiv: null, numGamesConf: null };
	}

	return {
		numGamesDiv: settings.numGamesDiv,
		numGamesConf: settings.numGamesConf,
	};
};

export default getInitialNumGamesConfDivSettings;
