import { rangeFromSd, type Range } from "@fne/kernel";
import {
	numberField,
	scoutedRating,
	textField,
} from "../../../common/scoutedRatings.ts";
import { POSITIONS, RATING_GROUPS } from "@fne/football";
import type { View } from "@fne/contract";

export type RatingsView = View<"playerRatings">;
type RawPlayer = RatingsView["players"][number];

export type RatedPlayer = {
	pid: number;
	name: string;
	pos: string;
	tid: number;
	abbrev: string;
	age: number;
	hof: boolean;
	watch: boolean;
	injury: RawPlayer["injury"];
	ovr: Range | undefined;
	pot: Range | undefined;
	attrs: Record<string, Range>;
	strengths: { key: string; range: Range }[];
	production: string;
	gp: number;
};

export type PositionTab = "all" | string;

// Returners come from other positions, so they get no tab of their own
export const POSITION_TABS: PositionTab[] = [
	"all",
	...POSITIONS.filter((pos) => pos !== "KR" && pos !== "PR"),
];

const attrRanges = (ratings: object, keys: readonly string[]) =>
	Object.fromEntries(
		keys.map((key) => [key, scoutedRating(ratings, key) ?? rangeFromSd(0, 0)]),
	);

const attrKeys = (pos: PositionTab) =>
	(RATING_GROUPS[pos] ?? []).flatMap(([, keys]) => keys);

const STRENGTHS_SHOWN = 3;
// A rating far below his best is a weakness, not a strength, however few skills the position has
const STRENGTH_SHARE_OF_BEST = 0.75;

// A position's skill attributes, so height or stamina never reads as what a player is good at
const skillKeys = (pos: string) =>
	(RATING_GROUPS[pos] ?? [])
		.filter(([group]) => group !== "Physical")
		.flatMap(([, keys]) => keys);

const strengthsOf = (ratings: object, pos: string) => {
	const keys = skillKeys(pos);
	const ranges = attrRanges(ratings, keys);
	const ranked = keys
		.map((key) => ({ key, range: ranges[key]! }))
		.toSorted((a, b) => b.range.est - a.range.est);
	const floor = (ranked[0]?.range.est ?? 0) * STRENGTH_SHARE_OF_BEST;
	return ranked.filter((s) => s.range.est >= floor).slice(0, STRENGTHS_SHOWN);
};

const toRated = (p: RawPlayer, keys: readonly string[]): RatedPlayer => {
	const { ratings } = p;
	return {
		pid: p.pid,
		name: `${p.firstName} ${p.lastName}`,
		pos: p.ratings.pos,
		tid: p.stats.tid,
		abbrev: p.stats.abbrev,
		age: p.age,
		hof: !!p.hof,
		watch: Boolean(p.watch),
		injury: p.injury,
		ovr: scoutedRating(ratings, "ovr"),
		pot: scoutedRating(ratings, "pot"),
		attrs: attrRanges(ratings, keys),
		strengths: strengthsOf(ratings, p.ratings.pos),
		production: textField(p.stats, "keyStats") ?? "",
		gp: numberField(p.stats, "gp") ?? 0,
	};
};

export const playersAt = (view: RatingsView, pos: PositionTab) => {
	const keys = attrKeys(pos);
	return view.players
		.filter((p) => pos === "all" || p.ratings.pos === pos)
		.map((p) => toRated(p, keys));
};
