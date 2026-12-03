import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import logEvent from "../../util/logEvent.ts";
import type { ScheduledEvent } from "../../../common/types/gameAttributes.ts";
import type { Conditions } from "../../../common/types/env.ts";
import type { RealTeamInfo } from "../../../common/schemas.ts";
import type { Team } from "../../../common/types/team.ts";
import type { Player } from "../../../common/types/player.ts";
import { PHASE, PLAYER } from "../../../common/constants.ts";
import local from "../../util/local.ts";
import { last } from "@fne/kernel";
import { sortScheduledEvents } from "../../../common/scheduledEvents.ts";
import { getNumPlayersTradedAwayNormalizedAll } from "../../core/player/getNumPlayersTradedAwayNormalized.ts";
import { playerLink } from "./playerLink.ts";
import { applyRealTeamInfo } from "../../../common/applyRealTeamInfo.ts";
import {
	gameAttributesTexts,
	type GameAttributesEventInfo,
} from "./scheduledGameAttributes.ts";
import {
	isSeasonCompleted,
	processTeamInfo,
	type TeamInfoContext,
} from "./scheduledTeamInfo.ts";
import { getMetaAttribute } from "../../db/metaAttributes.ts";
import advanceToPlayerProtection from "../expansionDraft/advanceToPlayerProtection.ts";
import { normalizeContractDemands } from "../freeAgents/normalizeContractDemands.ts";
import setGameAttributes from "../league/setGameAttributes.ts";
import newPhase from "./newPhase.ts";
import addRatingsRow from "../player/addRatingsRow.ts";
import addToFreeAgents from "../player/addToFreeAgents.ts";
import develop from "../player/develop.ts";
import retire from "../player/retire.ts";
import { loadUserScoutingLevel } from "../scouting/estimate/levels.ts";
import { getUserOvrPot } from "../scouting/estimate/levels.ts";
import disable from "../team/disable.ts";
import ensureValidDivsConfs from "../team/ensureValidDivsConfs.ts";

const ruleChangeLog = (texts: string[]) => {
	if (texts.length === 1) {
		return [`<b>League rule change:</b> ${texts[0]}`];
	}
	if (texts.length > 1) {
		return [`<b>League rule changes:</b><br>- ${texts.join("<br>- ")}`];
	}
	return [];
};

const processGameAttributes = async (info: GameAttributesEventInfo) => {
	const texts = gameAttributesTexts(info);

	for (const text of texts) {
		logEvent({
			text,
			type: "gameAttribute",
			tids: [],
			showNotification: false,
			score: 20,
		});
	}

	await setGameAttributes(info);

	return ruleChangeLog(texts);
};

type ConfsDivsEventInfo = Extract<
	ScheduledEvent,
	{ type: "confsDivs" }
>["info"];

type PhaseContext = Pick<EventContext, "season" | "phase">;
type Division = ConfsDivsEventInfo["divs"][number];

const setDiv = (row: { did: number; cid: number }, div: Division) => {
	row.did = div.did;
	row.cid = div.cid;
};

// Disabled teams have no team season
const moveTeamSeasonToDiv = async (
	tid: number,
	div: Division,
	season: number,
) => {
	const teamSeason = await idb.cache.teamSeasons.indexGet(
		"teamSeasonsByTidSeason",
		[tid, season],
	);
	if (teamSeason) {
		setDiv(teamSeason, div);
		await idb.cache.teamSeasons.put(teamSeason);
	}
};

const moveTeamToDiv = async (t: Team, div: Division, ctx: PhaseContext) => {
	setDiv(t, div);
	await idb.cache.teams.put(t);

	if (!isSeasonCompleted(ctx.phase)) {
		await moveTeamSeasonToDiv(t.tid, div, ctx.season);
	}
};

