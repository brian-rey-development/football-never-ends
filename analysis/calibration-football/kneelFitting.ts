import { canKneelOutClock } from "@fne/football/sim";
import { REGULAR_SEASON } from "./nflRows.ts";
import type { RowReader } from "./rowReader.ts";

const FINAL_QUARTER = 4;
export const WINDOW_MINUTES = 6;
const SECONDS_PER_MINUTE = 60;
const SCRIMMAGE_YARDS = 100;
export const FIRST_LIMIT = 9;
export const LAST_LIMIT = 40;

export const COLUMNS = [
	"season_type",
	"play_type",
	"qb_kneel",
	"two_point_attempt",
	"down",
	"yardline_100",
	"qtr",
	"quarter_seconds_remaining",
	"score_differential",
	"defteam_timeouts_remaining",
] as const;

type Row = RowReader<(typeof COLUMNS)[number]>;

export type KneelSnap = {
	season: number;
	minutesLeft: number;
	down: number;
	scrimmage: number;
	lead: number;
	defenseLeft: number;
	kneel: boolean;
};

const KINDS = new Set(["run", "pass", "punt", "field_goal", "qb_spike"]);

const fieldsOf = (r: Row) => ({
	seconds: r.number("quarter_seconds_remaining"),
	lead: r.number("score_differential"),
	down: r.number("down"),
	toGoal: r.number("yardline_100"),
	defenseLeft: r.number("defteam_timeouts_remaining"),
});

const isCandidate = (r: Row) =>
	r.text("season_type") === REGULAR_SEASON &&
	r.number("qtr") === FINAL_QUARTER &&
	!r.flag("two_point_attempt") &&
	(r.flag("qb_kneel") || KINDS.has(r.text("play_type")));

type Fields = ReturnType<typeof fieldsOf>;

const isKnown = (f: Fields): f is { [K in keyof Fields]: number } =>
	Object.values(f).every((v) => v !== undefined);

// A snap of a leading offense in the last WINDOW_MINUTES of the game, kneel or not
export const toSnap = (r: Row, season: number): KneelSnap | undefined => {
	const f = fieldsOf(r);
	if (
		!isCandidate(r) ||
		!isKnown(f) ||
		f.lead <= 0 ||
		f.seconds > WINDOW_MINUTES * SECONDS_PER_MINUTE
	) {
		return undefined;
	}
	return {
		season,
		minutesLeft: f.seconds / SECONDS_PER_MINUTE,
		down: f.down,
		scrimmage: SCRIMMAGE_YARDS - f.toGoal,
		lead: f.lead,
		defenseLeft: f.defenseLeft,
		kneel: r.flag("qb_kneel"),
	};
};

export const disagreements = (snaps: readonly KneelSnap[], limit: number) =>
	snaps.filter(
		(s) =>
			canKneelOutClock({
				minutesLeft: s.minutesLeft,
				down: s.down,
				scrimmage: s.scrimmage,
				lead: s.lead,
				timeoutsLeft: s.defenseLeft,
				limit,
			}) !== s.kneel,
	).length;

const LIMITS = Array.from(
	{ length: LAST_LIMIT - FIRST_LIMIT + 1 },
	(_, i) => FIRST_LIMIT + i,
);

export const profile = (snaps: readonly KneelSnap[]) =>
	LIMITS.map((limit) => ({ limit, errors: disagreements(snaps, limit) }));

// The lead with the fewest disagreements, the lowest of those that tie
export const bestLimit = (snaps: readonly KneelSnap[]) =>
	profile(snaps).reduce((best, next) =>
		next.errors < best.errors ? next : best,
	);
