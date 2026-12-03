import type { CollegeSeason } from "@fne/college";
import college from "../../core/college/index.ts";
import type { SeasonFacts } from "../../core/college/index.ts";
import g from "../../util/g.ts";
import { lookup, type Teams } from "../collegeHub/shared.ts";
import { postseasonStories, regularStories } from "./games.ts";
import { recordsOf } from "./records.ts";
import { awardStories, coachStories, rankingStories } from "./season.ts";
import { REGULAR_WEEKS } from "@fne/college";
import type {
	CollegeStory,
	CollegeWire,
	RawStory,
	WirePhase,
} from "../../../common/collegeWireTypes.ts";

export type * from "../../../common/collegeWireTypes.ts";

const newestFirst = (a: RawStory, b: RawStory) =>
	b.week - a.week || b.weight - a.weight;

const phaseOf = (week: number): WirePhase =>
	week === 0 ? "offseason" : week > REGULAR_WEEKS ? "postseason" : "season";

const withPhase = (story: RawStory): CollegeStory => ({
	...story,
	phase: phaseOf(story.week),
});

// Every story of a college season the user has seen, newest first. Only revealed weeks are stored, so nothing here can spoil a result.
export const shapeCollegeWire = (
	teams: Teams,
	doc: CollegeSeason,
	games: SeasonFacts["games"],
): CollegeStory[] => {
	const ctx = { doc, byCtid: lookup(teams), recordOf: recordsOf(games) };
	return [
		...coachStories(ctx, teams),
		...regularStories(ctx, games),
		...rankingStories(ctx),
		...postseasonStories(ctx),
		...awardStories(ctx),
	]
		.sort(newestFirst)
		.map(withPhase);
};

export const loadCollegeWire = async (season: number): Promise<CollegeWire> => {
	if (!g.get("collegeLeague")) {
		return { enabled: false };
	}
	const [teams, stored] = await Promise.all([
		college.service.getTeams(),
		college.service.getSeason(season),
	]);
	if (teams.length === 0) {
		return { enabled: true, season, stories: [] };
	}
	// Before its first week a season has no document, and its offseason hires are already news
	const doc = stored ?? { season, offseasonStep: 0, nextPid: 0 };
	const facts = await college.seasonFacts(season);
	return {
		enabled: true,
		season,
		stories: shapeCollegeWire(teams, doc, facts?.games ?? []),
	};
};
