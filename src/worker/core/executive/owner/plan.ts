import { PHASE } from "../../../../common/constants.ts";
import type {
	OwnerPlan,
	OwnerPlanTerm,
} from "../../../../common/executiveTypes.ts";
import type { TeamSeason } from "../../../../common/types/team.ts";
import { idb } from "../../../db/idb.ts";

// A rebuild is the only plan that outlasts the season it starts in, because a roster does not turn over in one year
const REBUILD_SEASONS = 2;
// A rebuild agreed late in a season starts the next one and runs two, so it still covers a season two years after the talk, and one more row is read as margin
const PLAN_LOOKBACK = REBUILD_SEASONS + 1;

// Agreed before the regular season starts, a plan covers that season. Agreed later, it is too late to change this season's goals, so it starts with the next one.
export const planTermFor = (
	direction: OwnerPlan,
	season: number,
	phase: number,
): OwnerPlanTerm => {
	const from = phase <= PHASE.PRESEASON ? season : season + 1;
	return {
		direction,
		from,
		through: direction === "rebuild" ? from + REBUILD_SEASONS - 1 : from,
	};
};

const covers = (term: OwnerPlanTerm, season: number) =>
	term.from <= season && season <= term.through;

// A plan written before terms existed covered its own season and the next one
const legacyTerm = (row: TeamSeason | undefined): OwnerPlanTerm | undefined =>
	row?.ownerPlan === undefined
		? undefined
		: { direction: row.ownerPlan, from: row.season, through: row.season + 1 };

// The most recently agreed plan that still covers the season wins, since a later talk replaces an earlier one
export const activePlanTerm = async (
	tid: number,
	season: number,
): Promise<OwnerPlanTerm | undefined> => {
	const rows = await idb.cache.teamSeasons.indexGetAll(
		"teamSeasonsByTidSeason",
		[
			[tid, season - PLAN_LOOKBACK],
			[tid, season],
		],
	);
	const agreed = rows
		.toSorted((a, b) => b.season - a.season)
		.map((row) => row.ownerPlanTerm)
		.find((term) => term !== undefined && covers(term, season));
	if (agreed) {
		return agreed;
	}
	const legacy = rows
		.filter((row) => row.season === season || row.season === season - 1)
		.toSorted((a, b) => b.season - a.season)
		.map(legacyTerm)
		.find((term) => term !== undefined && covers(term, season));
	return legacy;
};
