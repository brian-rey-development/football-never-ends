import type {
	CoachExecutive,
	OwnerExecutive,
} from "../../../../common/executiveTypes.ts";
import { idb } from "../../../db/idb.ts";
import { isCoach, isOwner } from "../kernel/roles.ts";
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

export const plantStaffSentinels = async () => {
	for (const coach of (await currentCoaches()).slice(0, PLANTED)) {
		await idb.cache.executives.put({
			...coach,
			traits: plantNumbers(coach.eid, coach.traits),
		});
	}
	for (const owner of (await currentOwners()).slice(0, PLANTED)) {
		await idb.cache.executives.put({
			...owner,
			traits: plantNumbers(owner.eid, owner.traits),
		});
	}
};

const isDistinctive = (n: number) =>
	(String(n).split(".")[1]?.length ?? 0) >= 4;

export const sentinelsForStaff = (
	coaches: readonly CoachExecutive[],
	owners: readonly OwnerExecutive[],
): Sentinels => ({
	tokens: [...new Set([...coaches, ...owners].map((p) => p.archetype))],
	strings: [],
	numbers: [...coaches, ...owners]
		.flatMap((p) => Object.values(p.traits))
		.filter((v): v is number => typeof v === "number" && isDistinctive(v)),
});
