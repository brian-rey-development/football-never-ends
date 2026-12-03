import { POSITIONS, type Position } from "@fne/football";
import { idb } from "../../../src/worker/db/idb.ts";
import type { GameSim } from "@fne/football/sim";
import { playerKey } from "./calibrationPlays.ts";
import { average, pearson, percent } from "../stats.ts";
import { playerSeasons } from "../players.ts";
import type { Play, PlayerStatId, RatingLink, SimOnlyRow } from "../types.ts";

export type PlayerRatings = {
	ovr: number | undefined;
	tha: number | undefined;
	rbOvr: number;
	rushing: number;
};
type RatingKey = keyof PlayerRatings;

export type RosterGame = { ovrGap: number; strongerLost: boolean };

const RATING_LINKS: { label: string; stat: PlayerStatId; rating: RatingKey }[] =
	[
		{ label: "QB completion % vs QB ovr", stat: "qb_comp_pct", rating: "ovr" },
		{ label: "QB completion % vs tha", stat: "qb_comp_pct", rating: "tha" },
		{
			label: "QB scramble rate vs ovrs.RB",
			stat: "qb_scramble_rate",
			rating: "rbOvr",
		},
		{ label: "QB yards per attempt vs QB ovr", stat: "qb_ypa", rating: "ovr" },
		{
			label: "RB yards per carry vs rushing composite",
			stat: "rb_ypc",
			rating: "rushing",
		},
		{
			label: "RB yards per carry vs ovr at position",
			stat: "rb_ypc",
			rating: "ovr",
		},
		{
			label: "Receiver catch rate vs ovr at position",
			stat: "rec_catch_rate",
			rating: "ovr",
		},
	];

const isPosition = (pos: string): pos is Position =>
	POSITIONS.some((p) => p === pos);

export const readTha = async (): Promise<ReadonlyMap<number, number>> => {
	const players = await idb.cache.players.getAll();
	const entries = players.flatMap((p) => {
		const latest = p.ratings.at(-1);
		const tha = latest && "tha" in latest ? latest.tha : undefined;
		return typeof tha === "number" ? [[p.pid, tha] as const] : [];
	});
	return new Map(entries);
};

export const ratingKey = (playerId: string, block: number) =>
	`${playerId}@${block}`;

export const recordRatings = (
	ratings: Map<string, PlayerRatings>,
	sim: GameSim,
	setIndex: number,
	blocks: readonly [number, number],
	tha: ReadonlyMap<number, number>,
) => {
	for (const [side, t] of sim.team.entries()) {
		for (const p of t.player) {
			const key = ratingKey(playerKey(setIndex, p.id), blocks[side]!);
			if (ratings.has(key)) {
				continue;
			}
			ratings.set(key, {
				ovr: isPosition(p.pos) ? p.ovrs[p.pos] : undefined,
				tha: tha.get(p.id),
				rbOvr: p.ovrs.RB,
				rushing: p.compositeRating.rushing,
			});
		}
	}
};

export const computeRatingLinks = (
	plays: readonly Play[],
	ratings: ReadonlyMap<string, PlayerRatings>,
): RatingLink[] => {
	const seasons = playerSeasons(plays);
	return RATING_LINKS.map(({ label, stat, rating }) => {
		const pairs = seasons[stat].flatMap((s) => {
			const value = ratings.get(ratingKey(s.playerId, s.period))?.[rating];
			return value === undefined ? [] : [{ x: value, y: s.value }];
		});
		return {
			label,
			r: pearson(
				pairs.map((p) => p.x),
				pairs.map((p) => p.y),
			),
			n: pairs.length,
		};
	});
};

export const toRosterGame = (
	scores: readonly [number, number],
	ovrs: readonly number[],
): RosterGame => {
	const stronger = ovrs[0]! >= ovrs[1]! ? 0 : 1;
	return {
		ovrGap: Math.abs(ovrs[0]! - ovrs[1]!),
		strongerLost: scores[stronger]! < scores[1 - stronger]!,
	};
};

export const simOnlyRows = (
	rosterGames: readonly RosterGame[],
): SimOnlyRow[] => {
	const decided = rosterGames.filter((r) => r.ovrGap > 0);
	return [
		{
			label: "Games lost by the team with the better roster (team ovr)",
			unit: "pct",
			measurement: percent(
				decided.filter((r) => r.strongerLost).length,
				decided.length,
			),
		},
		{
			label: "Average team ovr gap between the two teams",
			unit: "count",
			measurement: average(rosterGames.map((r) => r.ovrGap)),
		},
	];
};
