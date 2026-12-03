import type { Phase } from "../../../../common/types/phase.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import { actualPhase } from "../../../util/actualPhase.ts";
import type { RecordLine } from "./facts.ts";
import { lastSeasonOf, weekOf } from "./week.ts";

export type TeamContext = {
	tid: number;
	region: string;
	season: number;
	phase: Phase;
	week: number;
	current?: RecordLine;
	lastSeason?: RecordLine;
};

export const recordOf = async (
	tid: number,
	season: number,
): Promise<RecordLine | undefined> => {
	const row = await idb.cache.teamSeasons.indexGet("teamSeasonsBySeasonTid", [
		season,
		tid,
	]);
	return row === undefined
		? undefined
		: { won: row.won, lost: row.lost, tied: row.tied };
};

const gamesIn = (record: RecordLine | undefined) =>
	record === undefined ? 0 : record.won + record.lost + (record.tied ?? 0);

const optional = <K extends string, V>(key: K, value: V | undefined) =>
	value === undefined ? {} : { [key]: value };

// A phase change runs before g.phase moves, so those callers pass their phase
export const loadTeamContext = async (
	tid: number,
	phase: Phase = actualPhase(),
): Promise<TeamContext | undefined> => {
	const team = await idb.cache.teams.get(tid);
	if (team === undefined) {
		return undefined;
	}
	const season = g.get("season");
	const current = await recordOf(tid, season);
	const lastSeason = await recordOf(tid, lastSeasonOf(season, phase));
	const base = { tid, region: team.region, season, phase };
	return {
		...base,
		week: weekOf(phase, gamesIn(current)),
		...optional("current", current),
		...optional("lastSeason", lastSeason),
	};
};
