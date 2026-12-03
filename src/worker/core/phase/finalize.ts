import { PHASE } from "../../../common/constants.ts";
import { idb } from "../../db/idb.ts";
import local from "../../util/local.ts";
import lock from "../../util/lock.ts";
import * as sim from "../../util/sim.ts";
import { toUI } from "../../util/toUI.ts";
import updatePhase from "../../util/updatePhase.ts";
import updatePlayMenu from "../../util/updatePlayMenu.ts";
import updateStatus from "../../util/updateStatus.ts";
import updateUnreadMessages from "../../util/updateUnreadMessages.ts";
import g from "../../util/g.ts";
import logEvent from "../../util/logEvent.ts";
import type { Conditions } from "../../../common/types/env.ts";
import type { Phase, PhaseReturn } from "../../../common/types/phase.ts";
import type { UpdateEvent } from "../../../common/types/updateEvents.ts";
import { getGlobalSettings } from "../../util/getGlobalSettings.ts";
import { processScheduledEvents } from "./processScheduledEvents.ts";
import { autoPlayStopsAt, cleanupAutoPlay } from "../league/autoPlay.ts";
import autoPlay from "../league/autoPlay.ts";
import setGameAttributes from "../league/setGameAttributes.ts";
import { advancePhase } from "../scouting/deliver.ts";
import { loadUserScoutingLevel } from "../scouting/estimate/levels.ts";

type Redirect = NonNullable<PhaseReturn["redirect"]>;

const save = async () => {
	if (idb.cache.dirty) {
		await updateStatus("Saving...");
		await idb.cache.flush();
	}
};

// Fill only in preseason, because not much changes before then. Flush on other phase changes only outside of auto play, except never for trade deadline one cause who cares
const saveForPhase = async (phase: Phase) => {
	if (phase === PHASE.PRESEASON) {
		await save();
		await idb.cache.fill();
		return true;
	}
	if (!local.autoPlayUntil && phase !== PHASE.AFTER_TRADE_DEADLINE) {
		await save();
		return true;
	}
	return false;
};

const updateEventsForPhase = (
	updateEvents: UpdateEvent[],
	reportDelivered: boolean,
) => {
	updateEvents.push("newPhase");
	if (reportDelivered) {
		updateEvents.push("scoutingReport");
	}
};

// Redirect if no auto play and if the user wants this redirect
const shouldRedirectToNewURL = async (
	phase: Phase,
	redirect: PhaseReturn["redirect"],
) => {
	if (redirect !== undefined && !local.autoPlayUntil) {
		const globalSettings = await getGlobalSettings();

		if (globalSettings.phaseChangeRedirects.includes(phase)) {
			return true;
		}
	}
	return false;
};

const logRedirectLink = async (redirect: Redirect) => {
	if (!local.autoPlayUntil) {
		await logEvent({
			type: "info",
			text: `<a href="${redirect.url}">${redirect.text}</a>`,
			saveToDb: false,
		});
	}
};

// await is needed on these toUI calls, otherwise when auto playing two quick phase updates could happen in a row, and then the worker view might not be called until the phase has advanced twice, and then some updateEvents checks for a specific newPhase phase might be missed
const sendRealtimeUpdate = async (
	redirectToNewURL: boolean,
	redirect: PhaseReturn["redirect"],
	updateEvents: UpdateEvent[],
	conditions: Conditions,
) => {
	if (redirectToNewURL && redirect !== undefined) {
		await toUI("realtimeUpdate", [updateEvents, redirect.url], conditions);
		// This will refresh the url above inadvertently, because there is no way currently to say "refresh tabs except the one in conditions"
		await toUI("realtimeUpdate", [updateEvents]);
		return;
	}

	await toUI("realtimeUpdate", [updateEvents]);
	if (redirect !== undefined) {
		await logRedirectLink(redirect);
	}
};

const finishAutoPlay = async (
	autoPlayUntil: NonNullable<typeof local.autoPlayUntil>,
	saved: boolean,
) => {
	if (!saved) {
		await save();
		await updateStatus();
	}
	console.log(
		`Auto play done in ${(Date.now() - autoPlayUntil.start) / 1000} seconds`,
	);
	cleanupAutoPlay();
	await updatePlayMenu();
};

const continueAutoPlay = async (
	phase: Phase,
	saved: boolean,
	conditions: Conditions,
) => {
	// Save a reference, since local.autoPlayUntil might be cleared during an await below, if the user stops auto play
	const autoPlayUntil = local.autoPlayUntil;
	if (!autoPlayUntil) {
		return;
	}
	if (autoPlayStopsAt(autoPlayUntil, g.get("season"), phase)) {
		await finishAutoPlay(autoPlayUntil, saved);
	} else {
		await autoPlay(conditions);
	}
};

const PHASES_WITH_SCHEDULED_EVENTS: Phase[] = [
	PHASE.PRESEASON,
	PHASE.DRAFT_LOTTERY,
	PHASE.FREE_AGENCY,
];

// Needs to be here rather than in newPhasePreseason so g.season is set correctly and wrapped game attributes will therefore update correctly.
const runScheduledEvents = async (phase: Phase, conditions: Conditions) => {
	if (PHASES_WITH_SCHEDULED_EVENTS.includes(phase)) {
		await processScheduledEvents(g.get("season"), phase, conditions);
	}
};

// Set phase before saving to database. Levels are snapshotted per phase, so everything after this reads the new phase's snapshot
const commitPhase = async (phase: Phase) => {
	await setGameAttributes({ phase });
	await loadUserScoutingLevel();
	const reportDelivered = await advancePhase();

	const saved = await saveForPhase(phase);

	await lock.set("newPhase", false);
	updatePhase();
	await updateUnreadMessages();

	// If we're still simming games during a trade deadline phase change, no need to update status/menu because the next game will invalidate it. This removes some flicker
	if (phase !== PHASE.AFTER_TRADE_DEADLINE || !sim.isActive()) {
		await updatePlayMenu();
		await updateStatus();
	}
	return { reportDelivered, saved };
};

/**
 * Common tasks run after a new phrase is set.
 *
 * This updates the phase, executes a callback, and (if necessary) updates the UI. It should only be called from one of the NewPhase* functions defined below.
 *
 * @memberOf core.phase
 * @param {number} phase Integer representing the new phase of the game (see other functions in this module).
 * @param {string=} url Optional URL to pass to api.realtimeUpdate for redirecting on new phase. If undefined, then the current page will just be refreshed.
 * @param {Array.<string>=} updateEvents Array of strings.
 * @return {Promise}
 */
const finalize = async (
	phase: Phase,
	conditions: Conditions,
	{ redirect, updateEvents = [] }: PhaseReturn,
) => {
	const { reportDelivered, saved } = await commitPhase(phase);
	updateEventsForPhase(updateEvents, reportDelivered);

	await runScheduledEvents(phase, conditions);
	const redirectToNewURL = await shouldRedirectToNewURL(phase, redirect);
	await sendRealtimeUpdate(
		redirectToNewURL,
		redirect,
		updateEvents,
		conditions,
	);
	await continueAutoPlay(phase, saved, conditions);
};

export default finalize;
