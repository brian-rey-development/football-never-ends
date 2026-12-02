import type { Range } from "@fne/kernel";
export type ProfileValueFormat = "pct" | "dec1" | "dec2" | "int";

export type ProfileRating = Range & {
	key: string;
	ref: number | undefined;
	importance: number;
};

export type ProfileRatingGroup = {
	name: string;
	ratings: ProfileRating[];
};

export type ProfileAxis = {
	key: string;
	label: string;
	short: string;
	format: ProfileValueFormat;
	lowerIsBetter: boolean;
};

export type ProfileMetric = ProfileAxis & {
	value: number;
	median: number;
	percentile: number | undefined;
};

export type ProfileMetricGroup = {
	name: string;
	metrics: ProfileMetric[];
};

export type ProfilePoint = {
	pid: number;
	name: string;
	abbrev?: string;
	x: number;
	y: number;
	mine: boolean;
	subject: boolean;
};

export type ProfileLead =
	| {
			kind: "scatter";
			title: string;
			x: ProfileAxis;
			y: ProfileAxis;
			points: ProfilePoint[];
	  }
	| {
			kind: "distribution";
			title: string;
			axis: ProfileAxis;
			values: number[];
			subject: number | undefined;
			median: number;
	  };

export type ProfileMarketPoint = {
	pid: number;
	name: string;
	salary: number;
	values: Record<string, number>;
	mine: boolean;
	subject: boolean;
};

export type ProfileMarket = {
	metrics: ProfileAxis[];
	medians: Record<string, number>;
	points: ProfileMarketPoint[];
};

export type ProfileStatCell = {
	label: string;
	value: string;
};

export type ProfileGame = {
	gid: number;
	week: number;
	// Pro games only, a college game has no box score page
	tid?: number;
	oppTid?: number;
	opp: string;
	home: boolean;
	result: string;
	cells: string[];
	value: number;
};

export type ProfileGames = {
	season?: number;
	metric: ProfileAxis;
	reference: number;
	columns: string[];
	rows: ProfileGame[];
};

export type ProfileKickBucket = {
	label: string;
	made: number;
	att: number;
	leagueRate: number;
};

export type ProfilePerformance = {
	season: number;
	team: string;
	gp: number;
	qualified: boolean;
	poolSize: number;
	seasonLine: ProfileStatCell[];
	groups: ProfileMetricGroup[];
	supporting: ProfileMetric[];
	starts: number | undefined;
	lead: ProfileLead | undefined;
	market: ProfileMarket | undefined;
	games: ProfileGames | undefined;
	kicks: ProfileKickBucket[] | undefined;
};

export type ProfileTableRow = {
	season: number;
	team: string;
	cells: string[];
	// Favorable percentile among qualified players at the position that season, per cell
	percentiles?: (number | undefined)[];
	current: boolean;
};

export type ProfileTable = {
	columns: { label: string; title: string }[];
	rows: ProfileTableRow[];
	total: string[] | undefined;
	league?: { season: number; cells: string[] };
};

export type ProfileDevelopmentRow = Range & {
	season: number;
	age: number;
};

export type ProfileAgeBand = {
	age: number;
	p25: number;
	p50: number;
	p75: number;
};

export type ProfileFitRow = Range & {
	pid: number;
	name: string;
	age: number;
	amount: number | undefined;
	exp: number | undefined;
	injured: boolean;
	subject: boolean;
};

export type ProfileFit = {
	abbrev: string;
	region: string;
	mine: boolean;
	starters: number;
	rows: ProfileFitRow[];
	slotOvrs: (number | undefined)[];
};

export type ProfileStatPair = { value: string; unit: string };

export type ProfileCollegeLink = { name: string; abbrev: string };

export type ProfileCollegeProgram = {
	name: string;
	abbrev: string | undefined;
	logo: string | undefined;
	color: string | undefined;
};

export type ProfileCollegeSeason = {
	season: number;
	program: ProfileCollegeProgram;
	classLabel: string;
	// Set on the first season he plays for a new program, with the program he left
	transferredFrom: ProfileCollegeProgram | undefined;
	gp: number;
	gs: number;
	line: ProfileStatPair[];
	// The headline advanced figures of his position, left out for a season played before they were tracked
	metrics?: ProfileStatPair[];
	awards: string[];
};

export type ProfileCollege = {
	stars: 2 | 3 | 4 | 5;
	seasons: ProfileCollegeSeason[];
};

// Where a player stands decides what the profile can say about him: a draft prospect has no contract, games or demand yet
export type ProfileStatus = "rostered" | "freeAgent" | "prospect" | "retired";

export type LedgerKind = "paid" | "guaranteed" | "open" | "dead";

// One contract's money for one season, by who pays it and whether it is spent, locked in, still cuttable or owed to a player who is gone
export type LedgerRow = {
	season: number;
	tid: number;
	amount: number;
	kind: LedgerKind;
};

export type ProfileContract = {
	years: { season: number; amount: number }[];
	ledger: LedgerRow[];
	salaryCap: number;
	exp: number | undefined;
	freeAgentAge: number | undefined;
	asking: boolean;
	capSpace: number | undefined;
	capAfter: number | undefined;

	// Last season a release now would still owe, which is before startSeason when nothing is. Undefined for a contract that is fully guaranteed or that does not exist yet.
	guarantee: { startSeason: number; through: number } | undefined;
};

export type ProfileAvailability = {
	gamesRemaining: number;
	missedBySeason: { season: number; games: number }[];
	injuryType: string | undefined;
	gamesMissedCareer: number;
	careerInjuries: number;
	lastInjury:
		| { type: string; season: number; games: number; severity: string }
		| undefined;
};

export type ProfileMarketView = {
	ovr: Range;
	pot: Range;
};

export type FootballProfile = {
	status: ProfileStatus;
	archetype: string | undefined;
	pos: string;
	posName: string;
	ovr: Range;
	pot: Range | undefined;
	market: ProfileMarketView;
	starterOvr: number | undefined;
	ratingGroups: ProfileRatingGroup[];
	otherRatings: ProfileRating[];
	yearsInLeague: number;
	performance: ProfilePerformance | undefined;
	career: ProfileTable | undefined;
	advanced: ProfileTable | undefined;
	development: ProfileDevelopmentRow[];
	ageBand: ProfileAgeBand[];
	fit: ProfileFit | undefined;
	contract: ProfileContract;
	availability: ProfileAvailability;
	college?: ProfileCollege;
	collegeProgram: ProfileCollegeLink | undefined;
};

export const formatProfileValue = (
	value: number,
	format: ProfileValueFormat,
) => {
	if (format === "pct") {
		return `${(value * 100).toFixed(1)}%`;
	}
	if (format === "dec1") {
		return value.toFixed(1);
	}
	if (format === "dec2") {
		return value.toFixed(2);
	}
	return Math.round(value).toLocaleString("en-US");
};
