import { profileStatus } from "./status.ts";
import {
	rangeFromSd,
	rangeFromTuple,
	rangeOrPoint,
	type Range,
	meanOr,
} from "@fne/kernel";
import { PLAYER } from "../../../common/constants.ts";
import {
	COMPOSITE_WEIGHTS,
	RATINGS,
	type ProfileAgeBand,
	type ProfileDevelopmentRow,
	type ProfileFit,
	type ProfileFitRow,
	type ProfileRating,
	type ProfileRatingGroup,
	nearestRank,
	PHYSICAL_RATINGS,
	RATING_GROUPS,
	getCompositeCoefficients,
} from "@fne/football";
import { getCurrentContract } from "../../../common/contracts.ts";
import type { PlayerRatings } from "@fne/football";
import type { RatingsEstimate } from "@fne/football/scouting";
import type { Player } from "../../../common/types/player.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import { getUserEstimate } from "../../core/scouting/estimate/levels.ts";
const ESTIMATE_ONLY = { ovrs: false, intervals: false };

const STARTERS: Record<string, number> = {
	QB: 1,
	RB: 1,
	WR: 3,
	TE: 1,
	OL: 5,
	DL: 4,
	LB: 3,
	CB: 2,
	S: 2,
	K: 1,
	P: 1,
};

export const startersAt = (pos: string) => STARTERS[pos] ?? 1;

export const ovrEstimate = (e: RatingsEstimate): Range => {
	return rangeOrPoint(e.ovr, e.ovrRange);
};

// An unseen potential is the league prior for the player's ovr and age, so it is dropped instead of shown as if it were scouted
export const potEstimate = (e: RatingsEstimate): Range | undefined => {
	if (!e.potVisible || !e.potRange) {
		return undefined;
	}
	return rangeFromTuple(e.pot, e.potRange);
};

const lastRow = (p: Player) => p.ratings.at(-1) as PlayerRatings;

export type StarterReference = {
	ovr: number | undefined;
	ratings: Record<string, number>;
	ageBand: ProfileAgeBand[];
	slotOvrs: (number | undefined)[];
};

type EstimatedPlayer = { tid: number; age: number; e: RatingsEstimate };

const BAND_AGES = { min: 21, max: 35 } as const;
const BAND_MIN_PLAYERS = 12;
const BAND_WINDOW = 2;
const SLOT_MIN_TEAMS = 8;
const Q1 = 0.25;
const Q2 = 0.5;
const Q3 = 0.75;

const topByTeam = (rows: EstimatedPlayer[], n: number) => {
	const byTeam = Map.groupBy(rows, (row) => row.tid);
	return [...byTeam.values()].flatMap((list) =>
		list.toSorted((a, b) => b.e.ovr - a.e.ovr).slice(0, n),
	);
};

// The league average at each depth slot, ranked by the user's estimates, so a backup is judged against other backups instead of starters
const slotAverages = (rows: EstimatedPlayer[]) => {
	const ranked = [...Map.groupBy(rows, (row) => row.tid).values()].map((list) =>
		list.map((row) => row.e.ovr).toSorted((a, b) => b - a),
	);
	const deepest = Math.max(0, ...ranked.map((list) => list.length));
	const slots = Array.from({ length: deepest }, (_, slot) => {
		const ovrs = ranked.flatMap((list) =>
			list[slot] === undefined ? [] : [list[slot]],
		);
		return ovrs.length >= SLOT_MIN_TEAMS
			? Math.round(meanOr(ovrs, 0))
			: undefined;
	});
	// Few teams carry that deep a depth chart, so a rare slot borrows the deepest slot the league does fill
	return slots.map(
		(value, slot) =>
			value ?? slots.slice(0, slot).findLast((prev) => prev !== undefined),
	);
};

