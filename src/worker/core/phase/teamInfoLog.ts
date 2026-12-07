import helpers from "../../util/helpers.ts";
import logEvent from "../../util/logEvent.ts";
import type { Team } from "../../../common/types/team.ts";

const teamRosterUrl = (t: Team, season: number) =>
	helpers.leagueUrl(["roster", `${t.abbrev}_${t.tid}`, season]);

// Logs the event and returns the sentence, which starts in lower case so it can follow a label
export const logTeamRename = (
	t: Team,
	old: { region: string; name: string },
	season: number,
	type: "teamRelocation" | "teamRename",
) => {
	const text = `the ${old.region} ${old.name} are now the <a href="${teamRosterUrl(t, season)}">${t.region} ${t.name}</a>.`;
	logEvent({
		text: helpers.upperCaseFirstLetter(text),
		type,
		tids: [t.tid],
		showNotification: false,
		score: 20,
	});
	return text;
};

export const logTeamLogo = (t: Team, season: number) => {
	logEvent({
		text: `The <a href="${teamRosterUrl(t, season)}">${t.region} ${t.name}</a> got a new logo:<br><img src="${t.imgURL}" style="margin-top:8px;max-width:120px;max-height:120px;">`,
		type: "teamLogo",
		tids: [t.tid],
		showNotification: false,
		score: 20,
	});
};
