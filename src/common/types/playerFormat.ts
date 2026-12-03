import type {
	PlayerStatsPlus as PlayerStatsPlusFootball,
	Position as PositionFootball,
	RatingKey as RatingKeyFootball,
} from "@fne/football";
import type { NonEmptyArray } from "@fne/kernel";
import type { FlatContractInfo } from "./contract.ts";
import type { Flatten } from "./env.ts";
import type { Player } from "./player.ts";
import type { SuperCol } from "./table.ts";

export type PlayerStatType = "per36" | "perGame" | "totals";

// Season rows are [value, gid]. Career rows add [abbrev, tid, season] of when the max happened. null means not yet initialized, undefined is for upgraded rows from before this existed
// Not using a homomorphic mapped type, so optional properties become required but still include undefined, since player.formatAll always sets the key
type PlayerKey = keyof Player;

type PlayerAllKeys = {
	[K in PlayerKey]: Player[K];
};

type PlayerAttrsPlus<Contract = FlatContractInfo> = Omit<
	PlayerAllKeys,
	"diedYear" | "draft" | "hof" | "jerseyNumber" | "ratings" | "stats" | "watch"
> & {
	abbrev: string;
	age: number;
	ageAtDeath: number | null;
	contract: Contract;
	diedYear: number | null;
	draft: Player["draft"] & {
		age: number;
	};
	draftAbbrev: string;
	draftPosition: number;
	experience: number;
	hof: boolean;
	jerseyNumber: string | undefined;
	lastSalary: number | undefined;
	latestTransaction: string;
	latestTransactionSeason: number | undefined;
	name: string;
	numAllStar: number;
	numBrothers: number;
	numFathers: number;
	numSons: number;
	salaries: PlayerSalaryRow[];
	salariesTotal: number;
	salary: number;
	untradable: boolean;
	watch: number;
};

export type PlayerAttr = keyof PlayerAttrsPlus;

// One row per season of each contract, for the player page
export type PlayerSalaryRow = {
	amount: number; // Paid for past seasons, contracted for current and future seasons
	season: number;
	type: "past" | "current" | "future";

	// Teams that paid for this season (past), or are expected to pay (current/future), with the largest first. tid is PLAYER.DOES_NOT_EXIST (abbrev "DNE") if unknown, like for salaries from before this was tracked.
	payers: {
		tid: number;
		abbrev: string;
		amount: number;
		released: boolean;
	}[];
};

type PlayerRatingsPlus = Record<RatingKeyFootball, number> & {
	abbrev: string;
	age: number;
	dovr: number;
	dpot: number | undefined;
	injuryIndex: number | undefined;
	locked: boolean | undefined;
	ovr: number;
	pos: string;
	// pot and everything derived from it is undefined while the user's team can't see potential, so show ratingRange helpers' unknown text
	pot: number | undefined;
	season: number;
	skills: string[];
	tid: number | undefined;

	// With fuzz, these describe the user's team's uncertainty about the estimate. Without fuzz, sds are 0 and ranges are the true value.
	ovrSd: number;
	potSd: number | undefined;
	ovrRange: [number, number];
	potRange: [number, number] | undefined;
	ratingSds: Record<RatingKeyFootball, number>;

	ovrs: Record<PositionFootball, number>;
	pots: Record<PositionFootball, number>;
};

export type PlayerRatingAttr = keyof PlayerRatingsPlus;

type PlayerStatsPlusCommon = {
	abbrev: string;
	age: number;
	jerseyNumber: string | undefined;
	playoffs: boolean | "combined";
	season: number;
	tid: number;
	yearsWithTeam: number;
};

export type PlayerStatsPlus = Omit<
	Flatten<PlayerStatsPlusFootball>,
	keyof PlayerStatsPlusCommon
> &
	PlayerStatsPlusCommon;

export type PlayerStatAttr = keyof PlayerStatsPlus;

export type PlayerStatsTables = Record<
	string,
	{
		name: string;
		onlyShowIf?: PlayerStatAttr[];

		// "pos" is not a real stat, it's a column in baseball fielding tables filled in by expandFieldingStats
		stats: (PlayerStatAttr | "pos")[];

		superCols?: SuperCol[];

		// Show career totals scaled to a full season, which is when the sum of gamesStats is fullSeasonFraction * numGames
		scaledCareer?: {
			gamesStats: PlayerStatAttr[];
			fullSeasonFraction: number;
		};
	}
>;

export type PlayerSummary = Record<
	string,
	{
		name: string;

		// Positions, not stats
		onlyShowIf?: string[];

		stats: PlayerStatAttr[];
		superCols?: SuperCol[];
	}
