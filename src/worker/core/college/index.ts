import { buildProgress } from "./runtime/buildProgress.ts";
import {
	attach,
	detach,
	listen,
	onDayOver,
	onLeagueOpen,
	onSeasonOver,
	onSettingChange,
	takeDraftClass,
	takeUndrafted,
} from "./runtime/calendar.ts";
import { userPlayers, wasCollegePid } from "./io/edits.ts";
import { currentSeason } from "./ports/enabled.ts";
import { seasonFacts } from "./io/facts.ts";
import { withSeededStream } from "@fne/college";
import { revealAll, revealNextWeek, revealThrough } from "./runtime/reveal.ts";
import { loadSeasonInput, simulateSeason } from "./runtime/season.ts";
import {
	asProspect,
	draftEligible,
	firstDraftYear,
} from "./ports/eligibility.ts";
import draftBridge from "./draft/index.ts";
import { draftBoard, projectedValues } from "./io/projection.ts";
import { inlineService } from "./runtime/service.ts";
import { buildWorld } from "./runtime/world.ts";

export default {
	attach,
	asProspect,
	buildProgress,
	buildWorld,
	currentSeason,
	draft: draftBridge,
	draftBoard,
	draftEligible,
	firstDraftYear,
	detach,
	listen,
	onDayOver,
	onLeagueOpen,
	onSeasonOver,
	onSettingChange,
	projectedValues,
	revealAll,
	revealNextWeek,
	revealThrough,
	seasonFacts,
	service: inlineService,
	takeDraftClass,
	takeUndrafted,
	userPlayers,
	wasCollegePid,
	simulateSeason: async (season: number) =>
		simulateSeason(await loadSeasonInput(season)),
	withSeededStream,
};

export {
	commitPending,
	joinFlush,
	nextCollegePid,
	primePids,
} from "./io/db.ts";
export type { FactGame, SeasonFacts } from "./io/facts.ts";
export {
	exportCollege,
	importCollege,
	type CollegeExport,
} from "./io/portable.ts";
export { jerseyOf } from "./io/portableInput.ts";
export type { BoardPlace } from "./io/projection.ts";
export { collegeOn } from "./ports/enabled.ts";
export { collegeJerseyNumber } from "./ports/jerseys.ts";
export type { BuildProgress } from "./runtime/buildProgress.ts";
