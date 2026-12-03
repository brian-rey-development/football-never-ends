import { PHASE, PLAYER } from "../../../common/constants.ts";
import afterPicks from "./afterPicks.ts";
import { canBeDrafted } from "./canBeDrafted.ts";
import getOrder from "./getOrder.ts";
import { selectPlayer } from "./selectPlayer.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import local from "../../util/local.ts";
import lock from "../../util/lock.ts";
import { toUI } from "../../util/toUI.ts";
import type { Conditions } from "../../../common/types/env.ts";
import type { DraftPick } from "../../../common/types/draft.ts";
import type { Player, PlayerWithoutKey } from "../../../common/types/player.ts";
import { last } from "@fne/kernel";
import { choice } from "../../../common/random.ts";
import { prepareWholeRoster } from "../team/ovr.ts";
import updateOvrMeanStd from "../player/updateOvrMeanStd.ts";
import { loadScoutingLevels } from "../scouting/estimate/levels.ts";
import { createTeamPerception } from "../player/teamPerception.ts";
import {
	EMPTY_TRAIT_CONTEXT,
	loadTraitContext,
} from "../executive/gm/index.ts";
import { leanDraftScore, prospectInfoOf } from "./traitScore.ts";
import { ensureAiReports } from "../scouting/aiSchedule.ts";
import { deliverNow } from "../scouting/deliver.ts";
import teamOvr from "../team/ovr.ts";

export type Perceived = {
	ovr: number;
	ovrs: Record<string, number> | undefined;

	// What the team thinks the player is worth, which decides his place in its depth chart
	value: number;
};

// Only right where no team exists yet, like league creation
export const truePerceive = (p: PlayerWithoutKey): Perceived => {
	const ratings = last(p.ratings);
	return { ovr: ratings.ovr, ovrs: ratings.ovrs, value: p.value };
};

const toRosterPlayer = <T extends PlayerWithoutKey>(
	p: T,
	perceive: (p: T) => Perceived,
) => {
	const { ovr, ovrs, value } = perceive(p);
	return {
		injury: p.injury,
		value,
		ratings: { ovr, ovrs, pos: last(p.ratings).pos },
	};
};

// perceive says how much ovr and value the picking or signing team thinks each player has
export const getTeamOvrDiffs = <T extends PlayerWithoutKey>(
	teamPlayers: T[],
	players: T[],
	perceive: (p: T) => Perceived,
) => {
	const teamPlayers2 = teamPlayers.map((p) => toRosterPlayer(p, perceive));

	const prepared = prepareWholeRoster?.(teamPlayers2);
	const baseline =
		prepared?.baseline ?? teamOvr(teamPlayers2, { wholeRoster: true });

	return players.map((p) => {
		const p2 = toRosterPlayer(p, perceive);
		const newOvr =
			prepared?.withPlayer(p2) ??
			teamOvr([...teamPlayers2, p2], { wholeRoster: true });

		return newOvr - baseline;
	});
};

// Reports asked for during the draft arrive before the picks they are meant to inform, not a day or a phase later
const deliverScoutingBeforePicks = async () => {
	if (g.get("phase") !== PHASE.DRAFT) {
		return;
	}

	if (await deliverNow()) {
		await toUI("realtimeUpdate", [["scoutingReport"]]);
	}
};

type PicksAction =
	| {
			type: "onePick" | "untilYourNextPick" | "untilEnd";
	  }
	| {
			type: "untilPick";
			dpid: number;
	  };

type DraftRunState = {
	action: PicksAction;
	pids: number[];
	draftPicks: Awaited<ReturnType<typeof getOrder>>;
	playersAll: Player[];
	perception: ReturnType<typeof createTeamPerception>;
	traits: Awaited<ReturnType<typeof loadTraitContext>>;
	season: number;
	prospectInfo: Map<Player, ReturnType<typeof prospectInfoOf>>;
};

const loadDraftablePlayers = async () => {
	const expansionDraft = g.get("expansionDraft");

	if (g.get("phase") === PHASE.FANTASY_DRAFT) {
		return idb.cache.players.indexGetAll("playersByTid", PLAYER.UNDRAFTED);
	}
	if (expansionDraft.phase === "draft") {
		return (
			await idb.cache.players.indexGetAll("playersByTid", [0, Infinity])
		).filter(canBeDrafted);
	}
	return (
		await idb.cache.players.indexGetAll("playersByDraftYearRetiredYear", [
			[g.get("season")],
			[g.get("season"), Infinity],
		])
	).filter(canBeDrafted);
};

const loadRunServices = async (
	draftPicks: DraftRunState["draftPicks"],
	playersAll: Player[],
) => {
	await updateOvrMeanStd();
	await loadScoutingLevels(draftPicks.map((dp) => dp.tid));
	const perception = createTeamPerception(
		local.playerOvrMean,
		local.playerOvrStd,
	);
	// Fantasy and expansion drafts hold players of every age, which an age lean built for 21 and 22 year olds would blow up
	const traits =
		g.get("phase") === PHASE.DRAFT
			? await loadTraitContext()
			: EMPTY_TRAIT_CONTEXT;
	const season = g.get("season");
	const prospectInfo = new Map(
		playersAll.map((p) => [p, prospectInfoOf(p, season)] as const),
	);

	return { perception, traits, season, prospectInfo };
};

const createDraftRunState = async (
	action: PicksAction,
	pids: number[],
): Promise<DraftRunState> => {
	const draftPicks = await getOrder();
	const playersAll = await loadDraftablePlayers();
	const services = await loadRunServices(draftPicks, playersAll);

	return { action, pids, draftPicks, playersAll, ...services };
};

type ExpansionDraftInProgress = Extract<
	ReturnType<typeof g.get<"expansionDraft">>,
	{ phase: "draft" }
