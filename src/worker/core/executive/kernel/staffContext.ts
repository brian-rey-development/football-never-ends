import type {
	CoachExecutive,
	CoachScheme,
	CoachTraits,
	ExecutiveTenure,
	GmExecutive,
	OwnerExecutive,
	OwnerTraits,
} from "../../../../common/executiveTypes.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import { NEUTRAL_COACH_TRAITS } from "./coachSpec.ts";
import { executiveVersion } from "./executiveWrites.ts";
import { getTraitMode } from "./traitMode.ts";
import { NEUTRAL_OWNER_TRAITS } from "./ownerSpec.ts";
import { isCoach, isGm, isOwner } from "./roles.ts";
import { openTenureOf } from "./tenure.ts";

// What the simulation reads about a team's people. In a neutral or off league every owner and coach acts as the norm and no scheme is set, so those leagues keep the results they had before owners and coaches existed.
export type TeamStaff = {
	owner: OwnerExecutive | undefined;
	coach: CoachExecutive | undefined;
	gm: GmExecutive | undefined;
	ownerTraits: OwnerTraits;
	coachTraits: CoachTraits;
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

const build = (
	owners: ReadonlyMap<number, OwnerExecutive>,
	coaches: ReadonlyMap<number, CoachExecutive>,
	gms: ReadonlyMap<number, GmExecutive>,
): StaffContext => {
	const drawn = actsDrawn();
	const cache = new Map<number, TeamStaff>();
	const forTeam = (tid: number) => {
		let staff = cache.get(tid);
		if (staff === undefined) {
			const owner = owners.get(tid);
			const coach = coaches.get(tid);
			staff = {
				owner,
				coach,
				gm: gms.get(tid),
				ownerTraits: drawn && owner ? owner.traits : NEUTRAL_OWNER_TRAITS,
				coachTraits: drawn && coach ? coach.traits : NEUTRAL_COACH_TRAITS,
				scheme: drawn ? coach?.scheme : undefined,
			};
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
	return build(
		indexOpen(people.filter(isOwner)),
		indexOpen(people.filter(isCoach)),
		indexOpen(people.filter(isGm)),
	);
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
