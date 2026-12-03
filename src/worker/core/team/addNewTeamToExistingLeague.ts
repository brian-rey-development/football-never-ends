import g from "../../util/g.ts";
import logEvent from "../../util/logEvent.ts";
import helpers from "../../util/helpers.ts";
import type { ScheduledEvent } from "../../../common/types/gameAttributes.ts";
import type { Team } from "../../../common/types/team.ts";
import generate from "./generate.ts";
import genSeasonRow from "./genSeasonRow.ts";
import genStatsRow from "./genStatsRow.ts";
import { ensureExecutivesSafely } from "../executive/gm/index.ts";
import { idb } from "../../db/idb.ts";
import { PHASE } from "../../../common/constants.ts";
import { actualPhase } from "../../util/actualPhase.ts";
import { last } from "@fne/kernel";
import updateTeamCounts from "./updateTeamCounts.ts";
import genPicks from "../draft/genPicks.ts";
import genPlayers from "../draft/genPlayers.ts";

type TeamInfo = {
	did: number;
	region: string;
	name: string;
	abbrev: string;
	pop: number;
	imgURL: string | undefined;
	firstSeasonAfterExpansion?: number;
	tid?: number;
	stadiumCapacity?: number;
};

const getNewPopRank = async (pop: number) => {
	const teams = await idb.cache.teams.getAll();
	return helpers.getPopRanks([...teams, { tid: -1, pop }]).at(-1);
};

const buildNewTeam = async (
	teamInfo: TeamInfo,
	cid: number,
	prevT: Team | undefined,
) => {
	const popRank = await getNewPopRank(teamInfo.pop);

	return prevT
		? { ...prevT, cid, ...teamInfo, disabled: false }
		: generate({ ...teamInfo, tid: g.get("numTeams"), cid, popRank });
};

// Add new draft prospects to draft classes
const genNewDraftProspects = async () => {
	const dpOffset = g.get("phase") > PHASE.DRAFT ? 1 : 0;
	for (let i = 0; i < 3; i++) {
		const draftYear = g.get("season") + dpOffset + i;

		// Generate scrubs only!
		await genPlayers(draftYear, true);
	}
};

const shiftTids = (teams: { tid?: number }[], newTid: number) => {
	let updated;
	for (const t2 of teams) {
		if (typeof t2.tid === "number" && newTid <= t2.tid) {
			t2.tid += 1;
			updated = true;
		}
	}
	return updated;
};

// Returns whether the event was changed
const shiftEventTids = (scheduledEvent: ScheduledEvent, newTid: number) => {
	if (
		scheduledEvent.type === "expansionDraft" ||
		scheduledEvent.type === "confsDivs"
	) {
		return shiftTids(scheduledEvent.info.teams, newTid) === true;
	}
	if (
		(scheduledEvent.type === "contraction" ||
			scheduledEvent.type === "teamInfo") &&
		newTid <= scheduledEvent.info.tid
	) {
		scheduledEvent.info.tid += 1;
		return true;
	}
	return false;
};

// This means a new team was added, with a newly generated tid. Increment tids in future scheduled events to account for this
const shiftScheduledEventTids = async (newTid: number) => {
	const scheduledEvents = await idb.merged.scheduledEvents.getAll();
	for (const scheduledEvent of scheduledEvents) {
		if (scheduledEvent.season < g.get("season")) {
			await idb.cache.scheduledEvents.delete(scheduledEvent.id);
		} else if (shiftEventTids(scheduledEvent, newTid)) {
			await idb.cache.scheduledEvents.put(scheduledEvent);
		}
	}
};

const getDivisionConference = (did: number) => {
	const divs = g.get("divs");
	if (divs.length === 0) {
		throw new Error("No divisions");
	}

	const div = divs.find((d) => d.did === did) ?? last(divs);
	return div.cid;
};

const getDisabledPrevTeam = async (tid: number | undefined) => {
	const prevT = tid !== undefined ? await idb.cache.teams.get(tid) : undefined;

	if (prevT && !prevT.disabled) {
		throw new Error(
			`Attempting to add new team with tid ${prevT.tid} but there is an existing active team with the same tid`,
		);
	}

	return prevT;
};

// Same condition as in team.disable, so a team that is disabled and then enabled again in the same season doesn't get a second teamSeason
const addPreseasonTeamRows = async (t: Team) => {
	if (actualPhase() < PHASE.PLAYOFFS) {
		await idb.cache.teamSeasons.put(genSeasonRow(t));
		await idb.cache.teamStats.put(genStatsRow(t.tid));
	}
};

const logNewTeam = (t: Team, expansionDraft: boolean | undefined) => {
	const verb = expansionDraft
		? "will be created in an expansion draft"
		: "was created";
	logEvent({
		text: `A new team called the ${t.region} ${t.name} ${verb}.`,
		type: "newTeam",
		tids: [t.tid],
		showNotification: false,
	});
};

const updateLeagueForNewTeam = async () => {
	await updateTeamCounts();
	await ensureExecutivesSafely();
	await genPicks();
	await genNewDraftProspects();
};

type NewTeamOptions = {
	expansionDraft?: boolean;
	fromScheduledEvent?: boolean;
};

const addNewTeamToExistingLeague = async (
	teamInfo: TeamInfo,
	options: NewTeamOptions = {},
): Promise<Team> => {
	const cid = getDivisionConference(teamInfo.did);
	const prevT = await getDisabledPrevTeam(teamInfo.tid);

	const t = await buildNewTeam(teamInfo, cid, prevT);
	await idb.cache.teams.put(t);
	await addPreseasonTeamRows(t);
	await updateLeagueForNewTeam();
	logNewTeam(t, options.expansionDraft);

	// Manually adding a new team can mess with scheduled events, because they are indexed on tid. Let's try to adjust them.
	if (!options.fromScheduledEvent && !prevT) {
		await shiftScheduledEventTids(t.tid);
	}

	return t;
};

export default addNewTeamToExistingLeague;
