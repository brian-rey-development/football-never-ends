import {
	REGULAR_SEASON,
	REQUIRED_COLUMNS,
	toPlay,
	toTwoPointTry,
} from "./nflRows.ts";
import type { RowReader } from "./rowReader.ts";
import { creditTimeout, type Pending } from "./timeoutCredit.ts";
import { closesDrive, isTimeoutRow } from "./snapLog.ts";
import type { Play, TwoPointTry } from "./types.ts";

export const CLOCK_COLUMNS = [
	...REQUIRED_COLUMNS,
	"defteam",
	"timeout",
	"timeout_team",
	"out_of_bounds",
	"penalty",
	"fumble_lost",
	"posteam_timeouts_remaining",
	"defteam_timeouts_remaining",
] as const;

export type ClockSnap = {
	play: Play;
	gapSeconds: number | undefined;
	outOfBounds: boolean;
	otherStop: boolean;
	offenseTimeout: boolean;
	defenseTimeout: boolean;
	offenseTimeouts: number;
	defenseTimeouts: number;
};

export type TwoPointRow = TwoPointTry & { isPass: boolean };

type PendingSnap = Pending<ClockSnap>;

const SECONDS_PER_MINUTE = 60;

export type ClockRow = RowReader<(typeof CLOCK_COLUMNS)[number]>;

const startSnap = (play: Play, r: ClockRow): PendingSnap => ({
	offense: r.text("posteam"),
	defense: r.text("defteam"),
	snap: {
		play,
		gapSeconds: undefined,
		outOfBounds: r.flag("out_of_bounds"),
		otherStop: r.flag("penalty") || r.flag("fumble_lost"),
		offenseTimeout: false,
		defenseTimeout: false,
		offenseTimeouts: r.number("posteam_timeouts_remaining") ?? 0,
		defenseTimeouts: r.number("defteam_timeouts_remaining") ?? 0,
	},
});

const withGap = (pending: PendingSnap, next: Play | undefined): ClockSnap => {
	const { play } = pending.snap;
	const continues =
		next !== undefined &&
		next.drive === play.drive &&
		next.quarter === play.quarter;
	return {
		...pending.snap,
		gapSeconds: continues
			? (play.minutesLeft - next.minutesLeft) * SECONDS_PER_MINUTE
			: undefined,
	};
};

export type ClockData = { snaps: ClockSnap[]; twoPoints: TwoPointRow[] };

// A timeout row is a no_play row and a failed challenge is a timeout on its own play row, and a kick or a try ends the snaps a timeout row can be credited to, the same as in snapLog.ts. A qb_spike or qb_kneel row is not a snap here, so its time and its stopped clock fold into the gap of the play before it, which is the gap to the next real scrimmage play. Nullified plays with a penalty keep their row if nflverse kept it as a pass or run.
export const collectSnaps = async (
	rows: AsyncIterable<ClockRow>,
	season: number,
	into: ClockData,
) => {
	let pending: PendingSnap | undefined;
	for await (const r of rows) {
		if (r.text("season_type") !== REGULAR_SEASON) {
			continue;
		}
		const two = toTwoPointTry(r, season);
		if (two) {
			into.twoPoints.push({ ...two, isPass: r.text("play_type") === "pass" });
		}
		if (isTimeoutRow(r)) {
			creditTimeout(pending, r.text("timeout_team"));
			continue;
		}
		const { play } = toPlay(r, season);
		if (!play) {
			if (pending && closesDrive(r)) {
				into.snaps.push(withGap(pending, undefined));
				pending = undefined;
			}
			continue;
		}
		if (pending) {
			into.snaps.push(withGap(pending, play));
		}
		pending = startSnap(play, r);
		if (r.flag("timeout")) {
			creditTimeout(pending, r.text("timeout_team"));
		}
	}
	if (pending) {
		into.snaps.push(withGap(pending, undefined));
	}
};
