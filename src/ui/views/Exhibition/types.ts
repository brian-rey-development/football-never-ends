import type { OffenseScheme } from "../../../common/executiveTypes.ts";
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

export type EngineChoice = {
	kind: "sampled" | "field";
	playbooks: [OffenseScheme, OffenseScheme];
	// Left out by settings saved before games could be coached
	calls?: { team: 0 | 1; side: "watch" | "offense" | "defense" | "both" };
};

export type CachedSettings = {
	gameAttributesInfo: GameAttributesInfo;
	healInjuries?: boolean;
	engine?: EngineChoice;
	neutralSite: boolean;
	playoffIntensity: boolean;
	swapHomeAway?: boolean;
	teams: [CachedTeam, CachedTeam];
};