>;

export type PlayerSeasonType = "regularSeason" | "playoffs" | "combined";

export type PlayerFormatOptions = {
	season?: number;
	seasonRange?: [number, number];
	tid?: number;
	attrs?: Readonly<PlayerAttr[]>;
	ratings?: Readonly<PlayerRatingAttr[]>;
	stats?: Readonly<PlayerStatAttr[]>;

	// A single value means exactly one season type, so if season is also specified then stats will be a single object. An array means stats will always be an array. Default is "regularSeason"
	seasonType?: PlayerSeasonType | Readonly<PlayerSeasonType[]>;

	showNoStats?: boolean;
	showRookies?: boolean;
	showDraftProspectRookieRatings?: boolean;
	showRetired?: boolean;

	// Estimate ratings the way the user's team sees them
	fuzz?: boolean;

	// With fuzz, estimate ratings the way this team sees them instead of the user's team. For decisions made on behalf of an AI team.
	perspectiveTid?: number;
	oldStats?: boolean;
	mergeStats?: "none" | "totOnly" | "totAndTeams";

	// With no season, also return career stats for each team, in careerStatsByTeam
	careerStatsByTeam?: boolean;

	// With no season, also return career stats scaled to a full season, in careerStatsScaled under the same keys
	careerStatsScaled?: Readonly<Record<string, CareerStatsScaledOptions>>;
};

export type CareerStatsScaledOptions = {
	// Stats that add up to the number of games played, like gpPit and gsPit for pitchers
	gamesStats: Readonly<PlayerStatAttr[]>;

	// Total of gamesStats in a full season
	fullSeasonGames: number;
};

// Is SeasonType one of the values in the seasonType option? Distributes over unions, so if seasonType is a union of single values (like "playoffs" | "regularSeason"), the result is boolean because it's not known which one it is
type SeasonTypeIncluded<
	SeasonTypeOption extends PlayerFormatOptions["seasonType"],
	SeasonType extends PlayerSeasonType,
> =
	SeasonTypeOption extends Readonly<(infer Values)[]>
		? SeasonType extends Values
			? true
			: false
		: SeasonType extends SeasonTypeOption
			? true
			: false;

// Single seasonType value means a single stats row, array means an array of stats rows
type SeasonTypeSingle<
	SeasonTypeOption extends PlayerFormatOptions["seasonType"],
> = SeasonTypeOption extends Readonly<unknown[]> ? false : true;

type RowOrRows<
	Single extends boolean,
	Row,
	SingleExtra = never,
> = Single extends true ? Row | SingleExtra : Row[];

// Rows added by showNoStats have no playoffs value
type PlayerStatsRow<
	Stats extends Readonly<PlayerStatAttr[]>,
	Combined extends boolean,
	ShowNoStats extends boolean,
> = Pick<PlayerStatsPlus, Stats[number]> & {
	playoffs:
		| boolean
		| ([Combined] extends [false] ? never : "combined")
		| ([ShowNoStats] extends [false] ? never : undefined);
	hasTot?: true;
};

// playoffs has the same value as in the rows being summed - false for careerStats, true for careerStatsPlayoffs, "combined" for careerStatsCombined
type PlayerCareerStatsRow<
	Stats extends Readonly<PlayerStatAttr[]>,
	PlayoffsValue extends boolean | "combined",
> = Omit<Pick<PlayerStatsPlus, Stats[number]>, "playoffs"> & {
	playoffs: PlayoffsValue;
	hasTot?: true;
};

// Career stats are only present when season is undefined and the corresponding flag is true. If either is ambiguous, it's optional
type CareerStatsKey<
	Key extends string,
	Row,
	Season extends number | undefined,
	Flag extends boolean,
> = [Season] extends [number]
	? unknown
	: [Flag] extends [false]
		? unknown
		: [Season] extends [undefined]
			? [Flag] extends [true]
				? { [K in Key]: Row }
				: { [K in Key]?: Row }
			: { [K in Key]?: Row };

// A contract for showing in the UI. amount (what the player is paid this season, in millions of dollars) and exp are a summary of it, which is all most of the UI needs.
export type FormattedContract = FlatContractInfo & {
	// Breakdown of the summary by season, from this season through exp (amounts in millions of dollars). Only present if the amounts are different in different seasons, since otherwise the summary already describes the contract.
	remainingSeasons?: {
		season: number;
		amount: number;
	}[];
};

