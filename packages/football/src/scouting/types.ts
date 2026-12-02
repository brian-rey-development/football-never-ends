// How much the scouts of a report spread around each other on a rating
export type Agreement = "Consistent" | "Mixed" | "Split";

// What names a player in a stream of error and in a cache key: his pid, or a name and birth year for a player who has none yet. Two players without a pid who share both are the same player to the model, and the cache can still tell them apart, because it keys on what the team knows of him and compares his ratings.
export type PlayerKey = string | number;

// A tid that belongs to no team, whose estimate has only what everybody knows
export const PUBLIC_TID = -1000;

// The part of a stats row that says how much the player played
export type ScoutingStatsRow = {
	season: number;
	tid: number;
	playoffs?: boolean;
	gp?: number;
	gs?: number;
	min?: number;
};

// The reports one team has on a player. A user's is one report, an AI team's is the reports of a season.
export type ReportKnowledge = {
	deliveredSeason: number;
	precision: number;
	count: number;
	first: number;
};

// What the model reads of a report the user asked for
type UserReport = {
	tid: number;
	precision: number;
	deliveredSeason: number;
};

// All the reports of one AI team on one player in one season, kept as a count because only how many there were and how much each added is ever read
export type AiScoutingReport = {
	season: number;

	// What each of them added to the team's precision about the player, on average when the team's budget changed in the season
	precision: number;
	count: number;

	// The number of the first of them, from the season times REPORTS_PER_SEASON_LIMIT, and the rest follow it. Each one's spread is drawn for its number, and a number is never used twice because the count only grows.
	first: number;
};

export type ScoutingPlayer = {
	pid?: number;
	scoutingReports?: readonly UserReport[];
	aiScoutingReports?: Readonly<Record<number, readonly AiScoutingReport[]>>;

	// Only what the league announces, which is all the team knows of an injury
	injuries?: readonly { season: number; games: number }[];

	// Required, because a player who was traded or released this season is still the team's own for his current row, and only his stats say so
	stats: readonly ScoutingStatsRow[];
	tid: number;
	firstName: string;
	lastName: string;
	born: { year: number };
	draft: { year: number };
};

// Everything that decides how well one team knows one player, as a flat object of primitives. An estimate is a pure function of this and the player. Every field is listed in one of KEY_FIELDS, GENERATION_FIELDS and DERIVED_FIELDS (keys.ts), which the compiler checks, and KEY_FIELDS is what a cache keys on.
export type SdContext = {
	scoutingLevel: number;

	// The league, so what was cached for another one is never reused
	lid: number;

	// The current season, which the timeline of what the team knew runs up to, and the season of the row being estimated, which is an earlier one for a past row
	season: number;
	rowSeason: number;
	ownTeam: boolean;

	reportPrecision: number;

	// Who the estimate is of, which the spread of the scouts of a report is drawn for
	playerKey: PlayerKey;

	// The team whose error stream the estimate draws from. The user's team shares the public stream, because what its scouts see is what the market sees plus their own work, and AI teams have streams of their own.
	errorTid: number;

	// The team whose departments lean, which is the perspective team itself even when its error stream is the public one, and the public tid for the market
	biasTid: number;

	// Whether the estimate is made for a decision of the AI (see purpose in EstimateOptions) about a team the AI controls right now, which is what grants the potential AI teams see
	aiPotential: boolean;

	// Whether the team can see the player's potential. The user's team can't until it owns the player or scouts him, and an AI decision can.
	potVisible: boolean;

	// Seasons the player played for the team, the reports delivered to it, and the injuries announced as season:severity. Past rows are estimated with what the team knew then, so all three are part of the key.
	ownSeasons: string;
	reportHistory: string;
	injuryHistory: string;

	// The share of a full-time season the market saw the player play in each season after his draft, as season:share
	playShares: string;

	// What the league prior for an unseen potential is computed from
	bornYear: number;
	draftYear: number;

	// The league's scouting seed, which decides every draw of error
	seed: number;
};

// What an estimate is for. The AI draws on potential when it decides, and what is shown to the user never does.
export type Purpose = "display" | "ai";

export type EstimateOptions = {
	// Skip position-specific ovrs/pots, which are the expensive part
	ovrs?: boolean;
	// Skip the position potentials alone, which cost an error each. Only what is shown to the user reads them.
	pots?: boolean;
	// Skip the ovr sd and intervals
	intervals?: boolean;
	// Ignore god mode and multi team mode
	force?: boolean;
	purpose?: Purpose;
};

// What estimateRatings takes, where the purpose is always said
export type EstimateRequest = EstimateOptions & { purpose: Purpose };

// What a view asks for, which never has a purpose because what is shown to the user never gets the potential AI teams see
export type DisplayOptions = Omit<EstimateOptions, "purpose">;

export type RatingsEstimate = {
	// How much the scouts of the user's reports on the player agreed about each rating, and the latest season one of them was delivered. Both are only there in the user's own view of a player the user has a report on, and never in an AI team's.
	agreement?: Readonly<Record<string, Agreement>>;
	lastScoutedSeason?: number;

	ratings: Record<string, number>;
	sds: Record<string, number>;
	ovr: number;

	// When potVisible is false this is the league prior for the player's ovr, age and position, which carries no information about his real potential, and potRange, potSd and pots are missing
	pot: number;
	potVisible: boolean;
	ovrs?: Record<string, number>;
	pots?: Record<string, number>;
	ovrSd?: number;
	potSd?: number;
	ovrRange?: [number, number];
	potRange?: [number, number];
};
