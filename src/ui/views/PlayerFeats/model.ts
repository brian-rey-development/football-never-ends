import { copy } from "../../copy.ts";
import { getCols, hasCol } from "../../util/getCols.ts";
import type { View } from "@fne/contract";
import { helpers } from "../../util/helpers.ts";

export type FeatsView = View<"playerFeats">;
export type Feat = FeatsView["feats"][number];

// Box score columns describe themselves ("Passing Yards"), the abbreviation is the fallback
const statName = (stat: string) => {
	if (!hasCol(`stat:${stat}`)) {
		return stat;
	}
	const col = getCols([`stat:${stat}`])[0]!;
	return (col.desc ?? col.title).toLowerCase();
};

const PLURAL_WORD = /([a-z]{2,}[^s])s\b/g;

const countText = (value: number, name: string) =>
	`${value} ${value === 1 ? name.replace(PLURAL_WORD, "$1") : name}`;

// Only the numbers that made the game notable, in the order the box score lists them
export const featText = (feat: Pick<Feat, "stats">, stats: readonly string[]) =>
	stats
		.filter((stat) => {
			const value = feat.stats[stat];
			return typeof value === "number" && value !== 0;
		})
		.map((stat) =>
			countText(
				Number(helpers.roundStat(feat.stats[stat], stat, true)),
				statName(stat),
			),
		)
		.join(", ");

export const gameTypeText = (type: Feat["type"]) => {
	if (type === "allStar") {
		return copy.playerFeats.allStarGame;
	}
	return type === "playoffs" ? copy.terms.playoffs.label : "";
};