// With seasonRange and no season, contract is the sum of salaries in the range, with exp set to the (undefined) season
type PlayerContractFiltered<
	Season extends number | undefined,
	SeasonRange extends [number, number] | undefined,
> = [SeasonRange] extends [undefined]
	? FormattedContract
	: [Season] extends [number]
		? FormattedContract
		: Omit<FlatContractInfo, "exp"> & { exp: number | undefined };

type PlayerAttrsPart<
	Attrs extends Readonly<PlayerAttr[]>,
	Season extends number | undefined,
	SeasonRange extends [number, number] | undefined,
> = Pick<
	PlayerAttrsPlus<PlayerContractFiltered<Season, SeasonRange>>,
	Attrs[number]
> &
	("untradable" extends Attrs[number] ? { untradableMsg?: string } : unknown);

type PlayerRatingsPart<
	Ratings extends Readonly<PlayerRatingAttr[]>,
	Season extends number | undefined,
> = {
	// Never empty, because player.formatAll filters out players with no ratings rows
	ratings: Season extends number
		? Pick<PlayerRatingsPlus, Ratings[number]>
		: NonEmptyArray<Pick<PlayerRatingsPlus, Ratings[number]>>;
};

// For a single season, stats can be undefined if showRookies kept a player with no stats rows. showNoStats prevents that by adding an empty row
type PlayerStatsSingleUndefined<
	ShowNoStats extends boolean,
	ShowRookies extends boolean,
> = [ShowRookies] extends [false]
	? never
	: [ShowNoStats] extends [true]
		? never
		: undefined;

// Present if that season type was requested, optional if that's ambiguous
type SeasonTypeKey<
	Key extends PlayerSeasonType,
	Value,
	Flag extends boolean,
> = [Flag] extends [false]
	? unknown
	: [Flag] extends [true]
		? { [K in Key]: Value }
		: { [K in Key]?: Value };

type CareerStatsBySeasonType<
	Stats extends Readonly<PlayerStatAttr[]>,
	Playoffs extends boolean,
	RegularSeason extends boolean,
	Combined extends boolean,
> = SeasonTypeKey<
	"regularSeason",
	PlayerCareerStatsRow<Stats, false>,
	RegularSeason
> &
	SeasonTypeKey<"playoffs", PlayerCareerStatsRow<Stats, true>, Playoffs> &
	SeasonTypeKey<"combined", PlayerCareerStatsRow<Stats, "combined">, Combined>;

type CareerStatsTeam<Row> = {
	tid: number;
	abbrev: string;
	numSeasons: number;
	stats: Row;
};

type CareerStatsByTeamBySeasonType<
	Stats extends Readonly<PlayerStatAttr[]>,
	Playoffs extends boolean,
	RegularSeason extends boolean,
	Combined extends boolean,
> = SeasonTypeKey<
	"regularSeason",
	CareerStatsTeam<PlayerCareerStatsRow<Stats, false>>[],
	RegularSeason
> &
	SeasonTypeKey<
		"playoffs",
		CareerStatsTeam<PlayerCareerStatsRow<Stats, true>>[],
		Playoffs
	> &
	SeasonTypeKey<
		"combined",
		CareerStatsTeam<PlayerCareerStatsRow<Stats, "combined">>[],
		Combined
	>;

// Whether an option was requested, or boolean if that's ambiguous
type OptionRequested<Option> = [Option] extends [undefined]
	? false
	: undefined extends Option
		? boolean
		: true;

type PlayerStatsPart<
	Stats extends Readonly<PlayerStatAttr[]>,
	Season extends number | undefined,
	Single extends boolean,
	Playoffs extends boolean,
	RegularSeason extends boolean,
	Combined extends boolean,
	ShowNoStats extends boolean,
	ShowRookies extends boolean,
	CareerStatsByTeam extends boolean,
	CareerStatsScaled extends PlayerFormatOptions["careerStatsScaled"],
> = {
	stats: Season extends number
		? RowOrRows<
				Single,
				PlayerStatsRow<Stats, Combined, ShowNoStats>,
				PlayerStatsSingleUndefined<ShowNoStats, ShowRookies>
			>
		: PlayerStatsRow<Stats, Combined, ShowNoStats>[];
} & CareerStatsKey<
	"careerStats",
	PlayerCareerStatsRow<Stats, false>,
	Season,
	RegularSeason
