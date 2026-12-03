import type {
	CoachExecutive,
	Executive,
	GmExecutive,
	OwnerExecutive,
} from "../../../../common/executiveTypes.ts";

export const isGm = (person: Executive): person is GmExecutive =>
	person.role === "gm";

export const isOwner = (person: Executive): person is OwnerExecutive =>
	person.role === "owner";

export const isCoach = (person: Executive): person is CoachExecutive =>
	person.role === "coach";
