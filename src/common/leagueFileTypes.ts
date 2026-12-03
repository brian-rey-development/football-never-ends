import type { NewLeagueTeamWithoutRank } from "./newLeagueTypes.ts";
import type { GameAttributesLeagueWithHistory } from "./types/gameAttributes.ts";
import type { TeamSeasonWithoutKey } from "./types/team.ts";

export type LeagueFileTeam = NewLeagueTeamWithoutRank & {
	seasons?: TeamSeasonWithoutKey[];
};

export type BasicInfo = {
	gameAttributes?: Partial<GameAttributesLeagueWithHistory>;
	meta?: unknown;
	startingSeason?: number;
	version?: number;
	teams?: LeagueFileTeam[];
	players?: unknown[]; // Only with includePlayersInBasicInfo
	keys: Set<string>;
	maxGid: number;
	hasRookieContracts: boolean;
	name?: string;
};
