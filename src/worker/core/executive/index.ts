export { POSITION_GROUP } from "./kernel/archetypes.ts";
export {
	ATTRIBUTE_CENTER,
	ATTRIBUTE_SPREAD,
} from "./kernel/attributes/engine.ts";
export {
	ageFactor,
	applyIfPositive,
	capCeiling,
	withTraitYears,
} from "./kernel/decisionKnobs.ts";
export { serializeExecutiveWrite } from "./kernel/executiveWrites.ts";
export {
	jobRecord,
	type JobRecord,
	loadJobSeasons,
} from "./kernel/jobRecord.ts";
export {
	type CoachingExecutive,
	isCoach,
	isCoaching,
	isDc,
	isGm,
	isOc,
	isOwner,
} from "./kernel/roles.ts";
export { markNow } from "./kernel/store.ts";
export { openTenureOf, yearsInRole } from "./kernel/tenure.ts";
export {
	type ExecutiveKnobs,
	type TeamTraits,
	type TraitContext,
} from "./kernel/traits.ts";
export { runHook } from "./hooks/index.ts";
export { resetExecutiveState } from "./hooks/resetExecutiveState.ts";
export { drawExecutiveName, executiveNameKey } from "./text/names.ts";
