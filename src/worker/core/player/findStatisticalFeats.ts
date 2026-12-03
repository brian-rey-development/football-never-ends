import helpers from "../../util/helpers.ts";
import type { GamePlayer } from "../game/types.ts";

type StatKey =
	| "pssYds"
	| "pssTD"
	| "rusYds"
	| "rusTD"
	| "recYds"
	| "recTD"
	| "defSk"
	| "defInt"
	| "defFmbRec"
	| "defFmbFrc"
	| "defIntTD"
	| "defFmbTD"
	| "prTD"
	| "krTD";

type FeatStat = Record<StatKey, number>;

// If no touchdown feat is found for individual passing/rushing/etc TDs, it'll check at the end for grouped TDs.
type FeatGroup = "touchdown" | "rusRecYds";

type FeatRule = {
	label: string;
	value: (stat: FeatStat) => number;

	// Multiples of minFactor needed to count as a feat, and to count as a big one
	feat: number;
	big: number;

	// Sets this group as found
	group?: FeatGroup;

	// Only checked if this group was not found yet
	unlessFound?: FeatGroup;

	// Compared to the threshold in place of value, when they differ
	qualifyingValue?: (stat: FeatStat) => number;

	// Scores this much with no bonus for a big feat
	flatScore?: number;
};

const FEAT_SCORE = 10;

const FEAT_RULES: FeatRule[] = [
	{
		label: "passing yds",
		value: (s) => s.pssYds,
		feat: 400,
		big: 500,
	},
	{
		label: "passing TDs",
		value: (s) => s.pssTD,
		feat: 6,
		big: 7,
		group: "touchdown",
	},
	{
		label: "rushing yds",
		value: (s) => s.rusYds,
		feat: 150,
		big: 200,
		group: "rusRecYds",
	},
	{
		label: "rushing TDs",
		value: (s) => s.rusTD,
		feat: 3,
		big: 4,
		group: "touchdown",
	},
	{
		label: "receiving yds",
		value: (s) => s.recYds,
		feat: 150,
		big: 200,
		group: "rusRecYds",
	},
	{
		label: "receiving TDs",
		value: (s) => s.recTD,
		feat: 3,
		big: 4,
		group: "touchdown",
	},
	{ label: "sacks", value: (s) => s.defSk, feat: 3, big: 4 },
	{ label: "interceptions", value: (s) => s.defInt, feat: 2, big: 3 },
	{
		label: "fumble recoveries",
		value: (s) => s.defFmbRec,
		feat: 2,
		big: 3,
	},
	{
		label: "forced fumbles",
		value: (s) => s.defFmbFrc,
		feat: 2,
		big: 3,
	},
	{
		label: "defensive TDs",
		value: (s) => s.defIntTD + s.defFmbTD,
		feat: 2,
		big: 3,
		group: "touchdown",
	},
	{
		label: "return TDs",
		value: (s) => s.prTD + s.krTD,
		feat: 2,
		big: 3,
		group: "touchdown",
	},
	{
		label: "rushing/receiving TDs",
		value: (s) => s.rusTD + s.recTD,
		feat: 4,
		big: 5,
		group: "touchdown",
		unlessFound: "touchdown",
	},
	{
		label: "total TDs",
		value: (s) =>
			s.rusTD + s.recTD + s.defIntTD + s.defFmbTD + s.prTD + s.krTD + s.pssTD,
		qualifyingValue: (s) =>
			s.rusTD +
			s.recTD +
			s.defIntTD +
			s.defFmbTD +
			s.prTD +
			s.krTD +
			0.5 * s.pssTD,
		feat: 5,
		big: 5,
		group: "touchdown",
		unlessFound: "touchdown",
		flatScore: 2 * FEAT_SCORE,
	},
	{
		label: "rushing/receiving yds",
		value: (s) => s.rusYds + s.recYds,
		feat: 200,
		big: 300,
		group: "rusRecYds",
		unlessFound: "rusRecYds",
	},
];

const scoreRule = (rule: FeatRule, stat: FeatStat, minFactor: number) => {
	if (rule.flatScore !== undefined) {
		return rule.flatScore;
	}
	return rule.value(stat) >= minFactor * rule.big ? 2 * FEAT_SCORE : FEAT_SCORE;
};

const qualifies = (
	rule: FeatRule,
	stat: FeatStat,
	found: Set<FeatGroup>,
	minFactor: number,
) => {
	if (rule.unlessFound && found.has(rule.unlessFound)) {
		return false;
	}
	return (rule.qualifyingValue ?? rule.value)(stat) >= minFactor * rule.feat;
};

export const findStatisticalFeats = (p: GamePlayer) => {
	const minFactor = helpers.quarterLengthFactor();
	const stat: FeatStat = p.stat;
	const found = new Set<FeatGroup>();
	const feats: Record<string, number> = {};
	let score = 0;

	for (const rule of FEAT_RULES) {
		if (!qualifies(rule, stat, found, minFactor)) {
			continue;
		}
		feats[rule.label] = rule.value(stat);
		if (rule.group) {
			found.add(rule.group);
		}
		score += scoreRule(rule, stat, minFactor);
	}

	return Object.keys(feats).length > 0 ? { feats, score } : { score: 0 };
};
