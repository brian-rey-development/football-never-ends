import type {
	CoachExecutive,
	CoachScheme,
	CoachTraits,
	DcExecutive,
	DcTraits,
	ExecutiveTenure,
	GmExecutive,
	OcExecutive,
	OcTraits,
	OwnerExecutive,
	OwnerTraits,
} from "../../../../common/executiveTypes.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import { NEUTRAL_COACH_TRAITS } from "./coachSpec.ts";
import { NEUTRAL_DC_TRAITS, NEUTRAL_OC_TRAITS } from "./coordinatorSpec.ts";
import { executiveVersion } from "./executiveWrites.ts";
import { getTraitMode } from "./traitMode.ts";
import { NEUTRAL_OWNER_TRAITS } from "./ownerSpec.ts";
import { isCoach, isDc, isGm, isOc, isOwner } from "./roles.ts";
import { openTenureOf } from "./tenure.ts";

// What the simulation reads about a team's people. A missing coordinator acts as the norm on his side. In a neutral or off league every owner and coach acts as the norm and no scheme is set, so those leagues keep the results they had before owners and coaches existed.
export type TeamStaff = {
	owner: OwnerExecutive | undefined;
	coach: CoachExecutive | undefined;
	gm: GmExecutive | undefined;
	ownerTraits: OwnerTraits;
	coachTraits: CoachTraits;
	ocTraits: OcTraits;
	dcTraits: DcTraits;
	scheme: CoachScheme | undefined;
};

export type StaffContext = {
	forTeam: (tid: number) => TeamStaff;
};

const EMPTY_STAFF: TeamStaff = {
	owner: undefined,
	coach: undefined,
	gm: undefined,
	ownerTraits: NEUTRAL_OWNER_TRAITS,
	coachTraits: NEUTRAL_COACH_TRAITS,
	ocTraits: NEUTRAL_OC_TRAITS,
	dcTraits: NEUTRAL_DC_TRAITS,
	scheme: undefined,
};

const actsDrawn = () => getTraitMode() === "drawn";

const indexOpen = <P extends { tenures: readonly ExecutiveTenure[] }>(
	people: readonly P[],
) => {
	const byTid = new Map<number, P>();
	for (const person of people) {
		const open = openTenureOf(person);
		if (open && !byTid.has(open.tid)) {
			byTid.set(open.tid, person);
		}
	}
	return byTid;
};

type Seats = {
	owners: ReadonlyMap<number, OwnerExecutive>;
	coaches: ReadonlyMap<number, CoachExecutive>;
	gms: ReadonlyMap<number, GmExecutive>;
	ocs: ReadonlyMap<number, OcExecutive>;
	dcs: ReadonlyMap<number, DcExecutive>;
};

// Each coordinator owns the scheme of one side and the head coach's preference covers a side without one. A team without a head coach has none
const schemeOf = (seats: Seats, tid: number): CoachScheme | undefined => {
	const preferred = seats.coaches.get(tid)?.scheme;
	return (
		preferred && {
			offense: seats.ocs.get(tid)?.scheme ?? preferred.offense,
			defense: seats.dcs.get(tid)?.scheme ?? preferred.defense,
		}
	);
};

const actingTraits = <T>(
	drawn: boolean,
	person: { traits: T } | undefined,
	neutral: T,
): T => (drawn && person ? person.traits : neutral);

const teamStaff = (seats: Seats, tid: number, drawn: boolean): TeamStaff => {
	const owner = seats.owners.get(tid);
	const coach = seats.coaches.get(tid);
	return {
		owner,
		coach,
		gm: seats.gms.get(tid),
		ownerTraits: actingTraits(drawn, owner, NEUTRAL_OWNER_TRAITS),
		coachTraits: actingTraits(drawn, coach, NEUTRAL_COACH_TRAITS),
		ocTraits: actingTraits(drawn, seats.ocs.get(tid), NEUTRAL_OC_TRAITS),
		dcTraits: actingTraits(drawn, seats.dcs.get(tid), NEUTRAL_DC_TRAITS),
		scheme: drawn ? schemeOf(seats, tid) : undefined,
	};
};

const build = (seats: Seats): StaffContext => {
	const drawn = actsDrawn();
	const cache = new Map<number, TeamStaff>();
	const forTeam = (tid: number) => {
		let staff = cache.get(tid);
		if (staff === undefined) {
			staff = teamStaff(seats, tid, drawn);
			cache.set(tid, staff);
		}
		return staff;
	};
	return { forTeam };
};

const EMPTY_STAFF_CONTEXT: StaffContext = { forTeam: () => EMPTY_STAFF };

let memo: { key: string; context: Promise<StaffContext> } | undefined;

const keyNow = () =>
	[g.get("lid"), executiveVersion(), getTraitMode()].join("|");

const read = async (): Promise<StaffContext> => {
	const people = await idb.cache.executives.getAll();
	return build({
		owners: indexOpen(people.filter(isOwner)),
		coaches: indexOpen(people.filter(isCoach)),
		gms: indexOpen(people.filter(isGm)),
		ocs: indexOpen(people.filter(isOc)),
		dcs: indexOpen(people.filter(isDc)),
	});
};

// Memoized until the next executive write, so a game day, the draft or a free agency pass reads the store once whatever number of teams ask. A failed read is not kept, so the next caller reads the store again.
export const loadStaffContext = (): Promise<StaffContext> => {
	const key = keyNow();
	if (memo?.key !== key) {
		const context: Promise<StaffContext> = read().catch((error: unknown) => {
			console.error("Could not read the staff, using neutral ones", error);
			if (memo?.context === context) {
				memo = undefined;
			}
			return EMPTY_STAFF_CONTEXT;
		});
		memo = { key, context };
	}
	return memo.context;
};

export const clearStaffContext = () => {
	memo = undefined;
};
