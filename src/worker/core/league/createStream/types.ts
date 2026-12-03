import type { Conditions } from "../../../../common/types/env.ts";
import type { Conf, Div } from "../../../../common/types/gameAttributes.ts";
import type {
	Player,
	PlayerWithoutKey,
} from "../../../../common/types/player.ts";
import type {
	RealPlayerPhotos,
	RealTeamInfo,
} from "../../../../common/schemas.ts";
import type {
	Team,
	TeamBasic,
	TeamSeasonWithoutKey,
	TeamStatsWithoutKey,
} from "../../../../common/types/team.ts";
import type {
	LeagueDB,
	LeagueDBStoreNames,
} from "../../../../common/leagueDb.ts";
import type { NewLeagueSettings } from "../../../../common/settingsTypes.ts";
import type { NewLeagueTeam } from "../../../../common/newLeagueTypes.ts";
import type { FaceConfig } from "facesjs";

// The same shape as the type in core/college/io/portable.ts. It is declared here because importing it would pull this file into the import cycles of core/index.ts, and every file that needs these types into them as well.
type Json = string | number | boolean | null | Json[] | { [key: string]: Json };
type JsonObject = { [key: string]: Json };

type CollegeExport = {
	version: 1;
	teams: JsonObject[];
	seasons: JsonObject[];
	weeks: JsonObject[];
	rosters: JsonObject[];
	players: JsonObject[];
};

/** A team as it comes from a league file or the new league screen, before it becomes a team row. */
export type TeamInfo = Omit<TeamBasic, "colors"> & {
	colors?: TeamBasic["colors"];
	popRank?: number;
	disabled?: boolean;
	seasons?: TeamSeasonWithoutKey[];
	stats?: TeamStatsWithoutKey[];
	strategy?: Team["strategy"];
	budget?: Team["budget"];
	draftLottery?: Team["draftLottery"];
	depth?: Team["depth"];
	usePlayers?: boolean;

	// From the team editor of the new league screen, who replace the random players of the team
	players?: CustomTeamPlayer[];
};

export type RealPhotoPlayer = Pick<PlayerWithoutKey, "imgURL" | "srID"> & {
	draft: {
		year: number;
	};
	face?: FaceConfig;
} & (
		| {
				name?: string;
				firstName: string;
				lastName: string;
		  }
		| {
				name: string;
				firstName?: string;
				lastName?: string;
		  }
	);

/** A player as it is in a league file, which can be anywhere from a bare name to a full player row. */
export type PlayerFileRow = RealPhotoPlayer & {
	contractDemand?: unknown;
	injury?: unknown;
};

/** A player from a league file or the new league screen who has no contract yet. He signs his contract demand at the end of league creation, and rookieContract says that contract is a rookie one. */
export type NewLeaguePlayer = PlayerWithoutKey & { rookieContract?: boolean };

/** A player from the team editor of the new league screen */
export type CustomTeamPlayer = Partial<Player> & PlayerFileRow;

/** A row of a league file or the new league screen, whatever store it is for */
export type FileRow = Record<string, unknown>;

/** What a store of a league database holds */
export type StoreRow = LeagueDB[LeagueDBStoreNames]["value"];

export type PreProcessParams = {
	activeTids: number[];
	averagePopulation: number | undefined;
	hasRookieContracts: boolean | undefined;
	noStartingInjuries: boolean;
	realPlayerPhotos: RealPlayerPhotos | undefined;
	realTeamInfo: RealTeamInfo | undefined;
};

/** What the rows of a league file leave for after they are all written */
export type ExtraFromStream = {
	activePlayers: PlayerWithoutKey[];
	college: CollegeExport | undefined;
	hasEvents: boolean;
	teamHasRosterOrder: Set<number>;
};

export type CreateStreamProps = {
	conditions?: Conditions;
	confs: Conf[];
	divs: Div[];
	fromFile: {
		gameAttributes: Record<string, unknown> | undefined;
		hasRookieContracts: boolean;
		maxGid: number | undefined;
		startingSeason: number | undefined;
		teams: TeamInfo[] | undefined;
		version: number | undefined;
	};
	keptKeys: Set<LeagueDBStoreNames>;
	lid: number;
	name: string;
	setLeagueCreationStatus: (status: string) => void;
	settings: NewLeagueSettings;
	shuffleRosters: boolean;
	startingSeasonFromInput: string | undefined;
	teamsFromInput: NewLeagueTeam[];
	tid: number;
};