> &
	CareerStatsKey<
		"careerStatsPlayoffs",
		PlayerCareerStatsRow<Stats, true>,
		Season,
		Playoffs
	> &
	CareerStatsKey<
		"careerStatsCombined",
		PlayerCareerStatsRow<Stats, "combined">,
		Season,
		Combined
	> &
	CareerStatsKey<
		"careerStatsByTeam",
		CareerStatsByTeamBySeasonType<Stats, Playoffs, RegularSeason, Combined>,
		Season,
		CareerStatsByTeam
	> &
	CareerStatsKey<
		"careerStatsScaled",
		Record<
			keyof NonNullable<CareerStatsScaled>,
			CareerStatsBySeasonType<Stats, Playoffs, RegularSeason, Combined>
		>,
		Season,
		OptionRequested<CareerStatsScaled>
	>;

// If it's not known whether attrs/ratings/stats were requested (like the type includes undefined), then its properties are optional
type PlayerFilteredInner<
	Attrs extends Readonly<PlayerAttr[]> | undefined,
	Ratings extends Readonly<PlayerRatingAttr[]> | undefined,
	Stats extends Readonly<PlayerStatAttr[]> | undefined,
	Season extends number | undefined,
	SeasonRange extends [number, number] | undefined,
	Single extends boolean,
	Playoffs extends boolean,
	RegularSeason extends boolean,
	Combined extends boolean,
	ShowNoStats extends boolean,
	ShowRookies extends boolean,
	CareerStatsByTeam extends boolean,
	CareerStatsScaled extends PlayerFormatOptions["careerStatsScaled"],
> = ([Attrs] extends [undefined]
	? unknown
	: [Attrs] extends [Readonly<PlayerAttr[]>]
		? PlayerAttrsPart<Attrs, Season, SeasonRange>
		: Partial<PlayerAttrsPart<NonNullable<Attrs>, Season, SeasonRange>>) &
	// Empty ratings array is the same as not requesting ratings
	([Ratings] extends [undefined]
		? unknown
		: [NonNullable<Ratings>[number]] extends [never]
			? unknown
			: [Ratings] extends [Readonly<PlayerRatingAttr[]>]
				? PlayerRatingsPart<Ratings, Season>
				: Partial<PlayerRatingsPart<NonNullable<Ratings>, Season>>) &
	([Stats] extends [undefined]
		? unknown
		: [Stats] extends [Readonly<PlayerStatAttr[]>]
			? PlayerStatsPart<
					Stats,
					Season,
					Single,
					Playoffs,
					RegularSeason,
					Combined,
					ShowNoStats,
					ShowRookies,
					CareerStatsByTeam,
					CareerStatsScaled
				>
			: Partial<
					PlayerStatsPart<
						NonNullable<Stats>,
						Season,
						Single,
						Playoffs,
						RegularSeason,
						Combined,
						ShowNoStats,
						ShowRookies,
						CareerStatsByTeam,
						CareerStatsScaled
					>
				>);

// Value of an option, or its default value if it may be missing. Uses Options[Key] rather than inferring from an optional property, because that would drop undefined from the type
type PlayerFormatOptionValue<
	Options,
	Key extends keyof PlayerFormatOptions,
	Default,
> = Key extends keyof Options
	? | Exclude<Options[Key], undefined>
		| (undefined extends Options[Key] ? Default : never)
	: Default;

type PlayerFilteredWithSeasonType<
	Options extends PlayerFormatOptions,
	SeasonTypeOption extends PlayerFormatOptions["seasonType"],
> = PlayerFilteredInner<
	PlayerFormatOptionValue<Options, "attrs", undefined>,
	PlayerFormatOptionValue<Options, "ratings", undefined>,
	PlayerFormatOptionValue<Options, "stats", undefined>,
	PlayerFormatOptionValue<Options, "season", undefined>,
	PlayerFormatOptionValue<Options, "seasonRange", undefined>,
	SeasonTypeSingle<SeasonTypeOption>,
	SeasonTypeIncluded<SeasonTypeOption, "playoffs">,
	SeasonTypeIncluded<SeasonTypeOption, "regularSeason">,
	SeasonTypeIncluded<SeasonTypeOption, "combined">,
	PlayerFormatOptionValue<Options, "showNoStats", false>,
	PlayerFormatOptionValue<Options, "showRookies", false>,
	PlayerFormatOptionValue<Options, "careerStatsByTeam", false>,
	PlayerFormatOptionValue<Options, "careerStatsScaled", undefined>
>;

// Output of player.formatAll for a given set of options
export type PlayerFiltered<Options extends PlayerFormatOptions> =
	PlayerFilteredWithSeasonType<
		Options,
		PlayerFormatOptionValue<Options, "seasonType", "regularSeason">
	>;