const processConfsDivs = async (
	info: ConfsDivsEventInfo,
	ctx: PhaseContext,
): Promise<string[]> => {
	await setGameAttributes({ confs: info.confs, divs: info.divs });

	const teams = await idb.cache.teams.getAll();
	for (const { tid, did } of info.teams) {
		const t = teams.find((t2) => t2.tid === tid);
		const div = info.divs.find((div) => div.did === did);

		// If the team or division does not exist, there is nothing to do here. ensureValidDivsConfs will make sure every team winds up in a valid division.
		if (t && div) {
			await moveTeamToDiv(t, div, ctx);
		}
	}
	return [];
};

type ExpansionDraftEventInfo = Extract<
	ScheduledEvent,
	{ type: "expansionDraft" }
>["info"];

// applyRealTeamInfo can also write a numeric pop, which these string-typed form fields do not model, so it is handed the view without pop
const applyRealTeamInfoToSetupTeams = (
	teams: Omit<ExpansionDraftEventInfo["teams"][number], "pop">[],
	realTeamInfo: RealTeamInfo,
	season: number,
) => {
	for (const t of teams) {
		applyRealTeamInfo(t, realTeamInfo, season);
	}
};

const getExpansionTeams = (info: ExpansionDraftEventInfo, teams: Team[]) =>
	info.teams.filter((t) => {
		if (t.tid === undefined) {
			return true;
		}

		const t2 = teams[t.tid];

		if (!t2) {
			return true;
		}

		// If team is already enabled, no need for expansion draft
		return t2.disabled;
	});

// A confsDivs event in the same season/phase includes the teams from this expansion draft, but they did not exist yet when it was processed
const applyConfsDivsDids = (
	expansionTeams: ExpansionDraftEventInfo["teams"],
	confsDivsDids: Map<number, number>,
) => {
	for (const t of expansionTeams) {
		const did = t.tid === undefined ? undefined : confsDivsDids.get(t.tid);
		if (did !== undefined) {
			t.did = String(did);
		}
	}
};

// Divisions could have changed since this event was created, and an expansion draft can't start with a team in an invalid division
const moveToValidDivisions = (
	expansionTeams: ExpansionDraftEventInfo["teams"],
) => {
	const divs = g.get("divs");
	for (const t of expansionTeams) {
		const did = Number.parseInt(t.did);
		if (!divs.some((div) => div.did === did)) {
			t.did = String(last(divs).did);
		}
	}
};

const getNumProtectedPlayers = (info: ExpansionDraftEventInfo) =>
	info.numProtectedPlayers !== undefined
		? info.numProtectedPlayers
		: g.get("minRosterSize") - info.teams.length;

const setupExpansionDraft = (
	expansionTeams: ExpansionDraftEventInfo["teams"],
	numProtectedPlayers: number,
) =>
	setGameAttributes({
		expansionDraft: {
			phase: "setup",
			teams: expansionTeams,
			numProtectedPlayers: String(numProtectedPlayers),
		},
	});

const startExpansionDraft = async (
	expansionTeams: ExpansionDraftEventInfo["teams"],
	numProtectedPlayers: number,
	conditions: Conditions,
) => {
	await setupExpansionDraft(expansionTeams, numProtectedPlayers);

	const errors = await advanceToPlayerProtection(true, conditions);
	if (errors) {
		throw new Error(errors.join("; "));
	}

	await newPhase(PHASE.EXPANSION_DRAFT, conditions);
};

const prepareExpansionTeams = async (
	info: ExpansionDraftEventInfo,
	ctx: EventContext,
) => {
	const teams = await idb.cache.teams.getAll();
	const expansionTeams = getExpansionTeams(info, teams);

	if (ctx.realTeamInfo) {
		applyRealTeamInfoToSetupTeams(expansionTeams, ctx.realTeamInfo, ctx.season);
	}

	applyConfsDivsDids(expansionTeams, ctx.confsDivsDids);
	moveToValidDivisions(expansionTeams);
	return expansionTeams;
};

const expansionMessage = (numTeams: number) =>
	`<b>Expansion draft!</b> ${numTeams} new team${numTeams > 1 ? "s are" : " is"} joining the league.`;

