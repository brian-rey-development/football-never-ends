import { PHASE } from "../../common/constants.ts";
import g from "../util/g.ts";
import lock from "../util/lock.ts";
import { toUI } from "../util/toUI.ts";
import type { Conditions } from "../../common/types/env.ts";
import { clearMockDraft, runMockDraft, saveDraftBoard } from "./draftBoard.ts";
import afterPicks from "../core/draft/afterPicks.ts";
import getOrder from "../core/draft/getOrder.ts";
import { selectPlayer } from "../core/draft/selectPlayer.ts";
import newPhase from "../core/phase/newPhase.ts";
import { requestReport } from "../core/scouting/requests.ts";
import { cancelReport } from "../core/scouting/requests.ts";

const draftUser = async (pid: number, conditions: Conditions) => {
	if (lock.get("drafting")) {
		return;
	}

	const draftPicks = await getOrder();
	const dp = draftPicks[0];

	if (dp && g.get("userTids").includes(dp.tid)) {
		const selected = await selectPlayer(dp, pid);
		if (selected) {
			draftPicks.shift();
			await afterPicks(draftPicks.length === 0, conditions);
		}
	}
};

const startFantasyDraft = async (tids: number[], conditions: Conditions) => {
	await newPhase(PHASE.FANTASY_DRAFT, conditions, tids);
};

// The page shows capacity, pending and delivered reports, so refresh it after a change
const requestScoutingReport = async (pid: number) => {
	const result = await requestReport(pid);
	await toUI("realtimeUpdate", [["scoutingReport"]]);
	return result;
};

const cancelScoutingReport = async (pid: number) => {
	const result = await cancelReport(pid);
	await toUI("realtimeUpdate", [["scoutingReport"]]);
	return result;
};

export const draftApi = {
	draftUser,
	startFantasyDraft,
	saveDraftBoard,
	runMockDraft,
	clearMockDraft,
	requestScoutingReport,
	cancelScoutingReport,
};

type DraftApi = typeof draftApi;

declare module "@fne/contract" {
	interface WorkerMainApi extends DraftApi {}
}
