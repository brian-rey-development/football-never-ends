import { last } from "@fne/kernel";
import type { PlanPosition } from "../roster/positionPlan.ts";
import type { CollegePlayer } from "../types.ts";
import type { Person } from "./production.ts";

// What a person line of a season is made from
export type PersonSource = CollegePlayer & {
	firstName: string;
	lastName: string;
};

export const toPerson = (p: PersonSource): Person => ({
	pid: p.pid,
	name: `${p.firstName} ${p.lastName}`,
	pos: last(p.ratings).pos as PlanPosition,
	ctid: p.collegeCareer!.ctid,
});