const processExpansionDraft = async (
	info: ExpansionDraftEventInfo,
	ctx: EventContext,
) => {
	const numProtectedPlayers = getNumProtectedPlayers(info);
	const expansionTeams = await prepareExpansionTeams(info, ctx);

	if (expansionTeams.length === 0) {
		return [];
	}

	await startExpansionDraft(
		expansionTeams,
		numProtectedPlayers,
		ctx.conditions,
	);
	return [expansionMessage(expansionTeams.length)];
};

const processContraction = async (
	info: Extract<ScheduledEvent, { type: "contraction" }>["info"],
) => {
	const t = await idb.cache.teams.get(info.tid);
	if (!t) {
		throw new Error(`No team found in scheduled event: ${info.tid}`);
	}

	await disable(t.tid);

	const text = `<b>Contraction!</b> The ${t.region} ${t.name} franchise is disbanding. All their players will become free agents.`;

	return [text];
};

const getUserOvr = async (p: Player) => {
	await loadUserScoutingLevel();
	return getUserOvrPot(p, last(p.ratings)).ovr;
};

const processRetirePlayer = async (pid: number, conditions: Conditions) => {
	const p = await idb.merged.players.get(pid);

	// Player might be deleted or already retired
	if (!p || p.tid === PLAYER.RETIRED) {
		return [];
	}

	const ovr = await getUserOvr(p);
	const userTeam = p.tid === g.get("userTid");

	await retire(p, conditions);
	await idb.cache.players.put(p);

	// Only show notification if it's an above average player or a player on the user's team
	return ovr > local.playerOvrMean || userTeam
		? [`${playerLink(p)} has retired.`]
		: [];
};

// Player might need some new ratings rows added
const addMissingRatingsRows = (p: Player) => {
	const lastRatingsSeason = last(p.ratings).season;
	const diff = g.get("season") - lastRatingsSeason;
	if (diff > 0) {
		// Add rows one at a time, since we want to store full ratings history
		for (let i = 0; i < diff; i++) {
			addRatingsRow(p);

			// Adjust season, since addRatingsRow always adds in current season
			last(p.ratings).season -= diff - i - 1;

			develop(p, 1);
		}
	}
};

const returnToFreeAgency = async (p: Player) => {
	addMissingRatingsRows(p);

	p.retiredYear = Infinity;
	addToFreeAgents(
		p,
		await getNumPlayersTradedAwayNormalizedAll(),
		"noContractToEnd",
	);
	await idb.cache.players.put(p);
};

// Returns undefined when nothing happened
const processUnretirePlayer = async (pid: number) => {
	const p = await idb.merged.players.get(pid);

	// Player might have been deleted or might not be retired, or might have died after this event was scheduled. In all of those cases, there is nothing to do.
	if (p?.tid !== PLAYER.RETIRED || p.diedYear !== undefined) {
		return;
	}

	await returnToFreeAgency(p);

	// Only show notification if it's an above average player
	return (await getUserOvr(p)) > local.playerOvrMean
		? [`${playerLink(p)} has come out of retirement and is now a free agent.`]
		: [];
};

// Division of each team in a confsDivs event in this season/phase, see processTeamInfo and processExpansionDraft
const getConfsDivsDids = (
	scheduledEvents: ScheduledEvent[],
	season: number,
	phase: number,
) => {
	const confsDivsDids = new Map<number, number>();
	for (const scheduledEvent of scheduledEvents) {
		if (
			scheduledEvent.type === "confsDivs" &&
			scheduledEvent.season === season &&
			scheduledEvent.phase === phase
		) {
			for (const { tid, did } of scheduledEvent.info.teams) {
				confsDivsDids.set(tid, did);
			}
		}
	}
	return confsDivsDids;
};

type EventContext = TeamInfoContext & {
	conditions: Conditions;
	unretiredPids: number[];
};

type OtherScheduledEvent = Extract<
	ScheduledEvent,
	{
		type: "expansionDraft" | "contraction" | "retirePlayer" | "unretirePlayer";
	}
>;

const processUnretireEvent = async (pid: number, ctx: EventContext) => {
	const texts = await processUnretirePlayer(pid);
	if (!texts) {
		return [];
	}
	ctx.unretiredPids.push(pid);
	return texts;
};

