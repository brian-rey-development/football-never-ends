import type {
	CoachExecutive,
	Executive,
	ExecutiveTenure,
	TenureMark,
} from "../../common/executiveTypes.ts";
import { idb } from "../db/idb.ts";
import {
	hireTenure,
	announceHire,
	COACH_FIRED_SCORE,
	coachLink,
	teamLink,
	hasRetired,
	isEmployed,
	reconcileCoordinators,
} from "../core/executive/coach/index.ts";
import {
	serializeExecutiveWrite,
	markNow,
	isCoach,
} from "../core/executive/index.ts";
import g from "../util/g.ts";
import logEvent from "../util/logEvent.ts";
import { toUI } from "../util/toUI.ts";

export type StaffActionResult = { ok: true } | { ok: false; error: string };

const fail = (error: string): StaffActionResult => ({ ok: false, error });
const OK: StaffActionResult = { ok: true };
const NO_SUCH_COACH = "That coach does not exist.";

// Saves the change before the views that show the staff and the market reload, so a page reload cannot undo it
const saveAndRefresh = async () => {
	await idb.cache.flush();
	await toUI("realtimeUpdate", [["team"]]);
};

const userTid = () => (g.get("spectator") ? undefined : g.get("userTid"));

const openTenureOn = (coach: CoachExecutive, tid: number) =>
	coach.tenures.find((t) => t.end === undefined && t.tid === tid);

const coachOf = async (tid: number) =>
	(await idb.cache.executives.getAll())
		.filter(isCoach)
		.find((coach) => openTenureOn(coach, tid) !== undefined);

const closedAsFired = (
	coach: CoachExecutive,
	tenure: ExecutiveTenure,
	at: TenureMark,
): CoachExecutive => ({
	...coach,
	tenures: coach.tenures.map((t) =>
		t === tenure
			? {
					tid: t.tid,
					start: t.start,
					end: at,
					endReason: "fired",
					...(t.reviewedFrom === undefined
						? {}
						: { reviewedFrom: t.reviewedFrom }),
					...(t.rapport === undefined ? {} : { rapport: t.rapport }),
				}
			: t,
	),
});

const fireFor = async (tid: number): Promise<StaffActionResult> => {
	const coach = await coachOf(tid);
	const tenure = coach && openTenureOn(coach, tid);
	if (!coach || !tenure) {
		return fail("The team has no head coach to fire.");
	}
	const at = await markNow();
	await idb.cache.executives.put(closedAsFired(coach, tenure, at));
	await reconcileCoordinators(at);
	await logEvent({
		type: "executiveChange",
		text: `The ${teamLink(tid)} fired head coach ${coachLink(coach)}.`,
		tids: [tid],
		showNotification: false,
		score: COACH_FIRED_SCORE,
	});
	return OK;
};

// The team has no head coach until hireHeadCoach, and nothing fills the job for it before the regular season
export const fireHeadCoach = async (): Promise<StaffActionResult> => {
	const tid = userTid();
	if (tid === undefined) {
		return fail("Only a football team with a user can fire a head coach.");
	}
	const result = await serializeExecutiveWrite(() => fireFor(tid));
	await saveAndRefresh();
	return result;
};

const problemWith = (coach: Executive | undefined) => {
	if (!coach || !isCoach(coach)) {
		return NO_SUCH_COACH;
	}
	if (isEmployed(coach)) {
		return "That coach already has a job.";
	}
	return hasRetired(coach) ? "That coach has retired." : undefined;
};

const hireFor = async (
	tid: number,
	eid: number,
): Promise<StaffActionResult> => {
	const coach = await idb.cache.executives.get(eid);
	const problem = problemWith(coach);
	if (problem) {
		return fail(problem);
	}
	if (await coachOf(tid)) {
		return fail("The team already has a head coach.");
	}
	const hired = coach as CoachExecutive;
	const at = await markNow();
	const next = {
		...hired,
		tenures: [...hired.tenures, hireTenure(tid, at)],
	};
	await idb.cache.executives.put(next);
	await reconcileCoordinators(at);
	await announceHire(tid, next);
	return OK;
};

export const hireHeadCoach = async (
	eid: number,
): Promise<StaffActionResult> => {
	const tid = userTid();
	if (tid === undefined) {
		return fail("Only a football team with a user can hire a head coach.");
	}
	if (!Number.isInteger(eid)) {
		return fail(NO_SUCH_COACH);
	}
	const result = await serializeExecutiveWrite(() => hireFor(tid, eid));
	await saveAndRefresh();
	return result;
};
