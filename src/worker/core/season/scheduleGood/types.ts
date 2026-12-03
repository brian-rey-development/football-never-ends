import type { GameAttributesLeague } from "../../../../common/types/gameAttributes.ts";

export type MyTeam = {
	seasonAttrs: {
		cid: number;
		did: number;
	};
	tid: number;
};

export type NewScheduleGoodSettings = {
	divs: GameAttributesLeague["divs"];
	numGames: GameAttributesLeague["numGames"];
	numGamesConf: GameAttributesLeague["numGamesConf"];
	numGamesDiv: GameAttributesLeague["numGamesDiv"];
};

export const LEVELS = ["div", "conf", "other"] as const;

export type TeamsByLevel = Record<Level, MyTeam[]>;

export type Level = (typeof LEVELS)[number];
export type Matchup = [number, number];

export type NumGamesTargets = {
	// Number of games played against every single team in (div: same division; conf: same conference but not same division; other: not in same conference)
	perTeam: Record<Level, number>;

	// Number of total games that need to be played in the div/conf/other, but can't be spread evenly across all teams
	excess: Record<Level, number>;
};

export type NumGamesTargetsByDid = Record<number, NumGamesTargets>;

export type TeamsGroupedByDid = Record<number, TeamsByLevel>;

export type PlannedTargets = {
	teamsGroupedByDid: TeamsGroupedByDid;
	numGamesTargetsByDid: NumGamesTargetsByDid;
};