const averageRatings = (rows: EstimatedPlayer[]) => {
	const keys = Object.keys(rows[0]?.e.ratings ?? {});
	return Object.fromEntries(
		keys.map((key) => [
			key,
			Math.round(
				meanOr(
					rows.map((row) => row.e.ratings[key] ?? 0),
					0,
				),
			),
		]),
	);
};

// Each age pools its neighbours, because a single age holds only a handful of players at a position and its quartiles jump from year to year
const bandAt = (
	rows: EstimatedPlayer[],
	age: number,
): ProfileAgeBand | undefined => {
	const ovrs = rows
		.filter((row) => Math.abs(row.age - age) <= BAND_WINDOW)
		.map((row) => row.e.ovr)
		.toSorted((a, b) => a - b);
	if (ovrs.length < BAND_MIN_PLAYERS) {
		return undefined;
	}
	return {
		age,
		p25: nearestRank(ovrs, Q1),
		p50: nearestRank(ovrs, Q2),
		p75: nearestRank(ovrs, Q3),
	};
};

const ageBand = (rows: EstimatedPlayer[]) =>
	Array.from({ length: BAND_AGES.max - BAND_AGES.min + 1 }, (_, i) =>
		bandAt(rows, BAND_AGES.min + i),
	).filter((band): band is ProfileAgeBand => band !== undefined);

const estimatedAt = async (pos: string): Promise<EstimatedPlayer[]> => {
	const players = await idb.cache.players.indexGetAll("playersByTid", [
		0,
		Infinity,
	]);
	return players
		.filter((p) => lastRow(p)?.pos === pos)
		.map((p) => ({
			tid: p.tid,
			age: g.get("season") - p.born.year,
			e: getUserEstimate(p, lastRow(p), ESTIMATE_ONLY),
		}));
};

// Every position's slot averages from one pass over the league, for views that show all positions at once
export const getSlotReferences = async (positions: string[]) => {
	const players = await idb.cache.players.indexGetAll("playersByTid", [
		0,
		Infinity,
	]);
	const byPos = Map.groupBy(players, (p) => lastRow(p)?.pos ?? "");
	return Object.fromEntries(
		positions.map((pos) => [
			pos,
			slotAverages(
				(byPos.get(pos) ?? []).map((p) => ({
					tid: p.tid,
					age: g.get("season") - p.born.year,
					e: getUserEstimate(p, lastRow(p), ESTIMATE_ONLY),
				})),
			),
		]),
	);
};

// Built from the user's estimates of every player, so the league picture carries the same uncertainty as the player's own
export const getStarterReference = async (
	pos: string,
): Promise<StarterReference> => {
	const rows = await estimatedAt(pos);
	const starters = topByTeam(rows, startersAt(pos));
	return {
		ovr:
			starters.length > 0
				? Math.round(
						meanOr(
							starters.map((row) => row.e.ovr),
							0,
						),
					)
				: undefined,
		ratings: averageRatings(starters),
		ageBand: ageBand(rows),
		slotOvrs: slotAverages(rows),
	};
};

// How much each rating feeds the position's ovr, through the composites the formula weights, scaled so the heaviest is 1
export const ratingImportance = (pos: string) => {
	const totals = new Map<string, number>();
	for (const [composite, coeff] of getCompositeCoefficients(pos)) {
		const { ratings, weights } = COMPOSITE_WEIGHTS[composite]!;
		const weightOf = (i: number) => weights?.[i] ?? 1;
		const sum = ratings.reduce<number>((total, _, i) => total + weightOf(i), 0);
		ratings.forEach((key, i) => {
			// Numeric entries are constants mixed into the composite, not ratings
			if (typeof key === "string") {
				totals.set(key, (totals.get(key) ?? 0) + (coeff * weightOf(i)) / sum);
			}
		});
	}
	const max = Math.max(0, ...totals.values());
	return (key: string) =>
		max > 0 ? Math.max(0, totals.get(key) ?? 0) / max : 0;
};

