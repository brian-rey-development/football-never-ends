import type { RealTeamInfo } from "../../../../common/schemas.ts";
import { applyRealTeamInfo } from "../../../../common/applyRealTeamInfo.ts";
import processPlayerNewLeague from "../processPlayerNewLeague.ts";
import type {
	FileRow,
	NewLeaguePlayer,
	PlayerFileRow,
	PreProcessParams,
} from "./types.ts";

type RealInfoTarget = Parameters<typeof applyRealTeamInfo>[0];

type ScheduledEventRow = {
	type: string;
	season: number;
	info: { teams?: RealInfoTarget[]; pop?: number } & RealInfoTarget;
};

// These objects have auto incrementing primary keys that aren't referenced by anything else, so it's safe to delete them when importing, and also prevents any issues from people manually editing league files and accidentally repeating a primary key, resulting in the latest one overwriting any earlier ones
const PRIMARY_KEYS_TO_DELETE: Record<string, string> = {
	messages: "mid",
	playerFeats: "fid",
	scheduledEvents: "id",
	teamSeasons: "rid",
	teamStats: "rid",
};

const expansionDraftTeams = (event: ScheduledEventRow) =>
	event.type === "expansionDraft" ? (event.info.teams ?? []) : [];

const setPopulation = (event: ScheduledEventRow, averagePopulation: number) => {
	for (const t of expansionDraftTeams(event)) {
		t.pop = averagePopulation;
	}
	if (event.type === "teamInfo" && event.info.pop !== undefined) {
		event.info.pop = averagePopulation;
	}
};

// This is not really needed, since applyRealTeamInfo is called again in processScheduledEvents. It's just to make it look more normal in the database, for when I eventually build a GUI editor for scheduled events.
const setRealTeamInfo = (
	event: ScheduledEventRow,
	realTeamInfo: RealTeamInfo,
) => {
	for (const t of expansionDraftTeams(event)) {
		applyRealTeamInfo(t, realTeamInfo, event.season);
	}
	if (event.type === "teamInfo") {
		applyRealTeamInfo(event.info, realTeamInfo, event.season);
	}
};

const processScheduledEvent = (
	x: FileRow,
	{
		averagePopulation,
		realTeamInfo,
	}: Pick<PreProcessParams, "averagePopulation" | "realTeamInfo">,
) => {
	const event = x as ScheduledEventRow;
	if (averagePopulation !== undefined) {
		setPopulation(event, averagePopulation);
	}
	if (realTeamInfo) {
		setRealTeamInfo(event, realTeamInfo);
	}
	return x;
};

// A hand-made file can leave out the pick of a draft pick, which is 0 until the draft order is set
const fillDraftPick = (x: FileRow) => {
	x.pick = typeof x.pick === "number" ? x.pick : 0;
	return x;
};

const PROCESSORS: Record<
	string,
	(x: FileRow, params: PreProcessParams) => FileRow
> = {
	draftPicks: fillDraftPick,
	scheduledEvents: processScheduledEvent,
};

/** Completes a row of a league file, for the stores that have something to fill in. */
export const preProcessRow = (
	key: string,
	x: FileRow,
	params: PreProcessParams,
): FileRow => {
	const primaryKeyToDelete = PRIMARY_KEYS_TO_DELETE[key];
	if (primaryKeyToDelete !== undefined) {
		delete x[primaryKeyToDelete];
	}

	return PROCESSORS[key]?.(x, params) ?? x;
};

export const preProcessPlayer = (
	x: FileRow,
	params: PreProcessParams,
): Promise<NewLeaguePlayer> =>
	processPlayerNewLeague({ ...params, p: x as PlayerFileRow });
