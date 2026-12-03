import { PHASE } from "../../../common/constants.ts";
import g from "../../util/g.ts";
import local from "../../util/local.ts";
import lock from "../../util/lock.ts";
import type { Conditions } from "../../../common/types/env.ts";
import type { Phase } from "../../../common/types/phase.ts";
import { idb } from "../../db/idb.ts";
import { choice } from "../../../common/random.ts";
import runPicks from "../draft/runPicks.ts";
import start from "../expansionDraft/start.ts";
import freeAgentsPlay from "../freeAgents/play.ts";
import gamePlay from "../game/play.ts";
import newPhase from "../phase/newPhase.ts";
import getDaysLeftSchedule from "../season/getDaysLeftSchedule.ts";
import expandVote from "../team/expandVote.ts";
import relocateVote from "../team/relocateVote.ts";
import switchTo from "../team/switchTo.ts";

// No newPhase call is triggered after expansion/fantasy draft, so this runs first
const finishExpansionOrFantasyDraft = async (
	currentPhase: Phase,
	conditions: Conditions,
) => {
	if (currentPhase === PHASE.EXPANSION_DRAFT) {
		if (g.get("expansionDraft").phase === "protection") {
			await start();
		}
		if (g.get("expansionDraft").phase === "draft") {
			await runPicks({ type: "untilEnd" }, conditions);
		}
	} else if (currentPhase === PHASE.FANTASY_DRAFT) {
		await runPicks({ type: "untilEnd" }, conditions);
	}
};

// If game over and user's team is disabled, need to pick a new team or there will be errors
const pickNewTeamIfUserTeamDisabled = async () => {
	if (!g.get("gameOver")) {
		return;
	}

	const t = await idb.cache.teams.get(g.get("userTid"));
	if (!t || t.disabled) {
		// If multi team mode was enabled, a new team would have already been picked in team.disable(). So go with a random team here.
		const teams = (await idb.cache.teams.getAll()).filter((t) => !t.disabled);
		if (teams.length === 0) {
			throw new Error("No active teams");
		}
		await switchTo(choice(teams).tid);
	}
};

const runAutoRelocate = () =>
	relocateVote({
		override: false,
		realign: g.get("autoRelocateRealign"),
		rebrandTeam: g.get("autoRelocateRebrand"),
		userVote: Math.random() < 0.5,
	});

const runAutoRelocateAndExpand = async (conditions: Conditions) => {
	if (g.get("autoRelocate")) {
		await runAutoRelocate();
	}

	if (g.get("autoExpand")) {
		await expandVote(
			{ override: false, userVote: Math.random() < 0.5 },
			conditions,
		);
	}
};

const advanceFromDraftLottery = async (conditions: Conditions) => {
	const type = g.get("repeatSeason")?.type;
	if (type === "playersAndRosters" || g.get("forceHistoricalRosters")) {
		await newPhase(PHASE.PRESEASON, conditions);
	} else if (type === "players") {
		await newPhase(PHASE.RESIGN_PLAYERS, conditions);
	} else {
		await newPhase(PHASE.DRAFT, conditions);
	}
};

const advanceFromDraft = async (conditions: Conditions) => {
	if (g.get("draftType") === "freeAgents") {
		await newPhase(PHASE.AFTER_DRAFT, conditions);
	} else {
		await runPicks({ type: "untilEnd" }, conditions);
	}
};

type PhaseAdvancer = (conditions: Conditions) => Promise<void> | void;

const playRestOfRegularSeason: PhaseAdvancer = async (conditions) => {
	const numDays = await getDaysLeftSchedule();
	await gamePlay(numDays, conditions);
};

// Purposely call without await, to break up the promise chain. Otherwise the promise chain uses too much memory after many seasons (like 50+)
const startFreeAgencyDays: PhaseAdvancer = (conditions) => {
	freeAgentsPlay(g.get("daysLeft"), conditions);
};

const newPhaseAdvancer =
	(next: Phase): PhaseAdvancer =>
	(conditions) =>
		newPhase(next, conditions);

const PHASE_ADVANCERS: Partial<Record<Phase, PhaseAdvancer>> = {
	[PHASE.PRESEASON]: newPhaseAdvancer(PHASE.REGULAR_SEASON),
	[PHASE.REGULAR_SEASON]: playRestOfRegularSeason,
	[PHASE.AFTER_TRADE_DEADLINE]: playRestOfRegularSeason,
	[PHASE.PLAYOFFS]: (conditions) => gamePlay(100, conditions),
	[PHASE.DRAFT_LOTTERY]: advanceFromDraftLottery,
	[PHASE.DRAFT]: advanceFromDraft,
	[PHASE.AFTER_DRAFT]: newPhaseAdvancer(PHASE.RESIGN_PLAYERS),
	[PHASE.RESIGN_PLAYERS]: newPhaseAdvancer(PHASE.FREE_AGENCY),
	[PHASE.FREE_AGENCY]: startFreeAgencyDays,
};

const advanceFromPhase = async (
	currentPhase: Phase,
	conditions: Conditions,
) => {
	const advance = PHASE_ADVANCERS[currentPhase];
	if (!advance) {
		throw new Error(`Unknown phase: ${currentPhase}`);
	}
	await advance(conditions);
};

// Depending on phase, initiate action that will lead to the next phase
const autoPlay = async (conditions: Conditions = {}) => {
	await finishExpansionOrFantasyDraft(g.get("phase"), conditions);
	await pickNewTeamIfUserTeamDisabled();
	await runAutoRelocateAndExpand(conditions);

	// In case anything above changed it
	await advanceFromPhase(g.get("phase"), conditions);
};

export default autoPlay;

export const cleanupAutoPlay = (error?: Error) => {
	if (local.autoPlayUntil) {
		if (error) {
			local.autoPlayUntil.reject(error);
		} else {
			local.autoPlayUntil.resolve();
		}
		local.autoPlayUntil = undefined;
		void lock.updateWorkerBusy();
	}
};

// Whether auto play should stop when it reaches this season and phase
export const autoPlayStopsAt = (
	autoPlayUntil: NonNullable<typeof local.autoPlayUntil>,
	season: number,
	phase: Phase,
) => {
	return (
		autoPlayUntil.season < season ||
		(autoPlayUntil.season === season && autoPlayUntil.phase <= phase)
	);
};

const registerAutoPlay = (season: number, phase: Phase) => {
	const { promise, reject, resolve } = Promise.withResolvers<void>();

	local.autoPlayUntil = {
		reject,
		resolve,
		phase,
		season,
		start: Date.now(),
	};
	void lock.updateWorkerBusy();
	return promise;
};

export const startAutoPlay = (
	season: number,
	phase: Phase,
	conditions: Conditions,
) => {
	cleanupAutoPlay();
	const promise = registerAutoPlay(season, phase);

	autoPlay(conditions);

	// Do this rather than awaiting autoPlay because autoPlay promise chain gets too big (see freeAgents.play call)
	return promise;
};