export const getOtherRatings = (
	pos: string,
	e: RatingsEstimate,
	reference: StarterReference,
): ProfileRating[] => {
	const shown = new Set((RATING_GROUPS[pos] ?? []).flatMap(([, keys]) => keys));
	return RATINGS.filter((key) => !shown.has(key)).map((key) => ({
		key,
		...rangeFromSd(e.ratings[key] ?? 0, e.sds[key] ?? 0),
		ref: reference.ratings[key],
		importance: 0,
	}));
};

export const getRatingGroups = (
	pos: string,
	e: RatingsEstimate,
	reference: StarterReference,
): ProfileRatingGroup[] => {
	const importance = ratingImportance(pos);
	return (RATING_GROUPS[pos] ?? [["Physical", PHYSICAL_RATINGS]]).map(
		([name, keys]) => ({
			name,
			ratings: keys
				.map((key) => ({
					key,
					...rangeFromSd(e.ratings[key] ?? 0, e.sds[key] ?? 0),
					ref: reference.ratings[key],
					importance: importance(key),
				}))
				.toSorted((a, b) => b.importance - a.importance),
		}),
	);
};

const lastPerSeason = (rows: PlayerRatings[]) => [
	...new Map(rows.map((row) => [row.season, row])).values(),
];

export const getDevelopment = (p: Player): ProfileDevelopmentRow[] =>
	lastPerSeason(p.ratings).map((row) => ({
		season: row.season,
		age: row.season - p.born.year,
		...ovrEstimate(getUserEstimate(p, row)),
	}));

const contractNow = (p: Player) => {
	const contract = getCurrentContract(p);
	if (contract) {
		const index = Math.min(
			g.get("season") - contract.start,
			contract.amounts.length - 1,
		);
		return {
			amount: contract.amounts[Math.max(0, index)],
			exp: contract.start + contract.amounts.length - 1,
		};
	}
	return profileStatus(p.tid) === "prospect"
		? { amount: undefined, exp: undefined }
		: { amount: p.contractDemand?.amount, exp: p.contractDemand?.exp };
};

const fitRow = (p: Player, subject: boolean): ProfileFitRow => ({
	pid: p.pid,
	name: `${p.firstName} ${p.lastName}`,
	age: g.get("season") - p.born.year,
	...ovrEstimate(getUserEstimate(p, lastRow(p))),
	...contractNow(p),
	injured: p.injury.gamesRemaining > 0,
	subject,
});

// The coach's depth chart orders the user's own players, while an outside player can only be slotted by the scouts' estimate
const fitOrder = (depth: number[] | undefined, mine: boolean) => {
	const slot = (pid: number) => {
		const index = depth?.indexOf(pid) ?? -1;
		return index < 0 ? Number.POSITIVE_INFINITY : index;
	};
	return (a: ProfileFitRow, b: ProfileFitRow) =>
		(mine ? slot(a.pid) - slot(b.pid) : 0) || b.est - a.est;
};

export const getFit = async (
	subject: Player,
	pos: string,
	reference: StarterReference,
): Promise<ProfileFit | undefined> => {
	const userTid = g.get("userTid");
	const t = await idb.cache.teams.get(userTid);
	if (!t || subject.tid === PLAYER.RETIRED) {
		return undefined;
	}
	const roster = await idb.cache.players.indexGetAll("playersByTid", userTid);
	const others = roster.filter(
		(p) => p.pid !== subject.pid && lastRow(p)?.pos === pos,
	);
	const rows = [...others.map((p) => fitRow(p, false)), fitRow(subject, true)];
	const mine = subject.tid === userTid;
	const depth = (t.depth as Partial<Record<string, number[]>> | undefined)?.[
		pos
	];
	return {
		abbrev: t.abbrev,
		region: t.region,
		mine,
		starters: startersAt(pos),
		rows: rows.toSorted(fitOrder(depth, mine)),
		slotOvrs: reference.slotOvrs,
	};
};
