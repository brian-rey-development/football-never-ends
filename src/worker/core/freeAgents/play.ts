import { PHASE } from "../../../common/constants.ts";
import autoSign from "./autoSign.ts";
import decreaseDemands from "./decreaseDemands.ts";
import g from "../../util/g.ts";
import * as sim from "../../util/sim.ts";
import updatePlayMenu from "../../util/updatePlayMenu.ts";
import updateStatus from "../../util/updateStatus.ts";
import { toUI } from "../../util/toUI.ts";
import helpers from "../../util/helpers.ts";
import type { SimRun } from "../../util/sim.ts";
import type { Conditions } from "../../../common/types/env.ts";
import { recomputeLocalUITeamOvrs } from "../../util/recomputeLocalUITeamOvrs.ts";
import setGameAttributes from "../league/setGameAttributes.ts";
import newPhase from "../phase/newPhase.ts";
import { advanceDay } from "../scouting/deliver.ts";
import betweenAiTeams from "../trade/betweenAiTeams.ts";

// This is called when there are no more days to play, either due to the user's request (e.g. 1 week) elapsing or at the end of free agency.
const finishPlaying = async (run: SimRun, conditions: Conditions) => {
	await run.finish();
	await updatePlayMenu();

	// Check to see if free agency is over
	if (g.get("daysLeft") <= 0) {
		await newPhase(PHASE.PRESEASON, conditions);
	}
};

const runDayEvents = async () => {
	await decreaseDemands();
	await autoSign();
	await setGameAttributes({
		daysLeft: g.get("daysLeft") - 1,
	});
	return advanceDay();
};

const settleDay = async (reportDelivered: boolean) => {
	await toUI("realtimeUpdate", [
		reportDelivered ? ["playerMovement", "scoutingReport"] : ["playerMovement"],
	]);
	await recomputeLocalUITeamOvrs();
	await updateStatus(helpers.daysLeft(true));
	await betweenAiTeams();
};

// This is called if there are remaining days to simulate
const simulateOneDay = async (
	run: SimRun,
	numDays: number,
	conditions: Conditions,
) => {
	const reportDelivered = await runDayEvents();

	if (g.get("daysLeft") > 0 && numDays > 0) {
		await settleDay(reportDelivered);
		await playDays(run, numDays - 1, conditions);
	} else {
		if (reportDelivered) {
			await toUI("realtimeUpdate", [["scoutingReport"]]);
		}
		await finishPlaying(run, conditions);
	}
};

// Simulates one day, then calls itself for the next day, until run is finished
async function playDays(run: SimRun, numDays: number, conditions: Conditions) {
	// Keep playing, unless a stop was requested
	if (numDays > 0 && run.shouldContinue()) {
		await simulateOneDay(run, numDays, conditions);
	} else {
		// If this is the last day, update play menu
		await finishPlaying(run, conditions);
	}
}

/**
 * Simulates one or more days of free agency, if no other sim is running.
 *
 * @memberOf core.freeAgents
 * @param {number} numDays An integer representing the number of days to be simulated. If numDays is larger than the number of days remaining, then all of free agency will be simulated up until the preseason starts.
 */
const play = async (numDays: number, conditions: Conditions) => {
	await sim.run(async (run) => {
		await updatePlayMenu();
		await playDays(run, numDays, conditions);
	});
};

export default play;
