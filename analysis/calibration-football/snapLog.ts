import { REGULAR_SEASON, REQUIRED_COLUMNS } from "./nflRows.ts";
import type { RowReader } from "./rowReader.ts";
import { required } from "./stats.ts";
import { creditTimeout, type Pending } from "./timeoutCredit.ts";
import type { DriveCause, DriveStart, LogSnap, SnapKind } from "./types.ts";

export const LOG_COLUMNS = [
	...REQUIRED_COLUMNS,
	"defteam",
	"timeout",
	"timeout_team",
	"posteam_timeouts_remaining",
	"defteam_timeouts_remaining",
	"drive_start_transition",
	"drive_game_clock_start",
	"drive_quarter_start",
	"out_of_bounds",
	"fumble_lost",
	"return_touchdown",
	"safety",
] as const;

export type LogRow = RowReader<(typeof LOG_COLUMNS)[number]>;

export type SnapLogData = { snaps: LogSnap[]; gameIds: string[] };

const SECONDS_PER_MINUTE = 60;
const TIMEOUT_DESCRIPTION = "Timeout #";

const SNAP_KINDS: Record<string, SnapKind> = {
	pass: "pass",
	run: "run",
	qb_kneel: "kneel",
	qb_spike: "spike",
	punt: "punt",
	field_goal: "fieldGoal",
};

const CLOSING_PLAYS = new Set(["kickoff", "extra_point", "punt", "field_goal"]);

const DRIVE_CAUSES: Record<string, DriveCause> = {
	KICKOFF: "kickoff",
	ONSIDE_KICK: "kickoff",
	MUFFED_KICKOFF: "kickoff",
	PUNT: "punt",
	MUFFED_PUNT: "punt",
	BLOCKED_PUNT: "punt",
	INTERCEPTION: "turnover",
	FUMBLE: "turnover",
	DOWNS: "downs",
};

const minutesOf = (clock: string) => {
	const [minutes, seconds] = clock.split(":").map(Number);
	return (
		required(minutes, `minutes of ${clock}`) +
		required(seconds, `seconds of ${clock}`) / SECONDS_PER_MINUTE
	);
};

const driveStartOf = (r: LogRow, quarter: number, minutesLeft: number) => {
	const clock = r.id("drive_game_clock_start");
	const start: DriveStart = {
		quarter: r.number("drive_quarter_start") ?? quarter,
		minutesLeft: clock === undefined ? minutesLeft : minutesOf(clock),
		cause: DRIVE_CAUSES[r.text("drive_start_transition")] ?? "other",
	};
	return start;
};

type PendingSnap = Pending<LogSnap> & { outOfBounds: boolean };

export const isTimeoutRow = (r: RowReader<"desc">) =>
	r.text("desc").startsWith(TIMEOUT_DESCRIPTION);

// The clock is stopped once the play is over, before any timeout is called. Going out of bounds counts only when the next snap comes within RUNNING_GAP_SECONDS, because the NFL clock restarts when the ball is ready, see settleOutOfBounds. The two-minute warning is not a stop here, because a team that calls a timeout ahead of it leaves a next snap above two minutes, so labelling the snaps that run into it by where the next snap falls would pick the class by the outcome and leave the running class nothing but the timeouts.
const stoppedByPlay = (r: LogRow, kind: SnapKind) =>
	kind === "spike" ||
	(kind === "pass" && !r.flag("sack") && !r.flag("complete_pass")) ||
	r.flag("penalty") ||
	r.flag("interception") ||
	r.flag("fumble_lost");

type Header = {
	kind: SnapKind;
	quarter: number;
	seconds: number;
	scoreDiff: number;
	offenseLeft: number;
	defenseLeft: number;
	offense: string;
};

const readHeader = (r: LogRow): Header | undefined => {
	const kind = SNAP_KINDS[r.text("play_type")];
	const quarter = r.number("qtr");
	const seconds = r.number("quarter_seconds_remaining");
	const scoreDiff = r.number("score_differential");
	const offenseLeft = r.number("posteam_timeouts_remaining");
	const defenseLeft = r.number("defteam_timeouts_remaining");
	const offense = r.text("posteam");
	if (
		kind === undefined ||
		r.flag("two_point_attempt") ||
		offense === "" ||
		quarter === undefined ||
		seconds === undefined ||
		scoreDiff === undefined ||
		offenseLeft === undefined ||
		defenseLeft === undefined
	) {
		return undefined;
	}
	return {
		kind,
		quarter,
		seconds,
		scoreDiff,
		offenseLeft,
		defenseLeft,
		offense,
	};
};

