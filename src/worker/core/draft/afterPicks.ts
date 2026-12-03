import { PHASE, PLAYER } from "../../../common/constants.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import local from "../../util/local.ts";
import { toUI } from "../../util/toUI.ts";
import updatePlayMenu from "../../util/updatePlayMenu.ts";
import updatePhase from "../../util/updatePhase.ts";
import updateStatus from "../../util/updateStatus.ts";
import logEvent from "../../util/logEvent.ts";
import lock from "../../util/lock.ts";
import type { Conditions } from "../../../common/types/env.ts";
import { getNumPlayersTradedAwayNormalizedAll } from "../player/getNumPlayersTradedAwayNormalized.ts";
import finalize from "../expansionDraft/finalize.ts";
import { normalizeContractDemands } from "../freeAgents/normalizeContractDemands.ts";
import setGameAttributes from "../league/setGameAttributes.ts";
import newPhase from "../phase/newPhase.ts";
import addToFreeAgents from "../player/addToFreeAgents.ts";

// Undrafted players become free agents
const releaseFantasyDraftLeftovers = async () => {
	const playersUndrafted = await idb.cache.players.indexGetAll(
		"playersByTid",
		PLAYER.UNDRAFTED,
	);

	const numPlayersTradedAwayNormalized =
		await getNumPlayersTradedAwayNormalizedAll();
	for (const p of playersUndrafted) {
		// Players who were on a team before the fantasy draft still have their contracts, which end now
		addToFreeAgents(p, numPlayersTradedAwayNormalized, undefined);
	}
	await idb.cache.players.putAll(playersUndrafted);
	await normalizeContractDemands({
		type: "freeAgentsOnly",
	});

	// Swap back in normal draft class
	const players = await idb.cache.players.indexGetAll(
		"playersByTid",
		PLAYER.UNDRAFTED_FANTASY_TEMP,
	);
	for (const p of players) {
		p.tid = PLAYER.UNDRAFTED;
	}
	await idb.cache.players.putAll(players);
};

const moveToNextPhaseAfterSpecialDraft = async (currentPhase: number) => {
	await lock.set("newPhase", false);

	// Refresh draft results without redirecting away
	await toUI("realtimeUpdate", [["playerMovement"]]);

	// After refreshing, clear results
	local.fantasyDraftResults = [];

	// This is a bit of a race condition. Should not be changing g.get("phase") outside of newPhase lock, cause user taking some action (navigating to a new page or whatever) could see weird results. But it's needed currently for updating the UI with the results of the fantasy/expansion draft.
	await setGameAttributes({
		phase: g.get("nextPhase"),
		nextPhase: undefined,
	});

	if (currentPhase === PHASE.EXPANSION_DRAFT) {
		await finalize();
	}

	// Do this after unlocking newPhase or it messes up the menu
	updatePhase();
	await updatePlayMenu();
	await updateStatus();
};

// Finishing the expansion/fantasy draft is similar to a phase change, so use newPhase lock
const finishSpecialDraft = async (
	currentPhase: number,
	conditions: Conditions,
) => {
	if (lock.get("newPhase")) {
		logEvent(
			{
				type: "error",
				text: "Phase change already in progress.",
				saveToDb: false,
			},
			conditions,
		);
		return;
	}
	try {
		await lock.set("newPhase", true);

		// Fantasy draft special case!
		if (currentPhase === PHASE.FANTASY_DRAFT) {
			await releaseFantasyDraftLeftovers();
		}
	} finally {
		await moveToNextPhaseAfterSpecialDraft(currentPhase);
	}
};

const afterPicks = async (draftOver: boolean, conditions: Conditions = {}) => {
	if (!draftOver) {
		await updatePlayMenu();
		await toUI("realtimeUpdate", [["playerMovement"]]);
		return;
	}

	await setGameAttributes({
		numDraftPicksCurrent: undefined,
	});

	const currentPhase = g.get("phase");

	if (
		currentPhase !== PHASE.FANTASY_DRAFT &&
		currentPhase !== PHASE.EXPANSION_DRAFT
	) {
		await newPhase(PHASE.AFTER_DRAFT, conditions);
		return;
	}

	await finishSpecialDraft(currentPhase, conditions);
};

export default afterPicks;
