import type { Play, PlayerStatId, RatingLink, SimOnlyRow } from "./types.ts";
import { average, pearson, percent } from "./stats.ts";
import { playerSeasons } from "./players.ts";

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

export const ratingKey = (playerId: string, block: number) =>
	`${playerId}@${block}`;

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
