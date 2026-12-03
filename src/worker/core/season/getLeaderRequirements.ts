import helpers from "../../util/helpers.ts";
import { defaultGameAttributes } from "../../../common/defaultGameAttributes.ts";
import type { PlayerStatAttr } from "../../../common/types/playerFormat.ts";

export const getLeaderRequirementsStats = (
	requirements: ReturnType<typeof getLeaderRequirements>,
	stats: Iterable<string>,
) => {
	// Always include GP, since it's used to scale minStats based on season length
	const neededStats = new Set<PlayerStatAttr>(["gp"]);
	for (const stat of stats) {
		const requirement = requirements[stat];

		// It's not an error if requirement is undefined, because it is totally valid that some of the stats passed here are not the ones we are checking leaders of

		if (requirement?.minStats) {
			for (const neededStat of helpers.keys(requirement.minStats)) {
				neededStats.add(neededStat);
			}
		}
	}

	return Array.from(neededStats);
};

// This is for league leaders pages and player profile page stat tables
// https://www.basketball-reference.com/about/rate_stat_req.html has some info for basketball, can use as rough guide
// sortAscending can't use lowerIsBetter because some of these (like "tov") are considered "bad" if you lead it
// minStats with multiple values are "OR"ed together
type LeaderRequirements = Record<
	string,
	{
		minStats?: Partial<Record<PlayerStatAttr, number>>;
		sortAscending?: true;
		filter?: (p: unknown) => boolean;

		// For non-numeric stats and other stats that need to have a custom sort, like qbRec
		sortValue?: (value: string | null) => number;
	}
>;

type Rule = {
	// Stats that qualify on the same minimum, separated by spaces
	names: string;
	stat: PlayerStatAttr;

	// Minimum of the counter per game of a full season
	perGame: number;
	sortAscending?: true;
};

// Advanced rates qualify on the counters recorded since tracking began, so a season that started before it is judged on its tracked games
const MINIMUM_RULES: Rule[] = [
	{ names: "drbEpaPer drbSuccPct", stat: "drb", perGame: 14 },
	{ names: "cpoe adot", stat: "pssTrk", perGame: 14 },
	{ names: "rusEpaPer rusSuccPct rusExplPct", stat: "rusPly", perGame: 6.25 },
	{ names: "tgtEpaPer tgtSuccPct tgtAdot", stat: "tgtTrk", perGame: 2.5 },
	{ names: "yacPerRec", stat: "recTrk", perGame: 1.875 },
	{
		names: "covEpaPer covCmpPct",
		stat: "covTgt",
		perGame: 2,
		sortAscending: true,
	},
	{ names: "fgoe", stat: "fgaTrk", perGame: 1 },
	{
		names:
			"pssYdsPerAtt cmpPct qbRat pssTDPct pssAdjYdsPerAtt pssYdsPerCmp pssYdsPerGame pssNetYdsPerAtt pssAdjNetYdsPerAtt",
		stat: "pss",
		perGame: 14,
	},
	{
		names: "pssIntPct pssSkPct",
		stat: "pss",
		perGame: 14,
		sortAscending: true,
	},
	{
		names: "rusYdsPerAtt rusYdsPerGame rusPerGame",
		stat: "rus",
		perGame: 6.25,
	},
	{
		names: "recYdsPerRec recPerGame recYdsPerGame recCatchPct ydsPerTouch",
		stat: "rec",
		perGame: 1.875,
	},
	{ names: "fgPct", stat: "fga", perGame: 1 },
	{ names: "xpPct", stat: "xpa", perGame: 1 },
	{ names: "pntYdsPerAtt", stat: "pnt", perGame: 2.5 },
	{ names: "prYdsPerAtt", stat: "pr", perGame: 1.25 },
	{ names: "krYdsPerAtt", stat: "kr", perGame: 1.25 },
	{ names: "koYdsPerAtt koTBPct", stat: "ko", perGame: 2.5 },
	{ names: "pntIn20Pct pntTBPct", stat: "pnt", perGame: 1 },
	{ names: "pbwr skAlwPct", stat: "pba", perGame: 10 },
	{ names: "rbwr", stat: "rba", perGame: 10 },
];

// Stats that anybody can lead, with no qualifying minimum
const NO_MINIMUM_STATS = `
	advGp drb drbSucc pssTrk pssCmpTrk pssCmpExp pssAir pssExpl rusPly rusEpa rusSucc rusExpl tgtTrk recTrk tgtEpa tgtSucc tgtAir recYac covTgt covCmp covYds drbEpa fgExp
	gp gs pssCmp pss pssYds pssTD pssInt pssLng pssSk pssSkYds fp av rus rusYds rusTD rusLng tgt rec recYds recTD recLng touches ydsFromScrimmage rusRecTD fmb defInt defIntYds defIntTD defIntLng defPssDef defFmbFrc defFmbRec defFmbYds defFmbTD defFmbLng defSk defTck defTckSolo defTckAst defTckLoss defSft fmbLost pen penYds
	fg0 fga0 fg20 fga20 fg30 fga30 fg40 fga40 fg50 fga50 fgLng fg fga xp xpa ko koYds koTB ok okRec okRecPct pnt pntYds pntLng pntIn20 pntTB
	pntBlk pr prYds prTD prLng kr krYds krTD krLng kickingPts allPurposeYds pbw pba rbw rba skAlw totTD
`;

const splitNames = (names: string) => names.split(/\s+/).filter(Boolean);

const fromRule = (rule: Rule, numGames: number): LeaderRequirements =>
	Object.fromEntries(
		splitNames(rule.names).map((name) => {
			const minStats: Partial<Record<PlayerStatAttr, number>> = {};
			minStats[rule.stat] = rule.perGame * numGames;
			const sort = rule.sortAscending ? { sortAscending: true as const } : {};
			return [name, { minStats, ...sort }];
		}),
	);

const getLeaderRequirements = (): LeaderRequirements => {
	const numGames = defaultGameAttributes.numGames[0].value;
	return {
		...Object.fromEntries(splitNames(NO_MINIMUM_STATS).map((n) => [n, {}])),
		...Object.assign(
			{},
			...MINIMUM_RULES.map((rule) => fromRule(rule, numGames)),
		),
		covEpa: { sortAscending: true },
		qbRec: { sortValue: helpers.getRecordNumericValue },
	};
};

export default getLeaderRequirements;
