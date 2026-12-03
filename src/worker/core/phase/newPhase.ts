import { PHASE } from "../../../common/constants.ts";
import finalize from "./finalize.ts";
import newPhasePreseason from "./newPhasePreseason.ts";
import newPhaseRegularSeason from "./newPhaseRegularSeason.ts";
import newPhaseAfterTradeDeadline from "./newPhaseAfterTradeDeadline.ts";
import newPhasePlayoffs from "./newPhasePlayoffs.ts";
import newPhaseBeforeDraft from "./newPhaseBeforeDraft.ts";
import newPhaseDraft from "./newPhaseDraft.ts";
import newPhaseAfterDraft from "./newPhaseAfterDraft.ts";
import newPhaseResignPlayers from "./newPhaseResignPlayers.ts";
import newPhaseFreeAgency from "./newPhaseFreeAgency.ts";
import newPhaseFantasyDraft from "./newPhaseFantasyDraft.ts";
import newPhaseExpansionDraft from "./newPhaseExpansionDraft.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import lock from "../../util/lock.ts";
import logEvent from "../../util/logEvent.ts";
import updatePlayMenu from "../../util/updatePlayMenu.ts";
import updateStatus from "../../util/updateStatus.ts";
import type { Conditions } from "../../../common/types/env.ts";
import type { Phase, PhaseReturn } from "../../../common/types/phase.ts";
import { cleanupAutoPlay } from "../league/autoPlay.ts";
import { InvalidPlayoffSettingsError } from "../season/genPlayoffSeries.ts";

// Fantasy draft takes the tids of the teams, playoffs and the draft lottery take whether a live game is in progress
type PhaseExtra = boolean | number[] | undefined;

type PhaseHandler = (
	conditions: Conditions,
	extra: PhaseExtra,
) => Promise<PhaseReturn>;

const startFantasyDraft: PhaseHandler = (conditions, extra) => {
	if (!Array.isArray(extra)) {
		throw new Error("Fantasy draft needs the tids of the teams");
	}
	return newPhaseFantasyDraft(conditions, extra);
};

const PHASE_HANDLERS = new Map<Phase, PhaseHandler>([
	[PHASE.PRESEASON, (conditions) => newPhasePreseason(conditions)],
	[PHASE.REGULAR_SEASON, (conditions) => newPhaseRegularSeason(conditions)],
	[PHASE.AFTER_TRADE_DEADLINE, () => newPhaseAfterTradeDeadline()],
	[PHASE.PLAYOFFS, (c, extra) => newPhasePlayoffs(c, extra === true)],
	[PHASE.DRAFT_LOTTERY, (c, extra) => newPhaseBeforeDraft(c, extra === true)],
	[PHASE.DRAFT, (conditions) => newPhaseDraft(conditions)],
	[PHASE.AFTER_DRAFT, () => newPhaseAfterDraft()],
	[PHASE.RESIGN_PLAYERS, (conditions) => newPhaseResignPlayers(conditions)],
	[PHASE.FREE_AGENCY, () => newPhaseFreeAgency()],
	[PHASE.FANTASY_DRAFT, startFantasyDraft],
	[PHASE.EXPANSION_DRAFT, () => newPhaseExpansionDraft()],
]);

const runPhaseChange = (
	phase: Phase,
	conditions: Conditions,
	extra: PhaseExtra,
) => {
	const handler = PHASE_HANDLERS.get(phase);
	if (!handler) {
		throw new Error(`Unknown phase number ${phase}`);
	}
	return handler(conditions, extra);
};

type ErrorReport = {
	// Rejecting the auto play promise means the error will be logged as unhandled
	rejectAutoPlay: boolean;
	text: string;
	error: Error;
	conditions: Conditions;
};

const handleError = async (report: ErrorReport) => {
	const { rejectAutoPlay, text, error, conditions } = report;
	logEvent(
		{ type: "error", text, saveToDb: false, persistent: true },
		conditions,
	);
	cleanupAutoPlay(rejectAutoPlay ? error : undefined);
	await lock.set("newPhase", false);
	await updatePlayMenu();
	await updateStatus();
};

const handlePhaseChangeError = async (error: Error, conditions: Conditions) => {
	if (error instanceof InvalidPlayoffSettingsError) {
		// Not a bug, the user's settings just don't work for the teams in the league. So tell the user how to fix it, rather than treating it as an unexpected error
		await handleError({
			rejectAutoPlay: false,
			text: `<p>Invalid playoff settings: ${error.message}</p><p>You can change playoff settings on the <a href="${helpers.leagueUrl(["settings"])}">League Settings</a> page.</p>`,
			error,
			conditions,
		});
	} else {
		await handleError({
			rejectAutoPlay: true,
			text: `<p>Critical error during phase change:</p><p>${error.message}</p>`,
			error,
			conditions,
		});
		throw error;
	}
};

const logPhaseInProgress = (conditions: Conditions) => {
	logEvent(
		{
			type: "error",
			text: "Phase change already in progress.",
			saveToDb: false,
		},
		conditions,
	);
};

// Prevent at least some cases of code running twice
const shouldSkipPhase = (phase: Phase, conditions: Conditions) => {
	if (phase === g.get("phase")) {
		return true;
	}
	if (g.get("phase") < 0) {
		throw new Error(
			"Can't call newPhase when expansion/fantasy draft is in progress",
		);
	}
	if (lock.get("newPhase")) {
		logPhaseInProgress(conditions);
		return true;
	}
	return false;
};

// While the lock is held, don't await toUI("realtimeUpdate") from anywhere in the phase change code, or anywhere else that could block setting the newPhase lock to false. Views wait for the newPhase lock to be released before running and newPhase waits for the views to all finish, so that could deadlock.
const changePhaseLocked = async (
	phase: Phase,
	conditions: Conditions,
	extra: PhaseExtra,
) => {
	await lock.set("newPhase", true);

	if (phase !== PHASE.AFTER_TRADE_DEADLINE) {
		// After trade deadline is so fast that it's not worth the flicker, maybe applies to others too sometimes
		await updateStatus("Processing...");
	}
	await updatePlayMenu();

	const result = await runPhaseChange(phase, conditions, extra);
	await finalize(phase, conditions, result);
};

/**
 * Set a new phase of the game.
 *
 * @memberOf core.phase
 * @param {number} phase Numeric phase ID. This should always be one of the PHASE.* variables defined in globals.js.
 * @param {} extra Parameter containing extra info to be passed to phase changing function. Currently only used for newPhaseFantasyDraft.
 * @return {Promise}
 */
const newPhase = async (
	phase: Phase,
	conditions: Conditions,
	extra?: PhaseExtra,
) => {
	if (shouldSkipPhase(phase, conditions)) {
		return;
	}

	try {
		await changePhaseLocked(phase, conditions, extra);
	} catch (error) {
		await handlePhaseChangeError(error, conditions);
	}
};

export default newPhase;
