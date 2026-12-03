import type { Player, PlayerStats } from "../../../common/types/player.ts";
import { getActiveSeasonSelector } from "../../db/merged/players.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import {
	add,
	buildSeasonPool,
	derive,
	type MutableTotals,
	type PoolEntry,
	type PositionConfig,
	type SeasonPool,
	type StatTotals,
} from "@fne/football";

const EMPTY: StatTotals = {};

export const regularRows = (p: Player, season: number) =>
	p.stats.filter((row: PlayerStats) => row.season === season && !row.playoffs);

export const seasonTotals = (p: Player, season: number): StatTotals =>
	derive(regularRows(p, season).reduce<MutableTotals>(add, {}));

export const careerTotals = (p: Player): StatTotals =>
	derive(
		p.stats
			.filter((row: PlayerStats) => !row.playoffs)
			.reduce<MutableTotals>(add, {}),
	);

export const teamsIn = (p: Player, season: number) =>
	[
		...new Set(
			regularRows(p, season).map(
				(row) => g.get("teamInfoCache")[row.tid]?.abbrev ?? "",
			),
		),
	].join(", ");

export const posInSeason = (p: Player, season: number) =>
	p.ratings.findLast((row) => row.season <= season)?.pos ?? p.ratings[0]?.pos;

export const salaryInSeason = (p: Player, season: number) => {
	const contract = p.contracts.findLast(
		(c) => c.start <= season && season < c.start + c.amounts.length,
	);
	return contract ? contract.amounts[season - contract.start] : undefined;
};

const teamTotalsBySeason = (players: Player[], season: number) => {
	const byTid = new Map<number, MutableTotals>();
	for (const p of players) {
		for (const row of regularRows(p, season)) {
			byTid.set(row.tid, add(byTid.get(row.tid) ?? {}, row));
		}
	}
	return new Map([...byTid].map(([tid, t]) => [tid, derive(t)]));
};

const teamContext = (
	p: Player,
	season: number,
	teams: Map<number, StatTotals>,
) => {
	const tids = new Set(regularRows(p, season).map((row) => row.tid));
	return [...tids].reduce<MutableTotals>(
		(acc, tid) => add(acc, teams.get(tid) ?? EMPTY),
		{},
	);
};

const toEntry = (
	p: Player,
	season: number,
	config: PositionConfig,
	teams: Map<number, StatTotals>,
): PoolEntry => {
	const totals = seasonTotals(p, season);
	return {
		pid: p.pid,
		name: `${p.firstName} ${p.lastName}`,
		abbrev: teamsIn(p, season),
		mine: p.tid === g.get("userTid"),
		totals,
		context: { team: teamContext(p, season, teams), league: EMPTY },
		volume: config.volume(totals),
		salary: salaryInSeason(p, season),
	};
};

export const loadPool = async (
	subjectRaw: Player,
	season: number,
	pos: string,
	config: PositionConfig,
): Promise<SeasonPool> => {
	const players = await idb.merged.players.getAll(
		getActiveSeasonSelector(season),
	);
	const teams = teamTotalsBySeason(players, season);
	const atPos = players
		.filter((p) => posInSeason(p, season) === pos && p.pid !== subjectRaw.pid)
		.map((p) => toEntry(p, season, config, teams))
		.filter((entry) => entry.volume > 0);
	const subject = toEntry(subjectRaw, season, config, teams);
	return buildSeasonPool(atPos, subject, config.minVolumeShare);
};
