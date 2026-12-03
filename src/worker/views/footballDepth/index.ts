import { rangeFromSd, type Range } from "@fne/kernel";
import {
	starterReference,
	POSITIONS,
	RATINGS,
	type DepthPlayer,
	type FootballDepth,
	type LineupSlot,
	type RosterSide,
	type RosterStatColumn,
	stat,
} from "@fne/football";
import type { PlayerRatings } from "@fne/football";
import type { RatingsEstimate } from "@fne/football/scouting";
import type { Player } from "../../../common/types/player.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import {
	getSlotReferences,
	getStarterReference,
	ovrEstimate,
	ratingImportance,
	startersAt,
} from "../footballProfile/estimates.ts";
import { seasonTotals } from "../footballProfile/pool.ts";
import { seasonStats, statColumnsFor } from "../footballRoster/stats.ts";
import { loadUserScoutingLevel } from "../../core/scouting/estimate/levels.ts";
import { getUserEstimate } from "../../core/scouting/estimate/levels.ts";
import getDepthPlayers from "../../core/team/getDepthPlayers.ts";

const KEY_RATINGS = 4;

const SIDE: Record<string, RosterSide> = {
	QB: "offense",
	RB: "offense",
	WR: "offense",
	TE: "offense",
	OL: "offense",
	DL: "defense",
	LB: "defense",
	CB: "defense",
	S: "defense",
	K: "special",
	P: "special",
	KR: "special",
	PR: "special",
};

// Kick and punt returners have no profile position, so their columns are the return totals the game records
const RETURN_STATS: Record<string, RosterStatColumn[]> = {
	KR: [
		{ key: "kr", label: "Kick returns", short: "Ret", format: "int" },
		{ key: "krYds", label: "Kick return yards", short: "Yds", format: "int" },
		{ key: "krAvg", label: "Yards per return", short: "Avg", format: "dec1" },
		{ key: "krTD", label: "Return touchdowns", short: "TD", format: "int" },
	],
	PR: [
		{ key: "pr", label: "Punt returns", short: "Ret", format: "int" },
		{ key: "prYds", label: "Punt return yards", short: "Yds", format: "int" },
		{ key: "prAvg", label: "Yards per return", short: "Avg", format: "dec1" },
		{ key: "prTD", label: "Return touchdowns", short: "TD", format: "int" },
	],
};

type Estimated = { p: Player; row: PlayerRatings; e: RatingsEstimate };

const lastRow = (p: Player) => p.ratings.at(-1) as PlayerRatings;

// A player listed elsewhere is judged by the ovr formula of the slot he fills. The scouts' uncertainty about him is the same whichever formula reads his ratings, so the slot keeps the width of his own ovr range
const abilityAt = ({ row, e }: Estimated, pos: string): Range =>
	pos === row.pos
		? ovrEstimate(e)
		: rangeFromSd(e.ovrs?.[pos] ?? e.ovr, e.ovrSd ?? 0);

// The ratings that weigh most in the slot's ovr formula, so a returner shows speed and a tackle shows blocking
const keyRatings = (pos: string) => {
	const importance = ratingImportance(pos);
	return RATINGS.filter((key) => importance(key) > 0)
		.toSorted((a, b) => importance(b) - importance(a))
		.slice(0, KEY_RATINGS);
};

const returnStats = (p: Player, pos: string, season: number) => {
	const totals = seasonTotals(p, season);
	const prefix = pos === "KR" ? "kr" : "pr";
	const count = stat(totals, prefix);
	const yards = stat(totals, `${prefix}Yds`);
	return {
		gp: stat(totals, "gp"),
		gs: stat(totals, "gs"),
		stats: {
			[prefix]: count,
			[`${prefix}Yds`]: yards,
			[`${prefix}Avg`]: count > 0 ? yards / count : 0,
			[`${prefix}TD`]: stat(totals, `${prefix}TD`),
		},
	};
};

