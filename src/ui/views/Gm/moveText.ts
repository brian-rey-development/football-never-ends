import { helpers } from "../../util/helpers.ts";
import { copy, fill } from "../../copy.ts";
import type { View } from "@fne/contract";

export type Move = View<"gm">["transactions"][number];
export type Asset = Extract<Move, { kind: "trade" }>["received"][number];

const { ordinal } = helpers;

export const pickText = (season: number | string, round: number) =>
	fill(copy.gm.transactions.pick, { season, ordinal: ordinal(round) });

export const draftText = (round: number, pick: number) =>
	fill(copy.gm.transactions.draftSlot, {
		round: ordinal(round),
		pick: ordinal(pick),
	});
