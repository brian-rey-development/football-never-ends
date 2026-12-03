export type PlayKind = "pass" | "sack" | "aborted" | "scramble" | "run";

export type Play = {
	down: number;
	toGo: number;
	kind: PlayKind;
	intendedYds: number | undefined;
	complete: boolean;
	interception: boolean;
	yds: number;
	yardsToGoal: number;
	quarter: number;
	minutesLeft: number;
	scoreDiff: number;
	td: boolean;
	drive: string;
	/** The window a player's stat is accumulated over for stability, an NFL season or a block of 17 simulated games. */
	period: number;
	passerId: string | undefined;
	rusherId: string | undefined;
	targetId: string | undefined;
	teamGame: string;
	team: string;
};

export type FourthDownChoice = "go" | "fieldGoal" | "punt";

export type FourthDown = {
	toGo: number;
	yardsToGoal: number;
	choice: FourthDownChoice;
	converted: boolean;
};

export type GameResult = {
	scores: readonly [number, number];
	teams: readonly [string, string];
};

export type TwoPointTry = { team: string; success: boolean };

export type SnapKind =
	| "pass"
	| "run"
	| "kneel"
	| "spike"
	| "punt"
	| "fieldGoal";

export type DriveCause = "kickoff" | "punt" | "turnover" | "downs" | "other";

export type DriveStart = {
	quarter: number;
	minutesLeft: number;
	cause: DriveCause;
};

export type ClockClass = "running" | "stopped" | "unknown";

/** Every snap of a game in the same shape for the NFL and the sim, with the timeouts left at the snap and the timeouts called after it. */
export type LogSnap = {
	game: string;
	quarter: number;
	minutesLeft: number;
	/** From the offense's side, before the snap. */
	scoreDiff: number;
	offenseLeft: number;
	defenseLeft: number;
	kind: SnapKind;
	/** What the clock was doing when a timeout could be called after the play. Stopped is an incomplete pass, a spike, a penalty, a turnover, or going out of bounds when the next snap comes within ten seconds. Unknown is going out of bounds with a timeout after it, because the timeout stopped the clock itself and the gap cannot say whether the play had, so the snap is left out of the timeout rates. */
	clockClass: ClockClass;
	/** NFL only: the play went out of bounds and nothing else stopped the clock, so its class came from the gap to the next snap, or is unknown when a timeout came. The sim does not log it, because going out of bounds is a draw inside its clock class. */
	outOfBounds?: boolean;
	/** The play scored points, with a touchdown, a return touchdown or a safety, so no timeout can follow it. */
	scored: boolean;
	drive: string;
	driveStart: DriveStart;
	offenseTimeout: boolean;
	defenseTimeout: boolean;
};

export type Dataset = {
	plays: readonly Play[];
	fourthDowns: readonly FourthDown[];
	games: readonly GameResult[];
	nullifiedSnaps: number;
	twoPoints: readonly TwoPointTry[];
	snapLog: readonly LogSnap[];
	gameIds: readonly string[];
};

export type MetricUnit = "count" | "pct" | "yds" | "pts" | "corr";
export type Status = "ok" | "warn" | "off";

export type Measurement = { value: number | null; n: number; se?: number };

export type Metric = {
	id: string;
	label: string;
	unit: MetricUnit;
	group: string;
	compute: (data: Dataset) => Measurement;
};

export type PlayerStatId =
	| "qb_comp_pct"
	| "qb_ypa"
	| "rb_ypc"
	| "rec_catch_rate"
	| "qb_scramble_rate";

export type PlayerSeason = {
	playerId: string;
	period: number;
	value: number;
};

export type Dispersion = {
	n: number;
	mean: number | null;
	sd: number | null;
	p10: number | null;
	p90: number | null;
};

/** r is over every consecutive pair of seasons, n counts distinct players because one player's pairs are not independent. */
export type Stability = { r: number | null; n: number };

export type Results = {
	metrics: Record<string, Measurement>;
	dispersion: Record<string, Dispersion>;
	stability: Record<string, Stability>;
};

export type Targets = Results & {
	seasons: number[];
	source: string;
	sample: {
		games: number;
		teamGames: number;
		scrimmagePlays: number;
		fourthDowns: number;
	};
};

export type RatingLink = { label: string; r: number | null; n: number };

export type SimOnlyRow = {
	label: string;
	unit: MetricUnit;
	measurement: Measurement;
};
