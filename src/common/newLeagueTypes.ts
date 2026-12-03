import type { Player } from "./types/player.ts";
import type { ExhibitionTeam } from "./exhibitionTypes.ts";

export type PopulationFactor =
	| "random"
	| "randomWeighted"
	| "smallest"
	| "largest";

// Keep in sync with BASIC_TEAM_KEYS
export type NewLeagueTeam = {
	tid: number;
	region: string;
	name: string;
	abbrev: string;
	pop: number;
	popRank: number;
	stadiumCapacity?: number;
	imgURL?: string;
	imgURLSmall?: string;
	colors?: [string, string, string];
	srID?: string;
	disabled?: boolean;
	jersey?: string;
	cid: number;
	did: number;

	// From UpsertTeamModal
	players?: Player[];
	usePlayers?: boolean;
	seasonInfo?: ExhibitionTeam["seasonInfo"];
	season?: number;
};

export type NewLeagueTeamWithoutRank = Omit<NewLeagueTeam, "popRank">;
