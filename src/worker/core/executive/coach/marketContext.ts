import type {
	CoachExecutive,
	Executive,
	TenureMark,
} from "../../../../common/executiveTypes.ts";
import { idb } from "../../../db/idb.ts";
import { ATTRIBUTE_CENTER } from "../kernel/attributes/engine.ts";
import { isOwner } from "../kernel/roles.ts";
import { loadJobSeasons, type JobSeason } from "../kernel/jobRecord.ts";
import {
	loadCollegeCandidates,
	type CollegeProgramRef,
} from "./collegeSource.ts";
import { inPool } from "./pool.ts";
import { openTenureOn } from "../kernel/tenure.ts";

// What a team with a vacancy looks for
export type TeamNeed = {
	// The owner's ambition, which makes a proven record count for more
	ambition: number;
	// Mean age of the roster, undefined when it could not be read
	meanAge: number | undefined;
};

export type MarketContext = {
	// Pro seasons of the coaches in the pool, by eid
	seasons: ReadonlyMap<number, JobSeason[]>;
	teams: ReadonlyMap<number, TeamNeed>;
	college: readonly CollegeProgramRef[];
};

export const NEUTRAL_NEED: TeamNeed = {
	ambition: ATTRIBUTE_CENTER,
	meanAge: undefined,
};

export const EMPTY_MARKET: MarketContext = {
	seasons: new Map(),
	teams: new Map(),
	college: [],
};

const meanAgeOf = async (tid: number, season: number) => {
	const players = await idb.cache.players.indexGetAll("playersByTid", tid);
	return players.length === 0
		? undefined
		: players.reduce((sum, p) => sum + (season - p.born.year), 0) /
				players.length;
};

const needOf = async (
	people: readonly Executive[],
	tid: number,
	season: number,
): Promise<TeamNeed> => {
	const owner = people
		.filter(isOwner)
		.find((o) => openTenureOn(o, tid) !== undefined);
	return {
		ambition: owner?.traits.ambition ?? ATTRIBUTE_CENTER,
		meanAge: await meanAgeOf(tid, season),
	};
};

const seasonsOfPool = async (pool: readonly CoachExecutive[]) =>
	new Map(
		await Promise.all(
			pool
				.filter((coach) => coach.tenures.length > 0)
				.map(
					async (coach) =>
						[coach.eid, await loadJobSeasons(coach.tenures)] as const,
				),
		),
	);

// Reads what the market needs once, so the hiring itself is pure
export const loadMarket = async (
	people: readonly Executive[],
	tids: readonly number[],
	at: TenureMark,
): Promise<MarketContext> => {
	const pool = people.filter(
		(p): p is CoachExecutive => p.role === "coach" && inPool(p, at.season),
	);
	const teams = await Promise.all(
		tids.map(
			async (tid) => [tid, await needOf(people, tid, at.season)] as const,
		),
	);
	return {
		seasons: await seasonsOfPool(pool),
		teams: new Map(teams),
		college: tids.length > 0 ? await loadCollegeCandidates() : [],
	};
};
