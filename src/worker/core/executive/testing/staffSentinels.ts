import type {
	CoachExecutive,
	CoordinatorExecutive,
	OwnerExecutive,
} from "../../../../common/executiveTypes.ts";
import { idb } from "../../../db/idb.ts";
import { isCoach, isCoordinator, isOwner } from "../kernel/roles.ts";
import type { Sentinels } from "./assertNoHiddenFields.ts";

// Imported by tests only. Owners and head coaches hide traits and an archetype the way GMs do, so a view that shows them must pass the same walker.

const BASE = 0.3;
const STEP = 0.000137;
const OFFSET = 0.0000007;
const PLANTED = 3;

const odd = (eid: number, k: number) => BASE + (eid * 17 + k) * STEP + OFFSET;

const plantNumbers = <T extends object>(eid: number, traits: T): T =>
	Object.fromEntries(
		Object.entries(traits).map(([key, value], i) => [
			key,
			typeof value === "number" ? odd(eid, i + 1) : value,
		]),
	) as T;

const sortedByEid = <T extends { eid: number }>(people: readonly T[]) =>
	people.toSorted((a, b) => a.eid - b.eid);

export const currentCoaches = async () =>
	sortedByEid((await idb.cache.executives.getAll()).filter(isCoach));

export const currentOwners = async () =>
	sortedByEid((await idb.cache.executives.getAll()).filter(isOwner));

export const currentCoordinators = async () =>
	sortedByEid((await idb.cache.executives.getAll()).filter(isCoordinator));

const plant = async (
	people: readonly (CoachExecutive | OwnerExecutive | CoordinatorExecutive)[],
) => {
	for (const person of people) {
		await idb.cache.executives.put({
			...person,
			traits: plantNumbers(person.eid, person.traits),
		} as typeof person);
	}
};

export const plantStaffSentinels = async () => {
	// Enough to reach both coordinators of the first teams, who are the ones the views show for the user
	await plant((await currentCoordinators()).slice(0, PLANTED * 2));
	await plant((await currentCoaches()).slice(0, PLANTED));
	await plant((await currentOwners()).slice(0, PLANTED));
};

const isDistinctive = (n: number) =>
	(String(n).split(".")[1]?.length ?? 0) >= 4;

export const sentinelsForStaff = (
	coaches: readonly CoachExecutive[],
	owners: readonly OwnerExecutive[],
	coordinators: readonly CoordinatorExecutive[],
): Sentinels => ({
	tokens: [
		...new Set(
			[...coaches, ...owners, ...coordinators].map((p) => p.archetype),
		),
	],
	strings: [],
	numbers: [...coaches, ...owners, ...coordinators]
		.flatMap((p) => Object.values(p.traits))
		.filter((v): v is number => typeof v === "number" && isDistinctive(v)),
});
