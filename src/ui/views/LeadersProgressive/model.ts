import type { View } from "@fne/contract";
import type { DetailPair } from "@fne/ui";
import { copy } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";

export type ProgressiveView = View<"leadersProgressive">;
export type Row = ProgressiveView["allLeaders"][number];
export type Mark = Row["singleSeason"];

export const markText = (mark: Mark, stat: string) =>
	mark
		? `${helpers.roundStat(mark.stat, stat, true)}, ${mark.firstName} ${mark.lastName}`
		: "";

const FACT_KINDS = ["career", "active", "singleSeason"] as const;

// The marks as they stand after the latest season, which is what a GM compares a player against
export const latestFacts = (view: ProgressiveView): DetailPair[] => {
	const latest = view.allLeaders.toSorted((a, b) => b.season - a.season)[0];
	return latest
		? FACT_KINDS.map((kind) => ({
				label: copy.leadersProgressive.kinds[kind].label,
				tip: copy.leadersProgressive.kinds[kind].tip,
				value: markText(latest[kind], view.stat) || copy.league.shared.none,
			}))
		: [];
};
