import type {
	GmExecutive,
	TenureEndReason,
	TenureMark,
} from "../../../../common/executiveTypes.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import { loadBios } from "../text/bios.ts";
import { nextEid } from "../kernel/eids.ts";
import { generateExecutives, generateReplacements } from "./generate.ts";
import { serializeExecutiveWrite } from "../kernel/executiveWrites.ts";
import { foundingMark, repairFounding } from "./founding.ts";
import type { ReviewOutcome } from "../owner/jobSecurity.ts";
import { markNow } from "../kernel/store.ts";
import { isCoach, isGm } from "../kernel/roles.ts";
import { reconcileStaff } from "../coach/reconcileStaff.ts";
import { upgradeCoaches } from "../staff/upgrade.ts";
import { isSameMark, planReconcile, type ReconcilePlan } from "./reconcile.ts";
import { openTenureOf } from "../kernel/tenure.ts";

// A team that just let its GM go hires for the long run, so nobody near retirement
export const REPLACEMENT_MAX_AGE = 58;

const hireInput = async (
	executives: readonly GmExecutive[],
	at: TenureMark,
	maxAge?: number,
) => {
	const leagueGender = g.get("gender");
	return {
		seed: g.get("scoutingSeed"),
		...at,
		bios: await loadBios(leagueGender),
		leagueGender,
		// Owners and coaches share the sequence, so the next eid is past all of them
		firstEid: nextEid(await idb.cache.executives.getAll()),
		...(maxAge === undefined ? {} : { maxAge }),
	};
};

// A league with no GMs yet gets the centered, balanced mix. Later hires are
// drawn one by one so they cannot disturb GMs that already exist.
const generateHires = async (
	hireTids: number[],
	executives: readonly GmExecutive[],
	at: TenureMark,
	maxAge?: number,
) => {
	const common = await hireInput(
		executives,
		executives.length > 0 ? at : foundingMark(at),
		maxAge,
	);
	if (executives.length > 0) {
		return generateReplacements({
			...common,
			tids: hireTids,
			existing: executives,
		});
	}
	return generateExecutives({
		...common,
		teams: await idb.cache.teams.getAll(),
		userTids: g.get("userTids"),
		spectator: g.get("spectator"),
	});
};

const planNow = async (
	executives: readonly GmExecutive[],
	at: TenureMark,
	dismissed?: ReadonlyMap<number, TenureEndReason>,
) =>
	planReconcile({
		executives,
		teams: await idb.cache.teams.getAll(),
		userTids: g.get("userTids"),
		spectator: g.get("spectator"),
		at,
		...(dismissed === undefined ? {} : { dismissed }),
	});

export type SeasonReview = (
	executives: readonly GmExecutive[],
) => Promise<ReviewOutcome>;

export type Departure = {
	gm: GmExecutive;
	tid: number;
	reason: TenureEndReason;
	successor: GmExecutive | undefined;
};

// The first review a job faces also marks the season the reviews count from
const reviewed = (gm: GmExecutive, pressure: number, season: number) => ({
	...gm,
	tenures: gm.tenures.map((tenure) =>
		tenure.end === undefined
			? { ...tenure, pressure, reviewedFrom: tenure.reviewedFrom ?? season }
			: tenure,
	),
});

const reviewChanges = (
	executives: readonly GmExecutive[],
	outcome: ReviewOutcome | undefined,
	season: number,
): GmExecutive[] =>
	executives.flatMap((gm) => {
		const pressure = outcome?.pressure.get(gm.eid);
		const open = openTenureOf(gm);
		const settled =
			open?.pressure === pressure && open?.reviewedFrom !== undefined;
		return pressure === undefined || !open || settled
			? []
			: [reviewed(gm, pressure, season)];
	});

const afterClosing = (
	executives: readonly GmExecutive[],
	closed: readonly GmExecutive[],
) => executives.map((gm) => closed.find((c) => c.eid === gm.eid) ?? gm);

const departuresOf = (
	closed: readonly GmExecutive[],
	hires: readonly GmExecutive[],
	at: TenureMark,
): Departure[] =>
	closed.flatMap((gm) =>
		gm.tenures.flatMap((tenure) =>
			tenure.end && isSameMark(tenure.end, at) && tenure.endReason
				? [
						{
							gm,
							tid: tenure.tid,
							reason: tenure.endReason,
							successor: hires.find((h) => h.tenures[0]?.tid === tenure.tid),
						},
					]
				: [],
		),
	);

// A review hires into the league as it is after the departures, so the archetype it balances against does not count the GM who just left
const hiresFor = (
	plan: ReconcilePlan,
	executives: readonly GmExecutive[],
	at: TenureMark,
	afterReview: boolean,
): Promise<GmExecutive[]> => {
	if (plan.hireTids.length === 0) {
		return Promise.resolve([]);
	}
	return afterReview
		? generateHires(
				plan.hireTids,
				afterClosing(executives, plan.closed),
				at,
				REPLACEMENT_MAX_AGE,
			)
		: generateHires(plan.hireTids, executives, at);
};

// Brings the people a save already holds up to date before anyone is planned around them
const repairStored = async () => {
	const people = await idb.cache.executives.getAll();
	const repaired = [
		...repairFounding(people.filter(isGm)),
		...upgradeCoaches(people.filter(isCoach), g.get("scoutingSeed")),
	];
	if (repaired.length > 0) {
		await idb.cache.executives.putAll(repaired);
	}
};

const reconcile = async (review?: SeasonReview): Promise<Departure[]> => {
	const at = await markNow();
	await repairStored();
	const executives = (await idb.cache.executives.getAll()).filter(isGm);
	const outcome = await review?.(executives);
	const plan = await planNow(executives, at, outcome?.exits);
	// Hiring can fail on the names it has to load, so it comes before the first write and a failure leaves every GM in his job
	const hires = await hiresFor(plan, executives, at, outcome !== undefined);
	const changed = [
		...reviewChanges(executives, outcome, at.season),
		...plan.closed,
		...plan.reopened,
	];
	if (changed.length > 0) {
		await idb.cache.executives.putAll(changed);
	}
	if (hires.length > 0) {
		await idb.cache.executives.addAll(hires);
	}
	await reconcileStaff(at);
	return departuresOf(plan.closed, hires, at);
};

// Runs on league creation, on every load and wherever the user's team, spectator
// mode or a team's disabled state changes, so it brings the GMs in line with the
// teams as they are now and writes nothing when they already are. It shares the
// write queue with the hooks, so a hook's write cannot land between its read and
// its put, and two runs cannot hand out the same eids.
export const ensureExecutives = async (): Promise<void> => {
	await serializeExecutiveWrite(() => reconcile());
};

// The end of season review. It closes the tenures of the GMs the review lets go through the same reconcile that keeps every team staffed, so a team is never left without a GM between the firing and the hire.
export const reviewExecutives = (review: SeasonReview): Promise<Departure[]> =>
	serializeExecutiveWrite(() => reconcile(review));

// For callers that must never fail because of this: a league has to open even
// offline or with a malformed stored executive, and the next call retries.
export const ensureExecutivesSafely = async (): Promise<void> => {
	try {
		await ensureExecutives();
	} catch (error) {
		console.error("Could not reconcile executives", error);
	}
};