const scoredOn = (r: LogRow) =>
	r.flag("pass_touchdown") ||
	r.flag("rush_touchdown") ||
	r.flag("return_touchdown") ||
	r.flag("safety");

const snapOf = (r: LogRow, header: Header, game: string): LogSnap => {
	const minutesLeft = header.seconds / SECONDS_PER_MINUTE;
	const stopped = stoppedByPlay(r, header.kind);
	return {
		game,
		quarter: header.quarter,
		minutesLeft,
		scoreDiff: header.scoreDiff,
		offenseLeft: header.offenseLeft,
		defenseLeft: header.defenseLeft,
		kind: header.kind,
		clockClass: stopped ? "stopped" : "running",
		outOfBounds: r.flag("out_of_bounds") && !stopped,
		scored: scoredOn(r),
		drive: `${game}|${r.text("drive")}`,
		driveStart: driveStartOf(r, header.quarter, minutesLeft),
		offenseTimeout: false,
		defenseTimeout: false,
	};
};

const toSnap = (r: LogRow, season: number): PendingSnap | undefined => {
	const header = readHeader(r);
	if (!header) {
		return undefined;
	}
	return {
		offense: header.offense,
		defense: r.text("defteam"),
		outOfBounds: r.flag("out_of_bounds"),
		snap: snapOf(r, header, `${season}|${r.text("game_id")}`),
	};
};

// Out of bounds ends the running clock only within this many seconds of the next snap, see settleOutOfBounds
export const RUNNING_GAP_SECONDS = 10;

const hadTimeout = (snap: LogSnap) =>
	snap.offenseTimeout || snap.defenseTimeout;

const goesOutOfBoundsQuickly = (
	pending: PendingSnap,
	r: LogRow,
	season: number,
) => {
	const seconds = r.number("quarter_seconds_remaining");
	const { snap } = pending;
	return (
		seconds !== undefined &&
		r.number("qtr") === snap.quarter &&
		`${season}|${r.text("game_id")}` === snap.game &&
		snap.minutesLeft * SECONDS_PER_MINUTE - seconds <= RUNNING_GAP_SECONDS
	);
};

// The NFL clock restarts when the ball is ready, so going out of bounds stopped it only when the next snap came within RUNNING_GAP_SECONDS, in every phase alike. A timeout after the snap stops the clock itself, so the gap says nothing and the snap is unknown, which keeps the stopped class from taking every timeout and only the fast gaps without one.
const settleOutOfBounds = (pending: PendingSnap, r: LogRow, season: number) => {
	const { snap } = pending;
	if (!pending.outOfBounds || snap.clockClass === "stopped") {
		return;
	}
	if (hadTimeout(snap)) {
		snap.clockClass = "unknown";
	} else if (goesOutOfBoundsQuickly(pending, r, season)) {
		snap.clockClass = "stopped";
	}
};

// A kick or a try ends the run of scrimmage snaps, so a timeout row after it is not credited to the snap before it
export const closesDrive = (r: RowReader<"play_type" | "two_point_attempt">) =>
	CLOSING_PLAYS.has(r.text("play_type")) || r.flag("two_point_attempt");

// A timeout row belongs to the scrimmage snap before it, unless a kickoff, a try or a kick came in between, as in clockSnaps.ts. A failed challenge is a timeout written on the play row itself.
export const logCollector = (season: number, into: SnapLogData) => {
	let pending: PendingSnap | undefined;
	const seen = new Set<string>();
	const addPlay = (r: LogRow) => {
		if (pending) {
			settleOutOfBounds(pending, r, season);
		}
		const next = toSnap(r, season);
		if (!next) {
			pending = closesDrive(r) ? undefined : pending;
			return;
		}
		if (r.flag("timeout")) {
			creditTimeout(next, r.text("timeout_team"));
		}
		into.snaps.push(next.snap);
		pending = closesDrive(r) ? undefined : next;
	};
	const add = (r: LogRow) => {
		if (r.text("season_type") !== REGULAR_SEASON) {
			return;
		}
		seen.add(`${season}|${r.text("game_id")}`);
		if (isTimeoutRow(r)) {
			creditTimeout(pending, r.text("timeout_team"));
			return;
		}
		addPlay(r);
	};
	return { add, finish: () => into.gameIds.push(...seen) };
};

export const collectLog = async (
	rows: AsyncIterable<LogRow>,
	season: number,
	into: SnapLogData,
) => {
	const collector = logCollector(season, into);
	for await (const r of rows) {
		collector.add(r);
	}
	collector.finish();
};