>;

const getTidsOverLimit = (
	numPerTeamDrafted: ExpansionDraftInProgress["numPerTeamDrafted"],
	numPerTeam: number,
) =>
	Object.entries(numPerTeamDrafted)
		.filter(([, numDrafted]) => numDrafted >= numPerTeam)
		.map(([tidString]) => Number.parseInt(tidString));

// Teams that already took their share of an expansion draft cannot lose more players
const removePlayersOfTeamsOverExpansionLimit = (playersAll: Player[]) => {
	const expansionDraft = g.get("expansionDraft"); // Get again, might have changed
	if (
		expansionDraft.phase !== "draft" ||
		expansionDraft.numPerTeam === undefined
	) {
		return playersAll;
	}

	// Keep logic in sync with draft.ts
	const tidsOverLimit = getTidsOverLimit(
		expansionDraft.numPerTeamDrafted,
		expansionDraft.numPerTeam,
	);
	if (tidsOverLimit.length > 0) {
		return playersAll.filter((p) => !tidsOverLimit.includes(p.tid));
	}
	return playersAll;
};

const shouldPauseBeforePick = (action: PicksAction, dp: DraftPick) => {
	const singleUserPickInSpectatorMode =
		g.get("spectator") && action.type === "onePick";
	const pauseForUserPick =
		g.get("userTids").includes(dp.tid) &&
		!local.autoPlayUntil &&
		!singleUserPickInSpectatorMode &&
		action.type !== "untilEnd" &&
		action.type !== "untilPick";

	const pauseForDpid = action.type === "untilPick" && dp.dpid === action.dpid;

	return pauseForUserPick || pauseForDpid;
};

const makeDraftScore = (
	state: DraftRunState,
	tid: number,
	perceive: (p: Player) => Perceived,
	teamOvrDiffs: number[],
) => {
	const { traits, season, prospectInfo } = state;
	const teamTraits = traits.forTeam(tid);
	const rawScore = (p: Player, i: number) =>
		(teamOvrDiffs[i]! + 0.05 * perceive(p).value) ** 40;

	return (p: Player, i: number) =>
		leanDraftScore(
			rawScore(p, i),
			prospectInfo.get(p) ?? prospectInfoOf(p, season),
			teamTraits,
		);
};

const chooseProspect = async (state: DraftRunState, dp: DraftPick) => {
	const { playersAll, perception } = state;

	const teamPlayers = await idb.cache.players.indexGetAll(
		"playersByTid",
		dp.tid,
	);
	const perceive = (p: Player) => perception(dp.tid, p);
	const teamOvrDiffs = getTeamOvrDiffs(teamPlayers, playersAll, perceive);

	return choice(
		playersAll,
		makeDraftScore(state, dp.tid, perceive, teamOvrDiffs),
	);
};

// If there are no players, delete the rest of the picks and draft is done
const refreshUndraftedPlayers = async (state: DraftRunState) => {
	state.playersAll = removePlayersOfTeamsOverExpansionLimit(state.playersAll);

	if (state.playersAll.length > 0) {
		return true;
	}
	for (const dp of state.draftPicks) {
		await idb.cache.draftPicks.delete(dp.dpid);
	}
	state.draftPicks = await getOrder();
	return false;
};

const draftBestProspect = async (state: DraftRunState, dp: DraftPick) => {
	const selection = await chooseProspect(state, dp);

	const pid = selection.pid;
	await selectPlayer(dp, pid);
	state.pids.push(pid);
	state.playersAll = state.playersAll.filter((p) => p !== selection); // Delete from the list of undrafted players
};

// This will actually draft "untilUserOrEnd"
const autoSelectPlayer = async (state: DraftRunState): Promise<void> => {
	if (!state.draftPicks[0]) {
		return;
	}

	if (!(await refreshUndraftedPlayers(state))) {
		return;
	}

	const dp = state.draftPicks[0];

	if (shouldPauseBeforePick(state.action, dp)) {
		return;
	}

	state.draftPicks.shift();

	await draftBestProspect(state, dp);

	if (state.action.type !== "onePick") {
		return autoSelectPlayer(state);
	}
};

const runLockedDraft = async (action: PicksAction) => {
	const pids: number[] = [];

	await lock.set("drafting", true);
	try {
		const state = await createDraftRunState(action, pids);

		await autoSelectPlayer(state);
		return { pids, draftPicks: state.draftPicks };
	} finally {
		await lock.set("drafting", false);
	}
};

/**
 * Simulate draft picks until it's the user's turn or the draft is over.
 *
 * This could be made faster by passing a transaction around, so all the writes for all the picks are done in one transaction. But when calling selectPlayer elsewhere (i.e. in testing or in response to the user's pick), it needs to be sure that the transaction is complete before continuing. So I would need to create a special case there to account for it. Given that this isn't really *that* slow now, that probably isn't worth the complexity. Although... team.rosterAutoSort does precisely this... so maybe it would be a good idea...
 *
 * @memberOf core.draft
 * @param {boolean} onlyOne If true, only do one pick. If false, do all picks until the user's next pick. Default false.
 * @return {Promise.[Array.<Object>, Array.<number>]} Resolves to an array of player IDs who were drafted during this function call, in order.
 */
const runPicks = async (action: PicksAction, conditions?: Conditions) => {
	if (lock.get("drafting")) {
		return [];
	}

	await deliverScoutingBeforePicks();

	// Before any player is loaded, because the reports are written to the players, and a list loaded earlier would not have them and could write an old player back over them
	await ensureAiReports();

	const { pids, draftPicks } = await runLockedDraft(action);

	// Called after either the draft is over or it's the user's pick
	await afterPicks(draftPicks.length === 0, conditions);
	return pids;
};

export default runPicks;
