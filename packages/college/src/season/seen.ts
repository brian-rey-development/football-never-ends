import { buildAwards } from "../awards/awards.ts";
import { leadersAfter, leadersOf } from "../stats/leaders.ts";
import type { Person } from "../stats/production.ts";
import type {
	CollegeRanking,
	CollegeSeason,
	CollegeStanding,
	CollegeTeam,
	CollegeWeek,
} from "../types.ts";
import {
	buildPostseason,
	playoffField,
	SEASON_WEEKS,
	TITLE_WEEK,
} from "./postseason.ts";
import { crownChampion, rankTeams } from "./ranking.ts";
import { REGULAR_WEEKS } from "../schedule/schedule.ts";
import { playedGames } from "./seasonState.ts";
import type { SeasonSim } from "./seasonTypes.ts";
import { standingsInOrder } from "./standings.ts";

// What a season shows its readers after a week, worked out from the weeks played so far
export type SeenContext = {
	teams: CollegeTeam[];
	sim: SeasonSim;
	people: ReadonlyMap<number, Person>;
	// The playoff field, which the results through the title games fix for good
	seeds?: number[];
};

// The awards read the same totals, standings and final ranking the close of the season reads, so naming them with the last week names the ones the close will store
const awardsOf = (
	context: SeenContext,
	standings: CollegeStanding[],
	ranking: CollegeRanking,
) =>
	buildAwards({
		people: [...context.people.values()],
		totals: context.sim.totals,
		teams: context.teams,
		standings,
		ranking,
	});

// The leaders after the week, from the ones the document holds when it holds those of the week before
const leadersFor = (
	doc: CollegeSeason,
	context: SeenContext,
	record: CollegeWeek,
) => {
	const { totals } = context.sim;
	const week = record.week;
	if (!doc.leaders || (doc.revealedWeek ?? 0) !== week - 1) {
		return leadersOf(totals, context.people);
	}
	return leadersAfter(doc.leaders, record, totals, context.people);
};

export type Seen = {
	doc: CollegeSeason;
	// Set once the title games fix the field
	seeds?: number[];
};

export const seenThrough = (
	doc: CollegeSeason,
	context: SeenContext,
	record: CollegeWeek,
): Seen => {
	const { teams, sim } = context;
	const week = record.week;
	const played = playedGames(sim.weeks);
	const seeds =
		week < TITLE_WEEK
			? undefined
			: (context.seeds ?? playoffField(teams, played));
	const postseason = buildPostseason(teams, played, week, seeds);
	const ranking = crownChampion(
		rankTeams(teams, played, week),
		postseason?.champion,
	);
	const standings = standingsInOrder(teams, played, REGULAR_WEEKS);
	return {
		seeds,
		doc: {
			...doc,
			revealedWeek: week,
			standings,
			rankings: [...(doc.rankings ?? []), ranking],
			postseason,
			leaders: leadersFor(doc, context, record),
			...(week === SEASON_WEEKS
				? { awards: awardsOf(context, standings, ranking) }
				: {}),
		},
	};
};
