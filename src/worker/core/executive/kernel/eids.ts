import type { Executive } from "../../../../common/executiveTypes.ts";
import { isCoordinator } from "./roles.ts";

// A person's seeded streams are keyed by eid, so coordinators number in a range of their own. Sharing one sequence would renumber every later GM and coach, and with it who gets fired and how a neutral league plays.
export const COORDINATOR_EID_BASE = 1_000_000;

export const nextEid = (people: readonly Executive[]) =>
	Math.max(0, ...people.filter((p) => !isCoordinator(p)).map((p) => p.eid)) + 1;

export const nextCoordinatorEid = (people: readonly Executive[]) =>
	Math.max(
		COORDINATOR_EID_BASE,
		...people.filter(isCoordinator).map((p) => p.eid),
	) + 1;