const statsAt = (p: Player, pos: string, season: number) => {
	if (RETURN_STATS[pos]) {
		return returnStats(p, pos, season);
	}
	const { gp, gs, stats } = seasonStats(p, pos, season);
	return { gp, gs, stats };
};

const injuryOf = (p: Player) =>
	p.injury.gamesRemaining > 0
		? { type: p.injury.type, gamesRemaining: p.injury.gamesRemaining }
		: undefined;

const depthPlayer = (
	entry: Estimated,
	pos: string,
	ratingKeys: string[],
): DepthPlayer => {
	const { p, e } = entry;
	const season = g.get("season");
	return {
		pid: p.pid,
		name: `${p.firstName} ${p.lastName}`,
		pos: entry.row.pos,
		age: season - p.born.year,
		injury: injuryOf(p),
		ability: abilityAt(entry, pos),
		ratings: Object.fromEntries(
			ratingKeys.map((key) => [
				key,
				rangeFromSd(e.ratings[key] ?? 0, e.sds[key] ?? 0),
			]),
		),
		...statsAt(p, pos, season),
	};
};

const slotName = (pos: string, i: number) => `${pos}${i + 1}`;

const lineupAt = (
	pos: string,
	ordered: Estimated[],
	slotOvrs: (number | undefined)[] | undefined,
): LineupSlot[] =>
	Array.from({ length: startersAt(pos) }, (_, i) => {
		const entry = ordered[i];
		return {
			pos,
			slot: slotName(pos, i),
			side: SIDE[pos] ?? "special",
			pid: entry?.p.pid,
			name: entry ? `${entry.p.firstName} ${entry.p.lastName}` : "",
			listedPos: entry?.row.pos ?? "",
			injured: (entry?.p.injury.gamesRemaining ?? 0) > 0,
			ability: entry ? abilityAt(entry, pos) : undefined,
			reference: starterReference(slotOvrs ?? [], startersAt(pos)),
		};
	});

const estimateTeam = async (tid: number): Promise<Estimated[]> => {
	await loadUserScoutingLevel();
	const players = await idb.cache.players.indexGetAll("playersByTid", tid);
	return players.map((p) => {
		const row = lastRow(p);
		return { p, row, e: getUserEstimate(p, row) };
	});
};

const orderedByPos = async (tid: number, estimated: Estimated[]) => {
	const t = await idb.cache.teams.get(tid);
	if (!t?.depth) {
		throw new Error("Missing depth");
	}
	const byPid = new Map(estimated.map((entry) => [entry.p.pid, entry]));
	const depth = getDepthPlayers(
		t.depth,
		estimated.map(({ p }) => p),
	);
	return (pos: string) =>
		(depth[pos] ?? []).flatMap((p) => byPid.get(p.pid) ?? []);
};

// The current depth chart, with every player judged at the slot he fills against the league average at that slot
export const getFootballDepth = async (
	tid: number,
	pos: string,
): Promise<FootballDepth> => {
	const estimated = await estimateTeam(tid);
	const orderOf = await orderedByPos(tid, estimated);
	const references = await getSlotReferences(POSITIONS);
	const ratingKeys = keyRatings(pos);
	// Returners have no listed position, so their attributes have no average starter to be graded against
	const starter = RETURN_STATS[pos]
		? undefined
		: await getStarterReference(pos);
	return {
		pos,
		starters: startersAt(pos),
		players: orderOf(pos).map((entry) => depthPlayer(entry, pos, ratingKeys)),
		slotOvrs: references[pos] ?? [],
		ratingKeys,
		ratingRefs: starter?.ratings ?? {},
		statColumns: RETURN_STATS[pos] ?? statColumnsFor(pos),
		lineup: POSITIONS.flatMap((slotPos) =>
			lineupAt(slotPos, orderOf(slotPos), references[slotPos]),
		),
	};
};
