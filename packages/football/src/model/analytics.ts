import type { ProfileValueFormat } from "../players/profile/types.ts";

export const ANALYTICS_TABS = [
	"team",
	"league",
	"players",
	"compare",
	"games",
] as const;

export type AnalyticsTab = (typeof ANALYTICS_TABS)[number];

// A season played before advanced tracking has box scores only, which feed the team and league views but not players, comparisons or win probability
export const BOX_SCORE_TABS: readonly AnalyticsTab[] = ["team", "league"];

export type AnalyticsMetric = {
	key: string;
	label: string;
	short: string;
	format: ProfileValueFormat;
	lowerIsBetter: boolean;
};

export type AnalyticsTeam = {
	tid: number;
	abbrev: string;
	region: string;
	name: string;
	colors: [string, string, string] | undefined;
};

// A value placed in the league: rank 1 is the best, the percentile is 100 at the best, both already oriented by whether lower is better
export type Ranked = {
	value: number;
	rank: number;
	percentile: number;
	median: number;
};

export type UnitRow = {
	metric: AnalyticsMetric;
	offense: Ranked;
	defense: Ranked;
};

// One row of a paired offense and defense chart, such as a drive outcome or a down. The medians are the league's, drawn as ticks
export type PairedRow = {
	key: string;
	label: string;
	offense: number;
	defense: number;
	offenseMedian: number;
	defenseMedian: number;
};

export type WeekRow = {
	gid: number;
	week: number;
	opponent: string;
	result: "W" | "L" | "T";
	score: string;
	// Undefined for a game played before advanced tracking
	offense: number | undefined;
	defense: number | undefined;
};

export type PlayerBar = {
	pid: number;
	name: string;
	pos: string;
	value: number;
	note: string;
};

export type TeamHeader = {
	record: string;
	oneScore: string;
	pointDiff: number;
	// EPA per play, or yards per play for a season played before tracking
	efficiency: { kind: "epa" | "yards"; offense: Ranked; defense: Ranked };
	pointsPerDrive: { offense: Ranked; defense: Ranked };
};

export type TeamTabData = {
	units: UnitRow[];
	weeks: WeekRow[];
	driveOutcomes: PairedRow[];
	pointsByStart: PairedRow[];
	successByDown: PairedRow[];
	offenseByPlayer: PlayerBar[];
	coverageByPlayer: PlayerBar[];
	sacksByPlayer: PlayerBar[];
};

export type LeagueRow = {
	team: AnalyticsTeam;
	offense: Record<string, number>;
	defense: Record<string, number>;
};

export type LeagueTabData = {
	metrics: AnalyticsMetric[];
	rows: LeagueRow[];
};

export const PLAYER_GROUPS = ["QB", "RB", "WR", "PR", "COV", "K"] as const;

export type PlayerGroup = (typeof PLAYER_GROUPS)[number];

export type PlayerRow = {
	pid: number;
	name: string;
	tid: number;
	abbrev: string;
	pos: string;
	age: number;
	volume: number;
	capHit: number | undefined;
	values: Record<string, number>;
};

export type PlayersTabData = {
	group: PlayerGroup;
	groups: { id: PlayerGroup; label: string }[];
	volumeLabel: string;
	metrics: AnalyticsMetric[];
	x: string;
	y: string;
	bars: string[];
	table: string[];
	rows: PlayerRow[];
};

export type GameRow = {
	gid: number;
	week: number;
	opponent: AnalyticsTeam;
	home: boolean;
	result: "W" | "L" | "T";
	score: string;
	// Win probability of the chosen team, 0 to 1, averaged over the snaps, its lowest and highest, and the largest change between two snaps
	avgWp: number | undefined;
	low: number | undefined;
	high: number | undefined;
	swing: number | undefined;
	// The lowest and highest in the second half of the snaps, which mark a comeback or a blown lead without counting the pregame spread
	lateLow: number | undefined;
	lateHigh: number | undefined;
	ownPts: number;
	oppPts: number;
};

export type GameControl = {
	oneScore: string;
	comebacks: number;
	blown: number;
};

export type GameStat = {
	key: string;
	label: string;
	format: ProfileValueFormat;
	own: number;
	opp: number;
};

export type GameDrive = {
	n: number;
	own: boolean;
	start: string;
	plays: number;
	yards: number;
	time: string;
	result: string;
};

export type GameDetail = {
	row: GameRow;
	wp: number[] | undefined;
	stats: GameStat[];
	drives: GameDrive[];
};

export type GamesTabData = {
	control: GameControl;
	games: GameRow[];
	game: GameDetail | undefined;
};

export const MAX_COMPARED = 4;

export type DepthBucket = {
	key: string;
	label: string;
	att: number;
	cmpPct: number;
	epa: number;
};

export type DepthRow = {
	pid: number;
	buckets: DepthBucket[];
	q4Dropbacks: number;
	q4Epa: number;
};

export type CompareTabData = {
	group: PlayerGroup;
	groups: { id: PlayerGroup; label: string }[];
	volumeLabel: string;
	metrics: AnalyticsMetric[];
	key: string;
	table: string[];
	context: string[];
	// Every qualified player of the group, for the distribution and the cap chart
	rows: PlayerRow[];
	selected: number[];
	// Percentile of each selected player on each table metric, 100 at the best
	percentiles: Record<number, Record<string, number>>;
	weeks: number[];
	byWeek: { pid: number; values: (number | undefined)[] }[];
	depth: DepthRow[] | undefined;
};

export type AnalyticsBase = {
	tab: AnalyticsTab;
	season: number;
	seasons: number[];
	team: AnalyticsTeam;
	teams: AnalyticsTeam[];
	userTid: number;
	tracked: boolean;
	played: boolean;
	header: TeamHeader;
	detail: string | undefined;
};

export type AnalyticsTabs = {
	teamTab?: TeamTabData;
	league?: LeagueTabData;
	players?: PlayersTabData;
	games?: GamesTabData;
	compare?: CompareTabData;
};

export type FootballAnalytics = AnalyticsBase & AnalyticsTabs;
