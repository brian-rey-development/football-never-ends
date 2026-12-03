import type { TeamSeasonWithoutKey } from "../../../common/types/team.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";

const WEIGHT_BY_SEASONS_AGO = new Map([
	[2, 0.25],
	[1, 0.5],
	[0, 0.75],
]);

export const getNumPlayersTradedAwayNormalized = (
	teamSeasons: TeamSeasonWithoutKey[],
	season: number,
) => {
	let numPlayersTradedAwayNormalized = 0;
	for (const teamSeason of teamSeasons) {
		const weight = WEIGHT_BY_SEASONS_AGO.get(season - teamSeason.season);
		if (weight !== undefined) {
			numPlayersTradedAwayNormalized +=
				teamSeason.numPlayersTradedAway * weight;
		}
	}

	return numPlayersTradedAwayNormalized;
};

export const getNumPlayersTradedAwayNormalizedAll = async () => {
	const season = g.get("season");
	const teamSeasons = await idb.cache.teamSeasons.indexGetAll(
		"teamSeasonsBySeasonTid",
		[[season - 2], [season, "Z"]],
	);
	const teamSeasonsByTid = Object.groupBy(teamSeasons, (row) => row.tid);

	const numPlayersTradedAwayNormalized: Record<number, number> = {};
	const teams = await idb.cache.teams.getAll();
	for (const t of teams.filter((team) => !team.disabled)) {
		numPlayersTradedAwayNormalized[t.tid] = getNumPlayersTradedAwayNormalized(
			teamSeasonsByTid[t.tid] ?? [],
			season,
		);
	}

	return numPlayersTradedAwayNormalized;
};
