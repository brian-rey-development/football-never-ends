import type {
	CoachExecutive,
	CoordinatorExecutive,
	DcExecutive,
	Executive,
	GmExecutive,
	OcExecutive,
	OwnerExecutive,
} from "../../../../common/executiveTypes.ts";

export const isGm = (person: Executive): person is GmExecutive =>
	person.role === "gm";

export const isOwner = (person: Executive): person is OwnerExecutive =>
	person.role === "owner";

export const isCoach = (person: Executive): person is CoachExecutive =>
	person.role === "coach";

export const isOc = (person: Executive): person is OcExecutive =>
	person.role === "oc";

export const isDc = (person: Executive): person is DcExecutive =>
	person.role === "dc";

export const isCoordinator = (
	person: Executive,
): person is CoordinatorExecutive => isOc(person) || isDc(person);

export type CoachingExecutive = CoachExecutive | CoordinatorExecutive;

export const isCoaching = (person: Executive): person is CoachingExecutive =>
	isCoach(person) || isCoordinator(person);

// The people the user can sit down with, which leaves the coordinators out
export type MeetingPerson = Exclude<Executive, CoordinatorExecutive>;
