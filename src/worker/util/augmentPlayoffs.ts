import { DEFAULT_TEAM_COLORS } from "../../common/constants.ts";
import type {
	PlayInTournament,
	PlayoffSeries,
	PlayoffSeriesTeam,
	PlayoffSeriesTeamAugmented,
} from "../../common/types/playoffs.ts";
import hasTies from "../core/season/hasTies.ts";
import { idb } from "../db/idb.ts";
import g from "./g.ts";

const getAugmentTeam = async (season: number) => {
	const teamSeasons = await idb.merged.teamSeasons.getAll({ season });

	const ties = hasTies(season);
	const otl = g.get("otl", season);

	return (team: PlayoffSeriesTeam): PlayoffSeriesTeamAugmented => {
		const t = g.get("teamInfoCache")[team.tid];
		const teamSeason = teamSeasons.find((ts) => ts.tid === team.tid);

		const info = teamSeason?.abbrev
			? {
					abbrev: teamSeason.abbrev,
					region: teamSeason.region,
					imgURL: teamSeason.imgURL,
					imgURLSmall: teamSeason.imgURLSmall,
				}
			: {
					abbrev: t?.abbrev ?? "",
					region: t?.region ?? "",
					imgURL: t?.imgURL,
					imgURLSmall: t?.imgURLSmall || team.imgURLSmall,
				};

		const regularSeason = teamSeason
			? {
					won: teamSeason.won,
					lost: teamSeason.lost,
					tied: ties ? teamSeason.tied : undefined,
					otl: otl ? teamSeason.otl : undefined,
				}
			: {
					won: 0,
					lost: 0,
					tied: ties ? 0 : undefined,
					otl: otl ? 0 : undefined,
				};

		return {
			...team,
			...info,
			regularSeason,
			colors:
				(teamSeason ? teamSeason.colors : team.colors) ?? DEFAULT_TEAM_COLORS,
		};
	};
};

// Returns a copy of series with team info and regular season records added to each team
export const augmentSeries = async (
	series: PlayoffSeries["series"],
	season: number = g.get("season"),
) => {
	const augmentTeam = await getAugmentTeam(season);

	return series.map((round) =>
		round.map(({ away, home, ...matchup }) => {
			return {
				...matchup,
				home: augmentTeam(home),
				away: away ? augmentTeam(away) : undefined,
			};
		}),
	);
};

// Like augmentSeries, but for play-in tournaments
export const augmentPlayIns = async (
	playIns: PlayInTournament[],
	season: number = g.get("season"),
) => {
	const augmentTeam = await getAugmentTeam(season);

	const augmentMatchup = ({
		away,
		home,
		...matchup
	}: PlayInTournament[number]) => {
		return {
			...matchup,
			home: augmentTeam(home),
			away: augmentTeam(away),
		};
	};

	type MatchupAugmented = ReturnType<typeof augmentMatchup>;

	return playIns.map(
		([matchup0, matchup1, matchup2]):
			| [MatchupAugmented, MatchupAugmented]
			| [MatchupAugmented, MatchupAugmented, MatchupAugmented] => {
			if (matchup2 === undefined) {
				return [augmentMatchup(matchup0), augmentMatchup(matchup1)];
			}

			return [
				augmentMatchup(matchup0),
				augmentMatchup(matchup1),
				augmentMatchup(matchup2),
			];
		},
	);
};
