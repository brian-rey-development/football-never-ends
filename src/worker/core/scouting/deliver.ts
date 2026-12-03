import { stepScoutingDay } from "../../../common/scoutingReports.ts";
import { escapeHtml } from "../../../common/escapeHtml.ts";
import type {
	Player,
	ScoutingRequest,
	TeamScouting,
} from "../../../common/types/player.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import logEvent from "../../util/logEvent.ts";
import { isFuzzDisabled } from "./estimate/fuzz.ts";
import { getScoutingLevel, loadScoutingLevels } from "./estimate/levels.ts";
import { advanceAiDay, ensureAiReports } from "./aiSchedule.ts";
import { buildReport } from "./buildReport.ts";
import {
	addReport,
	forgetGone,
	outOfReach,
	readScoutable,
	rememberScouted,
} from "./collegeRows.ts";
import {
	getTeamScouting,
	saveTeamScouting,
	serializeScouting,
	startNewWeek,
} from "./state.ts";

const notify = async (p: Player, tid: number) => {
	const url = helpers.leagueUrl(["player", p.pid]);
	const name = escapeHtml(`${p.firstName} ${p.lastName}`);
	await logEvent({
		type: "scoutingReport",
		text: `Scouting report on <a href="${url}">${name}</a> is ready.`,
		pids: [p.pid],
		tids: [tid],
		showNotification: true,
	});
};

const notifyDropped = async (req: ScoutingRequest) => {
	const p = await readScoutable(req.pid);
	const who = p
		? `<a href="${helpers.leagueUrl(["player", p.pid])}">${escapeHtml(`${p.firstName} ${p.lastName}`)}</a>`
		: "a player";
	await logEvent({
		type: "scoutingReport",
		text: `Scouting report on ${who} could not be completed.`,
		pids: p ? [p.pid] : [],
		tids: [req.tid],
		showNotification: true,
	});
};

// Returns whether a report was written, which it isn't for a player who is gone. Once it is written the request is done, so a notification that fails is only logged and never undoes it.
const deliverOne = async (req: ScoutingRequest) => {
	const p = await readScoutable(req.pid);
	if (!p || outOfReach(p)) {
		return false;
	}

	const report = await buildReport(p, req, getScoutingLevel(req.tid));
	const current = await readScoutable(req.pid);
	if (!current || outOfReach(current) || !(await addReport(current, report))) {
		return false;
	}

	await notify(current, req.tid).catch(console.error);
	return true;
};

const tryDeliver = async (req: ScoutingRequest) => {
	try {
		return await deliverOne(req);
	} catch (error) {
		console.error(`Scouting report on player ${req.pid} failed`, error);
		return false;
	}
};

// One bad player can't be allowed to stall the sim or leave the whole batch to be delivered again, so a request that fails is logged and dropped, and the user is told
const deliverSafely = async (req: ScoutingRequest) => {
	const delivered = await tryDeliver(req);
	if (!delivered) {
		await notifyDropped(req).catch(console.error);
	}
	return delivered;
};

// A dropped request gives its capacity back the way cancelling it would
const refund = (scouting: TeamScouting, req: ScoutingRequest): TeamScouting =>
	req.week === scouting.week
		? { ...scouting, used: Math.max(0, scouting.used - 1) }
		: scouting;

type Progress = { scouting: TeamScouting; delivered: number };

// Saved after every request, because a report that is written and a request that is still pending would be delivered twice. That leaves one window, a save that fails right after a report was written, which delivers that one request again.
const deliverPending = async (
	tid: number,
	scouting: TeamScouting,
	delivered = 0,
): Promise<Progress> => {
	const [req, ...rest] = scouting.pending;
	if (!req) {
		return { scouting, delivered };
	}

	const ok = await deliverSafely(req);
	const remaining = {
		...(ok ? rememberScouted(scouting, req.pid) : refund(scouting, req)),
		pending: rest,
	};
	await saveTeamScouting(tid, remaining);
	return deliverPending(tid, remaining, delivered + (ok ? 1 : 0));
};

const getTeamToSettle = async () => {
	if (isFuzzDisabled()) {
		return;
	}

	const t = await idb.cache.teams.get(g.get("userTid"));
	return t?.scouting ? t : undefined;
};

// Delivers whatever is pending, then moves the state on. Returns whether any report was written.
const settle = (next: (s: TeamScouting) => TeamScouting) =>
	serializeScouting(async () => {
		const t = await getTeamToSettle();
		if (!t) {
			return false;
		}

		const scouting = getTeamScouting(t);
		await loadScoutingLevels([t.tid]);
		const progress = await deliverPending(t.tid, scouting);
		await saveTeamScouting(t.tid, next(progress.scouting));
		return progress.delivered > 0;
	});

const advanceDays = (scouting: TeamScouting): TeamScouting => {
	const step = stepScoutingDay(g.get("phase"), scouting.daysIntoWeek);
	return step.newWeek
		? startNewWeek(scouting)
		: { ...scouting, daysIntoWeek: step.daysIntoWeek };
};

// Called after every simulated day, returns whether any report was delivered. In the offseason days do not start a new week, phases do.
export const advanceDay = async () => {
	const delivered = await settle(advanceDays);
	await advanceAiDay();
	return delivered;
};

// Once a phase, since promotions and departures happen at phase changes
const forgetGoneCollege = () =>
	serializeScouting(async () => {
		const t = await getTeamToSettle();
		if (t) {
			await saveTeamScouting(t.tid, await forgetGone(getTeamScouting(t)));
		}
	});

export const advancePhase = async () => {
	const delivered = await settle(startNewWeek);
	await forgetGoneCollege();
	await ensureAiReports();
	return delivered;
};

// For moments that should not wait for the next day or phase, like before the draft picks
export const deliverNow = () => settle((scouting) => scouting);
