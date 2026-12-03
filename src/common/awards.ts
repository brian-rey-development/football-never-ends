import { helpers } from "./helpers.ts";
import type {
	Award,
	AwardInfoIndividual,
	AwardInfoTeam,
	PlayerAwardBuiltIn,
} from "./types/awards.ts";
import type { PlayerStatAttr } from "./types/playerFormat.ts";

export const formatTeamNumber = (rank: number) =>
	`${helpers.ordinal(rank)} Team`;

export const formatPlayerAwardName = (
	// This is like PlayerAward but with only the required field specified so it can be used elsewhere easily
	award:
		| {
				type: string;
		  }
		| Pick<PlayerAwardBuiltIn, "name" | "numTeams" | "rank" | "type">,
	{
		groupPrefix,
		hideTeamName,
		includeIndividualRank,
	}: {
		groupPrefix?: string; // Like for conf awards, prefix with conf abbrev
		hideTeamName?: boolean;
		includeIndividualRank?: boolean;
	} = {},
) => {
	if (award.type === undefined) {
		const prefixWithSpace = groupPrefix !== undefined ? `${groupPrefix} ` : "";
		if (award.numTeams === undefined) {
			const suffix =
				includeIndividualRank && award.rank > 1
					? ` (${helpers.ordinal(award.rank)} place)`
					: "";
			return `${prefixWithSpace}${award.name}${suffix}`;
		}

		if (award.numTeams === 1) {
			if (hideTeamName && groupPrefix !== undefined) {
				return groupPrefix;
			}
			return `${prefixWithSpace}${award.name} Team`;
		}

		const prefixAndRank = `${prefixWithSpace}${formatTeamNumber(award.rank)}`;
		if (hideTeamName) {
			return prefixAndRank;
		}

		return `${prefixAndRank} ${award.name}`;
	}

	// For either manually added team awards, or old ones in a league without corresponding awards objects (such as a real players league without all historical data)
	if (award.type.startsWith("First ")) {
		return `1st ${award.type.replace("First ", "")}`;
	}
	if (award.type.startsWith("Second ")) {
		return `2nd ${award.type.replace("Second ", "")}`;
	}
	if (award.type.startsWith("Third ")) {
		return `3rd ${award.type.replace("Third ", "")}`;
	}

	return award.type;
};

export const showStatsByType: Partial<
	Record<Award["showStats"], PlayerStatAttr[]>
> = {
	overall: ["keyStats"],
	defense: ["keyStats"],
	blocking: ["keyStats"],
};

export const leaderAwardCategories = [
	{
		name: "League Passing Leader",
		stat: "pssYds",
	},
	{
		name: "League Rushing Leader",
		stat: "rusYds",
	},
	{
		name: "League Receiving Leader",
		stat: "recYds",
	},
	{
		name: "League Scrimmage Yards Leader",
		stat: "ydsFromScrimmage",
	},
	{
		name: "League Interceptions Leader",
		stat: "defInt",
	},
	{
		name: "League Sacks Leader",
		stat: "defSk",
	},
	{
		name: "League TD Leader",
		stat: "totTD",
	},
] as const;

export const pruneEmptyWinners = (
	awards: (AwardInfoIndividual | AwardInfoTeam)[],
) => {
	return awards.map((award) => {
		if (award.numTeams === undefined) {
			const winner = [...award.winner];

			while (winner.length > 0 && winner.at(-1)?.pid === undefined) {
				winner.pop();
			}

			return {
				...award,
				winner,
			};
		} else {
			const winner = award.winner.map((teamTemp) => {
				const team = [...teamTemp];
				while (team.length > 0 && team.at(-1)?.pid === undefined) {
					team.pop();
				}
				return team;
			});

			return {
				...award,
				winner,
			};
		}
	});
};

export type PlayerAwardBuiltInWithPrefix = PlayerAwardBuiltIn & {
	groupPrefix?: string;
};
