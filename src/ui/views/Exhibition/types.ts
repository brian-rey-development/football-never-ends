import type {
	ExhibitionTeam,
	ExhibitionGameAttributes,
} from "../../../common/exhibitionTypes.ts";

export type ExhibitionLeague = {
	lid: number;
	name: string;
};

export type ExhibitionLeagueWithSeasons = {
	type: "league";
	lid: number;
	seasonStart: number;
	seasonEnd: number;
};

export const corruptedLeagueMessage =
	"Unable to load seasons from this league. Its data may be missing or corrupted.";

export type ExhibitionTeamAndSettings = {
	gameAttributes: ExhibitionGameAttributes;
	league: ExhibitionLeagueWithSeasons;
	t: ExhibitionTeam;
};

export type OnTeamChange = (
	league: ExhibitionLeagueWithSeasons,
	t: ExhibitionTeam | undefined,
	gameAttributes: ExhibitionGameAttributes,
) => void;

export type GameAttributesInfo =
	| {
			type: "t0" | "t1" | "default";
	  }
	| {
			type: "custom";
			custom: ExhibitionGameAttributes;
	  };

export type CachedTeam = {
	type: "league";
	lid: number;
	season: number;
	tid: number;
};

export type CachedSettings = {
	gameAttributesInfo: GameAttributesInfo;
	healInjuries?: boolean;
	neutralSite: boolean;
	playoffIntensity: boolean;
	swapHomeAway?: boolean;
	teams: [CachedTeam, CachedTeam];
};
