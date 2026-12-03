import { copy, fill } from "../../copy.ts";
import type { View } from "@fne/contract";
import { helpers } from "../../util/helpers.ts";

export type MostView = View<"most">;
export type Ranked = MostView["players"][number];
export type ExtraCol = MostView["extraCols"][number];

export const statusText = (p: Pick<Ranked, "hof" | "retiredYear">) => {
	if (p.hof) {
		return copy.league.shared.hallOfFame;
	}
	return p.retiredYear === Infinity
		? copy.league.shared.active
		: fill(copy.most.retiredYear, { year: p.retiredYear });
};

export const draftText = (p: Pick<Ranked, "draft">) =>
	p.draft.round > 0
		? fill(copy.most.draft.picked, {
				year: p.draft.year,
				round: p.draft.round,
				pick: p.draft.pick,
			})
		: fill(copy.most.draft.undrafted, { year: p.draft.year });

// Lists ranked by one season show that season's stats, the rest show the career
export const seasonStats = (view: Pick<MostView, "players">) =>
	view.players.some((p) => p.most?.extra?.bestSeasonOverride !== undefined);

// Scouts only estimate an active player's ability, so a peak is shown once the career is over
export const showsPeak = (
	p: Pick<Ranked, "retiredYear">,
	challengeNoRatings: boolean,
) => p.retiredYear !== Infinity;

// The GOAT score spans tiny formulas to huge ones, so digits shrink as the number grows
export const goatText = (value: number) => {
	if (value >= 1_000_000) {
		return value.toPrecision(3);
	}
	const digits = String(Math.trunc(Math.abs(value))).length;
	return helpers.numberWithCommas(value, Math.max(4 - digits, 0));
};
