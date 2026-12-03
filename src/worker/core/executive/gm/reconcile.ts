import type {
	GmExecutive,
	ExecutiveTenure,
	TenureEndReason,
	TenureMark,
} from "../../../../common/executiveTypes.ts";
import type { GenerateInput } from "./generate.ts";
import { isActiveAiTeam } from "../kernel/teams.ts";
import { compareMarks, hasOpenTenure, isOpen } from "../kernel/tenure.ts";

export type ReconcileInput = {
	executives: readonly GmExecutive[];
	teams: GenerateInput["teams"];
	userTids: readonly number[];
	spectator: boolean;
	at: TenureMark;
	// GMs who leave at this mark whatever their team needs, by eid
	dismissed?: ReadonlyMap<number, TenureEndReason>;
};

export type ReconcilePlan = {
	closed: GmExecutive[];
	// GMs whose tenure ended at this very mark, returned to the team they just left
	reopened: GmExecutive[];
	hireTids: number[];
};

const byEid = (a: GmExecutive, b: GmExecutive) => a.eid - b.eid;

// The pressure ends with the job, but when the reviews began is part of its record
const reviewMark = ({ reviewedFrom }: ExecutiveTenure) =>
	reviewedFrom === undefined ? {} : { reviewedFrom };

const closeTenure = (
	tenure: ExecutiveTenure,
	at: TenureMark,
	endReason: TenureEndReason | undefined,
): ExecutiveTenure => ({
	tid: tenure.tid,
	start: tenure.start,
	end: at,
	...(endReason === undefined ? {} : { endReason }),
	...reviewMark(tenure),
});

const closeWhere = (
	gm: GmExecutive,
	at: TenureMark,
	keep: (tenure: ExecutiveTenure) => boolean,
	endReason?: TenureEndReason,
): GmExecutive | undefined => {
	const tenures = gm.tenures.map((tenure) =>
		isOpen(tenure) && !keep(tenure)
			? closeTenure(tenure, at, endReason)
			: tenure,
	);
	const changed = tenures.some((tenure, i) => tenure !== gm.tenures[i]);
	return changed ? { ...gm, tenures } : undefined;
};

const needyTids = (input: ReconcileInput) =>
	new Set(
		input.teams
			.filter((team) => isActiveAiTeam(team, input))
			.map((team) => team.tid),
	);

// Keeps a tenure only on a team that needs a GM and has none yet
const makeClaim = (needy: ReadonlySet<number>, claimed: Set<number>) => {
	return (tenure: ExecutiveTenure) => {
		if (!needy.has(tenure.tid) || claimed.has(tenure.tid)) {
			return false;
		}
		claimed.add(tenure.tid);
		return true;
	};
};

// The cursor alone would call two marks equal across a phase change that logged
// no event, so the phase has to match too
export const isSameMark = (a: TenureMark, b: TenureMark) =>
	a.phase === b.phase && compareMarks(a, b) === 0;

const endedHereOn =
	(tid: number, at: TenureMark) => (tenure: ExecutiveTenure) =>
		tenure.tid === tid &&
		tenure.end !== undefined &&
		tenure.endReason === undefined &&
		isSameMark(tenure.end, at);

// A toggle with nothing logged in between gives the team its previous GM back,
// instead of a new GM and a zero length tenure for each toggle. A GM who was
// fired or retired has an end reason and never comes back this way.
const reopen = (gm: GmExecutive, tid: number, at: TenureMark): GmExecutive => ({
	...gm,
	tenures: gm.tenures.map((tenure) =>
		endedHereOn(tid, at)(tenure)
			? { tid, start: tenure.start, ...reviewMark(tenure) }
			: tenure,
	),
});

const isJobless = (gm: GmExecutive) => !hasOpenTenure(gm);

const returningGm = (
	executives: readonly GmExecutive[],
	tid: number,
	at: TenureMark,
	used: readonly GmExecutive[],
) =>
	executives
		.filter((gm) => gm.role === "gm" && isJobless(gm))
		.toSorted(byEid)
		.find(
			(gm) =>
				!used.some((u) => u.eid === gm.eid) &&
				gm.tenures.some(endedHereOn(tid, at)),
		);

const reopenedFor = (
	executives: readonly GmExecutive[],
	hireTids: readonly number[],
	at: TenureMark,
) => {
	const reopened: GmExecutive[] = [];
	const remaining: number[] = [];
	for (const tid of hireTids) {
		const gm = returningGm(executives, tid, at, reopened);
		if (gm) {
			reopened.push(reopen(gm, tid, at));
		} else {
			remaining.push(tid);
		}
	}
	return { reopened, remaining };
};

// The lowest eid keeps a team that data corruption gave two open GMs
export const planReconcile = (input: ReconcileInput): ReconcilePlan => {
	const needy = needyTids(input);
	const claimed = new Set<number>();
	const keep = makeClaim(needy, claimed);
	const leaves = (gm: GmExecutive) => input.dismissed?.get(gm.eid);
	const closed = input.executives
		.filter((gm) => gm.role === "gm")
		.toSorted(byEid)
		.flatMap((gm) => {
			const reason = leaves(gm);
			return (
				closeWhere(gm, input.at, reason ? () => false : keep, reason) ?? []
			);
		});
	const unclaimed = [...needy]
		.filter((tid) => !claimed.has(tid))
		.toSorted((a, b) => a - b);
	const { reopened, remaining } = reopenedFor(
		input.executives,
		unclaimed,
		input.at,
	);
	return { closed, reopened, hireTids: remaining };
};
