import type { SeasonType } from "../../../common/dropdownKeys.ts";
import { dropdownKeys } from "../../../common/dropdownKeys.ts";
import { PLAYER_STATS_TABLES } from "../../../common/statsTables.ts";
import { copy } from "../../copy.ts";

export type Choice<Key extends string = string> = { key: Key; label: string };

const STAT_TYPE_LABELS: Readonly<Record<string, unknown>> =
	copy.dropdowns.statTypes;

const BIO_AND_RATINGS: Choice[] = [
	{ key: "bio", label: copy.advancedPlayerSearch.statTypes.bio },
	{ key: "ratings", label: copy.advancedPlayerSearch.statTypes.ratings },
];

const statTypeLabel = (key: string) => {
	const label = STAT_TYPE_LABELS[key];
	return typeof label === "string" ? label : key;
};

export const FILTER_CATEGORIES: Choice[] = [
	...BIO_AND_RATINGS,
	...Object.entries(PLAYER_STATS_TABLES).map(([key, info]) => ({
		key,
		label: info.name,
	})),
];

export const COLUMN_GROUPS: Choice[] = [
	...BIO_AND_RATINGS,
	...dropdownKeys.statTypesAdv.map((key) => ({
		key,
		label: statTypeLabel(key),
	})),
];

export const PLAYOFF_CHOICES: Choice<SeasonType>[] = [
	{ key: "regularSeason", label: copy.terms.regularSeason.label },
	{ key: "playoffs", label: copy.terms.playoffs.label },
	{ key: "combined", label: copy.advancedPlayerSearch.combined },
];

export const PERIOD_CHOICES: Choice<"singleSeason" | "totals">[] = [
	{ key: "singleSeason", label: copy.advancedPlayerSearch.singleSeason },
	{ key: "totals", label: copy.advancedPlayerSearch.totals },
];

export const findChoice = <Key extends string>(
	choices: Choice<Key>[],
	value: string,
) => choices.find((choice) => choice.key === value)?.key;
