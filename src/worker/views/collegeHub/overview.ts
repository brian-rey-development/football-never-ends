import type { CollegeRoster, CollegeSeason } from "@fne/college";
import type { SeasonFacts } from "../../core/college/index.ts";
import { shapeAwards } from "./awards.ts";
import { shapeHeadline, shapeTopGames } from "./headline.ts";
import { shapeLeaders } from "./leaders.ts";
import type { Teams } from "./shared.ts";
import { shapeTop25 } from "./standings.ts";
import type { OverviewBody } from "./types.ts";

const TOP_SHOWN = 10;

export const shapeOverview = (
	teams: Teams,
	doc: CollegeSeason,
	facts: SeasonFacts | undefined,
	roster: CollegeRoster | undefined,
): OverviewBody => {
	const awards = shapeAwards(teams, doc, facts);
	return {
		tab: "overview",
		headline: shapeHeadline(teams, doc),
		top: shapeTop25(teams, doc).slice(0, TOP_SHOWN),
		awards,
		games: awards ? [] : shapeTopGames(teams, doc, facts),
		leaders: shapeLeaders(teams, doc, facts, roster),
	};
};
