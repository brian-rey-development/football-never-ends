import type { teamStats } from "./stats/teamStats.ts";
import type { playerStats } from "./stats/playerStats.ts";
import type { ADVANCED_DERIVED_STATS } from "./stats/advancedStats.ts";
import type { COMPUTED_PLAYER_STATS } from "./stats/playerStats.ts";

type AdvancedStatAttr = (typeof ADVANCED_DERIVED_STATS)[number];
type ComputedPlayerStat =
	| AdvancedStatAttr
	| (typeof COMPUTED_PLAYER_STATS)[number];

// Should all the extra ones be in teamStats["derived"]?
export type TeamStatAttr =
	| (typeof teamStats)["raw"][number]
	| "mov"
	| "oppMov"
	| "ptsPerGame"
	| "oppPtsPerGame"
	| "pssYdsPerGame"
	| "rusYdsPerGame"
	| "yds"
	| "ydsPerPlay"
	| "tov"
	| "pssNetYdsPerAtt"
	| "rusYdsPerAtt"
	| "ply"
	| "drivesScoringPct"
	| "drivesTurnoverPct"
	| "avgFieldPosition"
	| "timePerDrive"
	| "playsPerDrive"
	| "ydsPerDrive"
	| "ptsPerDrive"
	| "cmpPct"
	| "qbRat"
	| "pssTDPct"
	| "pssIntPct"
	| "pssYdsPerAtt"
	| "pssAdjYdsPerAtt"
	| "pssYdsPerCmp"
	| "pssAdjNetYdsPerAtt"
	| "pssSkPct"
	| "rusPerGame"
	| "defTck"
	| "fg"
	| "fga"
	| "fgPct"
	| "xpPct"
	| "kickingPts"
	| "pntYdsPerAtt"
	| "prYdsPerAtt"
	| "krYdsPerAtt"
	| "allPurposeYds"
	| "allTD"
	| "koTBPct"
	| "koYdsPerAtt"
	| "okRecPct"
	| "recYdsPerRec"
	| "recPerGame"
	| "recYdsPerGame"
	| "recCatchPct"
	| "touches"
	| "ydsPerTouch"
	| "ydsFromScrimmage"
	| "rusRecTD"
	| "pbwr"
	| "rbwr"
	| "skAlwPct"
	| "pntTBPct"
	| "pntIn20Pct"
	| "oppYds"
	| "oppYdsPerPlay"
	| "oppTov"
	| "oppPssNetYdsPerAtt"
	| "oppRusYdsPerAtt"
	| "oppPly"
	| "oppDrivesScoringPct"
	| "oppDrivesTurnoverPct"
	| "oppAvgFieldPosition"
	| "oppTimePerDrive"
	| "oppPlaysPerDrive"
	| "oppYdsPerDrive"
	| "oppPtsPerDrive"
	| "oppPssTDPct"
	| "oppPssIntPct"
	| "oppPssYdsPerAtt"
	| "oppPssAdjYdsPerAtt"
	| "oppPssYdsPerCmp"
	| "oppPssAdjNetYdsPerAtt"
	| "oppPssSkPct"
	| "oppPssYdsPerGame"
	| "oppRusPerGame"
	| "oppRusYdsPerGame"
	| "oppDefTck"
	| "oppFg"
	| "oppFga"
	| "oppFgPct"
	| "oppXpPct"
	| "oppKickingPts"
	| "oppPntYdsPerAtt"
	| "oppPrYdsPerAtt"
	| "oppKrYdsPerAtt"
	| "oppAllPurposeYds"
	| "oppAllTD"
	| "oppQbRat"
	| "oppCmpPct"
	| "oppKoTBPct"
	| "oppKoYdsPerAtt"
	| "oppOkRecPct"
	| "oppRecYdsPerRec"
	| "oppRecPerGame"
	| "oppRecYdsPerGame"
	| "oppRecCatchPct"
	| "oppTouches"
	| "oppYdsPerTouch"
	| "oppYdsFromScrimmage"
	| "oppRusRecTD"
	| "oppPbwr"
	| "oppRbwr"
	| "oppSkAlwPct"
	| "oppPntTBPct"
	| "oppPntIn20Pct"
	| AdvancedStatAttr
	| `opp${Capitalize<AdvancedStatAttr>}`;

type PlayerStatAttrString = "keyStats" | "qbRec";

// Stats row as stored in the database, in p.stats
export type PlayerStats = Record<
	(typeof playerStats)["raw"][number] | (typeof playerStats)["derived"][number],
	number | undefined
>;

// Numeric stats can be undefined in historical data from before a stat was tracked (even gp and min)
export type PlayerStatsPlus = Record<
	Exclude<
		| (typeof playerStats)["raw"][number]
		| (typeof playerStats)["derived"][number]
		| ComputedPlayerStat,
		PlayerStatAttrString
	>,
	number | undefined
> &
	Record<PlayerStatAttrString, string>;

export type PrimaryPosition =
	| "QB"
	| "RB"
	| "WR"
	| "TE"
	| "OL"
	| "DL"
	| "LB"
	| "CB"
	| "S"
	| "K"
	| "P";

export type Position =
	| "QB"
	| "RB"
	| "WR"
	| "TE"
	| "OL"
	| "DL"
	| "LB"
	| "CB"
	| "S"
	| "K"
	| "P"
	| "KR"
	| "PR";

export type RatingKey =
	| "hgt"
	| "stre"
	| "spd"
	| "endu"
	| "thv"
	| "thp"
	| "tha"
	| "bsc"
	| "elu"
	| "rtr"
	| "hnd"
	| "rbk"
	| "pbk"
	| "pcv"
	| "tck"
	| "prs"
	| "rns"
	| "kpw"
	| "kac"
	| "ppw"
	| "pac";

export type Depth = Record<Position, number[]>;

export type PlayerInjury = {
	gamesRemaining: number;
	type: string;
	score?: number;
};

export type PlayerRatings = Record<RatingKey, number> & {
	ovr: number;
	pot: number;
	pos: string;
	skills: string[];
	season: number;
	ovrs?: Record<string, number>;
	pots?: Record<string, number>;
	injuryIndex?: number;
	locked?: boolean;
};

export type CompositeWeights<RatingKey = string> = {
	[key: string]: {
		ratings: (RatingKey | number)[];
		weights?: number[];
		skill?: {
			label: string;
			cutoff?: number;
		};
	};
};
