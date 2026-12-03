import type {
	PlayerFormatOptions,
	PlayerSalaryRow,
} from "../../../../common/types/playerFormat.ts";

export type PlayerFormatOptionsRequired = Required<
	Omit<
		PlayerFormatOptions,
		| "season"
		| "seasonRange"
		| "seasonType"
		| "tid"
		| "perspectiveTid"
		| "careerStatsScaled"
	>
> & {
	season?: number;
	seasonRange?: [number, number];
	tid?: number;
	perspectiveTid?: number;
	careerStatsScaled?: PlayerFormatOptions["careerStatsScaled"];

	// Derived from seasonType
	playoffs: boolean;
	regularSeason: boolean;
	combined: boolean;
	singleSeasonType: boolean;
};

/** The object being filled in for one player, whose shape is decided by the options. It is typed by the caller as PlayerFiltered. */
export type FormatOutput = Record<string, unknown>;

/** Season high of a stat, with who and when it happened. This is the value, its team's abbrev, its tid and its season. */
export type MaxStat = [number, number, string, number, number];

export type StatValue =
	| number
	| boolean
	| string
	| null
	| undefined
	| (number | undefined)[]
	| MaxStat;

/** A row of stats from p.stats, or a sum of such rows, whose stats are looked up by name */
export type StatsRow = {
	[attr: string]: StatValue;
	season: number;
	tid: number;
	playoffs: boolean | "combined";
};

export type StatSums = Record<string, StatValue>;

export type StatsRowsSum = { statSums: StatSums };

export type StatsSeasonType = "regularSeason" | "playoffs" | "combined";

export type MergeStats = "none" | "totOnly" | "totAndTeams";

export type SalaryRow = Omit<PlayerSalaryRow, "payers"> & {
	payers: Omit<PlayerSalaryRow["payers"][number], "abbrev">[];
};

/** What the formatters need from the abbrevs loaded for the seasons asked for */
export type AbbrevsLookup = {
	data: ReadonlyMap<number, ReadonlyMap<number, string | undefined>>;
	get: (season: number, tid: number) => string;
};
