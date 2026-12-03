import type {
	PassLocation,
	PlayByPlayEventOutput,
	RunLane,
	PlayByPlayEvent,
	TeamNum,
	DriveResult,
	DriveSummary,
	PlayKind,
	GameInfo,
	Pair,
} from "@fne/football";

export type MatchEvent = PlayByPlayEvent<PlayByPlayEventOutput>;
export type SnapEvent = Extract<MatchEvent, { type: "clock" }>;
export type { DriveResult, GameInfo, Pair, PlayKind };

export type Segment = {
	snap: SnapEvent;
	events: MatchEvent[];
	scoreBefore: Pair<number>;
	points: Pair<number>;
	timeouts: Pair<number>;
	offenseStats: Map<string, number>;
	closed: boolean;
};

export type PassDetail = {
	passer: string | undefined;
	target: string | undefined;
	complete: boolean;
	intercepted: boolean;
	airYds: number | undefined;
	yac: number | undefined;
	loc: PassLocation | undefined;
};

export type RunDetail = {
	rusher: string | undefined;
	lane: RunLane | undefined;
};

export type PenaltyDetail = {
	name: string;
	t: TeamNum;
	player: string | undefined;
	yds: number;
	accepted: boolean;
};

export type KickDetail = {
	kicker: string | undefined;
	yds: number;
	made: boolean | undefined;
	touchback: boolean;
	returner: string | undefined;
	returnYds: number | undefined;
};

export type Play = {
	id: number;
	t: TeamNum;
	kind: PlayKind;
	quarter: number;
	clock: number;
	elapsed: number;
	down: number;
	toGo: number;
	scrimmage: number;
	yards: number;
	firstDown: boolean;
	touchdown: boolean;
	turnover: boolean;
	scoreBefore: Pair<number>;
	points: Pair<number>;
	personnel: string | undefined;
	defense: string | undefined;
	passer: string | undefined;
	pass: PassDetail | undefined;
	run: RunDetail | undefined;
	penalty?: PenaltyDetail;
	kick?: KickDetail;
	// The interceptor, the sacker or whoever recovered a lost fumble
	defender?: string;
	ep: number | undefined;
	epa: number | undefined;
	wp: number;
	wpa: number | undefined;
	closed: boolean;
};

export type Drive = DriveSummary;

export type WinPoint = {
	elapsed: number;
	wp: number;
	playId: number | undefined;
};

export type TeamSummary = {
	plays: number;
	yards: number;
	passYards: number;
	rushYards: number;
	yardsPerPlay: number;
	firstDowns: number;
	thirdDowns: Pair<number>;
	turnovers: number;
	epaPerPlay: number | undefined;
	successRate: number | undefined;
	explosive: number;
	possessionSeconds: number;
	sacks: number;
};

export type LaneSummary = {
	lane: RunLane;
	att: number;
	yds: number;
	success: number;
};

export type MatchState = {
	plays: Play[];
	drives: Drive[];
	winSeries: WinPoint[];
	teams: Pair<TeamSummary>;
	lanes: Pair<LaneSummary[]>;
	personnel: Pair<{ key: string; count: number }[]>;
	gameSeconds: number;
	current: Play | undefined;
};
