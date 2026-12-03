import type { BuildProgress, SeasonFacts } from "../core/college/index.ts";
import type { CollegeRoster, CollegeSeason } from "@fne/college";
import type { UpdateEvent } from "../../common/types/updateEvents.ts";
import type { RouteParams } from "@fne/contract";
import college from "../core/college/index.ts";
import { SEASON_WEEKS } from "@fne/college";
import { defineView } from "../util/defineView.ts";
import g from "../util/g.ts";
import { validateSeason } from "../util/processInputs.ts";
import { draftPreview, type DraftPreview } from "./collegeDraftClass.ts";
import {
	COLLEGE_TABS,
	type CollegeBody,
	type CollegeTab,
} from "./collegeHub/types.ts";
import { ranksOf } from "./collegeHub/shared.ts";
import { shapeOverview } from "./collegeHub/overview.ts";
import { shapePostseason } from "./collegeHub/postseason.ts";
import { shapeRankings } from "./collegeHub/rankings.ts";
import { shapeScores } from "./collegeHub/scores.ts";
import { shapeStandings } from "./collegeHub/standings.ts";
import type { Teams } from "./collegeHub/shared.ts";

type CollegeReady = {
	enabled: true;
	building: false;
	season: number;
	revealedWeek: number;
	totalWeeks: number;
	programs: number;
	conferences: number;
	gamesPlayed: number;
	seasons: number[];
	body: CollegeBody;
};

export type CollegeData =
	| { enabled: false }
	// Nothing to show for the season. It is known when it is one the world has played or is about to play
	| {
			enabled: true;
			building: true;
			season: number;
			seasons: number[];
			known: boolean;
			// How far a build that is running has come
			progress?: BuildProgress;
	  }
	| CollegeReady;

const DEFAULT_TAB: CollegeTab = "overview";
const PREVIEW_SIZE = 8;

const validateTab = (tab: string | undefined): CollegeTab =>
	COLLEGE_TABS.find((known) => known === tab) ?? DEFAULT_TAB;

const processInputs = (params: RouteParams<"college">) => ({
	season: validateSeason(params.season),
	tab: validateTab(params.tab),
});

type Sources = {
	teams: Teams;
	doc: CollegeSeason;
	facts: SeasonFacts | undefined;
	roster: CollegeRoster | undefined;
	// The newest season a page can show, which a page on an older season still offers
	latest?: number;
	draftClass?: DraftPreview;
};

const bodyOf = (tab: CollegeTab, src: Sources): CollegeBody => {
	const { teams, doc, facts, roster } = src;
	switch (tab) {
		case "overview":
			return {
				...shapeOverview(teams, doc, facts, roster),
				draftClass: src.draftClass,
			};
		case "scores":
			return shapeScores(teams, doc, facts);
		case "standings":
			return {
				tab,
				groups: shapeStandings(teams, doc, ranksOf(doc)),
			};
		case "rankings":
			return shapeRankings(teams, doc, facts);
		case "postseason":
			return shapePostseason(teams, doc);
	}
};

const gamesPlayedOf = (doc: CollegeSeason) =>
	(doc.standings ?? []).reduce((sum, row) => sum + row.won, 0);

// The pro league's own seasons start later than the college world's, which arrives with played seasons behind it
export const shapeSeasons = (teams: Teams, latest: number) => {
	const played = teams.flatMap((t) => t.history.map((line) => line.season));
	return [...new Set([latest, ...played])].sort((a, b) => b - a);
};

const shapeCollege = (
	season: number,
	tab: CollegeTab,
	src: Sources,
): CollegeReady => ({
	enabled: true,
	building: false,
	season,
	revealedWeek: src.doc.revealedWeek ?? 0,
	totalWeeks: SEASON_WEEKS,
	programs: src.teams.length,
	conferences: new Set(src.teams.map((t) => t.conference)).size,
	gamesPlayed: gamesPlayedOf(src.doc),
	seasons: shapeSeasons(src.teams, Math.max(season, src.latest ?? season)),
	body: bodyOf(tab, src),
});

const shouldLoad = (
	updateEvents: ReadonlySet<UpdateEvent>,
	inputs: { season: number; tab: CollegeTab },
	prevInputs: { season: number; tab: CollegeTab } | undefined,
) =>
	updateEvents.has("firstRun") ||
	updateEvents.has("gameSim") ||
	updateEvents.has("newPhase") ||
	updateEvents.has("collegeWorld") ||
	inputs.season !== prevInputs?.season ||
	inputs.tab !== prevInputs?.tab;

const unplayed = (season: number): CollegeSeason => ({
	season,
	offseasonStep: 0,
	nextPid: 0,
});

const NEEDS_FACTS: ReadonlySet<CollegeTab> = new Set([
	"overview",
	"scores",
	"rankings",
]);

const running = () => {
	const progress = college.buildProgress();
	return progress ? { progress } : {};
};

const loadCollege = async (
	season: number,
	tab: CollegeTab,
): Promise<CollegeData> => {
	if (!g.get("collegeLeague")) {
		return { enabled: false };
	}
	const [teams, stored, roster] = await Promise.all([
		college.service.getTeams(),
		college.service.getSeason(season),
		college.service.getRoster(season),
	]);
	const latest = g.get("season");
	const seasons = shapeSeasons(teams, latest);
	const known = seasons.includes(season);
	// A season with rosters and no document has not played its first week
	const doc = stored ?? (roster ? unplayed(season) : undefined);
	if (teams.length === 0 || !doc || !known) {
		return {
			enabled: true,
			building: true,
			season,
			seasons,
			known,
			...running(),
		};
	}
	const facts = NEEDS_FACTS.has(tab)
		? await college.seasonFacts(season)
		: undefined;
	const draftClass =
		tab === DEFAULT_TAB ? await draftPreview(season, PREVIEW_SIZE) : undefined;
	const src = { teams, doc, facts, roster, latest, draftClass };
	return shapeCollege(season, tab, src);
};

export default defineView({
	id: "college",
	processInputs,
	load: ({ inputs, updateEvents, prevInputs }) =>
		shouldLoad(updateEvents, inputs, prevInputs)
			? loadCollege(inputs.season, inputs.tab)
			: undefined,
});