const unknownEventError = (scheduledEvent: never) =>
	new Error(
		`Unknown scheduled event type: ${Reflect.get(scheduledEvent, "type")}`,
	);

const processOtherEvent = (
	scheduledEvent: OtherScheduledEvent,
	ctx: EventContext,
): string[] | Promise<string[]> => {
	switch (scheduledEvent.type) {
		case "expansionDraft":
			return processExpansionDraft(scheduledEvent.info, ctx);
		case "contraction":
			return processContraction(scheduledEvent.info);
		case "retirePlayer":
			return processRetirePlayer(scheduledEvent.info.pid, ctx.conditions);
		case "unretirePlayer":
			return processUnretireEvent(scheduledEvent.info.pid, ctx);
		default:
			throw unknownEventError(scheduledEvent);
	}
};

const processEvent = (
	scheduledEvent: ScheduledEvent,
	ctx: EventContext,
): string[] | Promise<string[]> => {
	switch (scheduledEvent.type) {
		case "teamInfo":
			return processTeamInfo(scheduledEvent.info, ctx);
		case "gameAttributes":
			return processGameAttributes(scheduledEvent.info);
		case "awards":
			// Same as the old way of doing this, with awards in a gameAttributes event
			return processGameAttributes({ awards: scheduledEvent.info.awards });
		case "confsDivs":
			return processConfsDivs(scheduledEvent.info, ctx);
		default:
			return processOtherEvent(scheduledEvent, ctx);
	}
};

const isPastEvent = (
	scheduledEvent: ScheduledEvent,
	season: number,
	phase: number,
) =>
	scheduledEvent.season < season ||
	(scheduledEvent.season === season && scheduledEvent.phase < phase);

const processEventsForPhase = async (
	scheduledEventsOrdered: ScheduledEvent[],
	ctx: EventContext,
) => {
	const eventLogTexts: string[] = [];
	for (const scheduledEvent of scheduledEventsOrdered) {
		const isThisPhase =
			scheduledEvent.season === ctx.season &&
			scheduledEvent.phase === ctx.phase;
		if (isThisPhase) {
			eventLogTexts.push(...(await processEvent(scheduledEvent, ctx)));
		}
		if (isThisPhase || isPastEvent(scheduledEvent, ctx.season, ctx.phase)) {
			await idb.cache.scheduledEvents.delete(scheduledEvent.id);
		}
	}
	return eventLogTexts;
};

const applyPostEventFixes = async (hadEvents: boolean, ctx: EventContext) => {
	if (hadEvents) {
		// Non-default scheduled events (or default plus bulk delete) could leave a team orphanied in a division or conference that no longer exists
		await ensureValidDivsConfs();
	}

	if (ctx.unretiredPids.length > 0) {
		await normalizeContractDemands({
			type: "freeAgentsOnly",
			pids: ctx.unretiredPids,
		});
	}
};

const createEventContext = async (
	season: number,
	phase: number,
	conditions: Conditions,
	scheduledEventsOrdered: ScheduledEvent[],
): Promise<EventContext> => ({
	season,
	phase,
	conditions,
	realTeamInfo: await getMetaAttribute("realTeamInfo"),
	confsDivsDids: getConfsDivsDids(scheduledEventsOrdered, season, phase),
	unretiredPids: [],
});

export const processScheduledEvents = async (
	season: number,
	phase: number,
	conditions: Conditions,
) => {
	if (g.get("repeatSeason")?.type === "playersAndRosters") {
		return;
	}

	const scheduledEvents = await idb.cache.scheduledEvents.getAll();
	const ordered = sortScheduledEvents(scheduledEvents);
	const ctx = await createEventContext(season, phase, conditions, ordered);

	const texts = await processEventsForPhase(ordered, ctx);
	await applyPostEventFixes(ordered.length > 0, ctx);

	if (texts.length > 0) {
		logEvent({ saveToDb: false, text: texts.join("<br><br>"), type: "info" });
	}
};
