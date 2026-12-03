import { makeSeededRandom, ScoutingStream } from "@fne/kernel";
import { PLAYER } from "../../common/constants.ts";
import { RATINGS, ovr as ovrFunction } from "@fne/football";
import { asRecord } from "@fne/football/scouting";
import type { Player } from "../../common/types/player.ts";
import { withSeededRandom } from "../helpers.ts";
import { createSimLeague, PRO_ONLY } from "../smoke-helpers.ts";
import { idb } from "../../worker/db/idb.ts";
import g from "../../worker/util/g.ts";
import type { PlayerSource } from "./coverageKit.ts";
import { rowOf, SEASON, type TestPlayer } from "./testKit.ts";
import remove from "../../worker/core/league/remove.ts";

// The same player with every rating at one level, so coverage can be measured across the range an ovr formula bends over and not at one point of it
const withLevel = (base: TestPlayer, level: number): TestPlayer => {
	const typed = { ...rowOf(base) };
	const row = asRecord(typed);
	for (const key of RATINGS) {
		if (key !== "hgt" && typeof row[key] === "number") {
			row[key] = level;
		}
	}
	const gap = typed.pot - typed.ovr;
	typed.ovr = ovrFunction(typed, typed.pos);
	typed.pot = typed.ovr + gap;
	return { ...base, ratings: [typed] as TestPlayer["ratings"] };
};

// The same flat ratings at another position, which only changes how they add up to ovr
const withPosition = (base: TestPlayer, pos: string): TestPlayer => {
	const row = { ...rowOf(base), pos };
	const gap = row.pot - row.ovr;
	row.ovr = ovrFunction(row, pos);
	row.pot = row.ovr + gap;
	return { ...base, ratings: [row] as TestPlayer["ratings"] };
};

// How far each rating of a flat player may be from the level, in points. With every rating exactly at the level, an ovr would have the same fraction of a point for every player and a coverage would depend on it, so the ratings are spread a little to make the fractions even, as they are in a league.
const FLAT_SPREAD = 2;

const jitter = (base: TestPlayer, league: number, i: number): TestPlayer => {
	const random = makeSeededRandom(league * ScoutingStream.flatSeedStep + i);
	const row = { ...rowOf(base) };
	const ratings = asRecord(row);
	for (const key of RATINGS) {
		if (key !== "hgt" && typeof ratings[key] === "number") {
			ratings[key] +=
				Math.floor(random() * (2 * FLAT_SPREAD + 1)) - FLAT_SPREAD;
		}
	}
	const gap = row.pot - row.ovr;
	row.ovr = ovrFunction(row, row.pos);
	row.pot = row.ovr + gap;
	return { ...base, ratings: [row] as TestPlayer["ratings"] };
};

export const flatSource =
	(base: TestPlayer, level: number, pos: string): PlayerSource =>
	(league, i) =>
		jitter(withPosition(withLevel(base, level), pos), league, i);

// A cycle over a list, so the players of a league are different from the next league's
export const cycleSource =
	(players: readonly TestPlayer[], perLeague: number): PlayerSource =>
	(league, i) =>
		players[(league * perLeague + i) % players.length]!;

export type Age = "prospect" | "veteran";

// Leagues seeded apart from the ones the prior is measured in (priorMeasure.ts), so the prior is tested on players it was not made from
const POOL_SEED = 20261205;

const getPoolKind = (p: Player): Age | undefined => {
	if (p.tid === PLAYER.UNDRAFTED) {
		return p.draft.year === SEASON ? "prospect" : undefined;
	}
	return p.tid >= PLAYER.FREE_AGENT && p.draft.year < SEASON
		? "veteran"
		: undefined;
};

// Players as the game makes them, in leagues it creates: the prospects of the draft class of the season and the players who are in the league, each with the ratings and the potential the game gave him, at his age and position. A veteran is a player a league keeps, which is what a team's estimate of one is brought back toward.
export const makePools = async (
	leagues: number,
): Promise<Record<Age, TestPlayer[]>> => {
	const pools: Record<Age, TestPlayer[]> = { prospect: [], veteran: [] };
	for (let i = 0; i < leagues; i++) {
		await withSeededRandom(POOL_SEED + i, async () => {
			// The prospects are the class the pro league generates, which a college league would keep in college
			await createSimLeague("Pool", PRO_ONLY);
			for (const p of await idb.cache.players.getAll()) {
				const kind = getPoolKind(p);
				if (kind !== undefined && p.pid !== undefined) {
					pools[kind].push({ ...p, pid: p.pid, realPotential: true });
				}
			}
			await remove(g.get("lid"));
		});
	}
	return pools;
};

// How old a player is, and how many seasons ago he was drafted
export const ageOf = (p: TestPlayer) => SEASON - p.born.year;

export const yearsSinceDraft = (p: TestPlayer) => SEASON - p.draft.year;

export const inPosition = (players: readonly TestPlayer[], pos: string) =>
	players.filter((p) => rowOf(p).pos === pos);

// Only the best of a position, by ovr
// The same stars lifted until their best rating is just under the cap, which is where an error can be cut off by it
