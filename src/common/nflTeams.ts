import { afcEastTeams } from "./nflTeams/afcEast.ts";
import { afcNorthTeams } from "./nflTeams/afcNorth.ts";
import { afcSouthTeams } from "./nflTeams/afcSouth.ts";
import { afcWestTeams } from "./nflTeams/afcWest.ts";
import { nfcEastTeams } from "./nflTeams/nfcEast.ts";
import { nfcNorthTeams } from "./nflTeams/nfcNorth.ts";
import { nfcSouthTeams } from "./nflTeams/nfcSouth.ts";
import { nfcWestTeams } from "./nflTeams/nfcWest.ts";
import type { NflTeam } from "./nflTeams/types.ts";

export const NFL_SR_PREFIX = "nfl:";

export const NFL_TEAMS: NflTeam[] = [
	...afcEastTeams,
	...afcNorthTeams,
	...afcSouthTeams,
	...afcWestTeams,
	...nfcEastTeams,
	...nfcNorthTeams,
	...nfcSouthTeams,
	...nfcWestTeams,
];

export const nflTeamBySrID = (srID: string | undefined) =>
	srID?.startsWith(NFL_SR_PREFIX)
		? NFL_TEAMS.find((t) => `${NFL_SR_PREFIX}${t.abbrev}` === srID)
		: undefined;
