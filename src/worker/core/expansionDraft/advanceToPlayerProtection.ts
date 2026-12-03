import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import logEvent from "../../util/logEvent.ts";
import helpers from "../../util/helpers.ts";
import type { Team } from "../../../common/types/team.ts";
import type { Conditions } from "../../../common/types/env.ts";
import { PHASE } from "../../../common/constants.ts";
import validateExpansionDraftSetup from "./validateExpansionDraftSetup.ts";
import setGameAttributes from "../league/setGameAttributes.ts";
import addNewTeamToExistingLeague from "../team/addNewTeamToExistingLeague.ts";
import switchTo from "../team/switchTo.ts";

type ExpansionTeamInfo = Awaited<
	ReturnType<typeof validateExpansionDraftSetup>
>["expansionTeams"][number];

const logTeamJoining = (t: Team) => {
	const text = `The <a href="${helpers.leagueUrl([
		"team_history",
		`${t.abbrev}_${t.tid}`,
	])}">${t.region} ${t.name}</a> are joining the league.`;
	logEvent({
		text,
		type: "teamExpansion",
		tids: [t.tid],
		showNotification: false,
		score: 20,
	});
};

// Used for some special behavior for teams created in expansion drafts after the regular season has ended - can check if g.get("season") is less than firstSeasonAfterExpansion
const getFirstSeasonAfterExpansion = () => {
	const season = g.get("season");
	return g.get("phase") >= PHASE.PLAYOFFS ? season + 1 : season;
};

const addExpansionTeam = async (
	teamInfo: ExpansionTeamInfo,
	firstSeasonAfterExpansion: number,
	fromScheduledEvent: boolean,
) => {
	const t = await addNewTeamToExistingLeague(
		{ ...teamInfo, firstSeasonAfterExpansion },
		{ expansionDraft: true, fromScheduledEvent },
	);
	logTeamJoining(t);
	return t;
};

const addExpansionTeams = async (
	expansionTeams: ExpansionTeamInfo[],
	fromScheduledEvent: boolean,
) => {
	const firstSeasonAfterExpansion = getFirstSeasonAfterExpansion();

	const expansionTids: number[] = [];
	const takeControlTeams: Team[] = [];
	for (const teamInfo of expansionTeams) {
		const t = await addExpansionTeam(
			teamInfo,
			firstSeasonAfterExpansion,
			fromScheduledEvent,
		);
		expansionTids.push(t.tid);

		if (teamInfo.takeControl) {
			takeControlTeams.push(t);
		}
	}
	return { expansionTids, takeControlTeams };
};

const announceNewGm = (t: Team, conditions: Conditions) => {
	logEvent(
		{
			saveToDb: false,
			text: `You are now the GM of a new expansion team, the ${t.region} ${t.name}!`,
			type: "info",
		},
		conditions,
	);
};

const switchToExpansionTeams = async (
	takeControlTeams: Team[],
	conditions: Conditions,
) => {
	if (takeControlTeams.length === 0) {
		return;
	}
	const userTids = g.get("userTids");
	if (userTids.length > 1) {
		const newTids = takeControlTeams.map((t) => t.tid);
		await switchTo(g.get("userTid"), [...userTids, ...newTids]);
		return;
	}
	const t = takeControlTeams.at(-1)!;
	announceNewGm(t, conditions);
	await switchTo(t.tid, undefined);
};

const emptyProtectedPids = async (expansionTids: number[]) => {
	const protectedPids: {
		[key: number]: number[];
	} = {};
	const teams = await idb.cache.teams.getAll();
	for (const t of teams) {
		if (!expansionTids.includes(t.tid)) {
			protectedPids[t.tid] = [];
		}
	}
	return protectedPids;
};

const advanceToPlayerProtection = async (
	fromScheduledEvent: boolean,
	conditions: Conditions,
) => {
	const { errors, expansionTeams, numPerTeam, numProtectedPlayers } =
		await validateExpansionDraftSetup();

	if (errors) {
		return errors;
	}

	const { expansionTids, takeControlTeams } = await addExpansionTeams(
		expansionTeams,
		fromScheduledEvent,
	);

	await switchToExpansionTeams(takeControlTeams, conditions);

	const protectedPids = await emptyProtectedPids(expansionTids);

	await setGameAttributes({
		expansionDraft: {
			phase: "protection",
			numProtectedPlayers,
			numPerTeam,
			expansionTids,
			protectedPids,
			allowSwitchTeam: fromScheduledEvent,
		},
	});
};

export default advanceToPlayerProtection;
