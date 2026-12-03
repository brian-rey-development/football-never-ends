import { BLOWOUT_POINTS } from "@fne/football/sim";
import { NFL_PERIODS } from "./constants.ts";
import { average } from "./stats.ts";
import { isCallable } from "./timeoutExposure.ts";
import type {
	Dataset,
	DriveCause,
	LogSnap,
	Measurement,
	Metric,
} from "./types.ts";

const GROUP = "Late game clock";
const WINDOW_MINUTES = 2;
const TIMEOUT_WINDOW_MINUTES = 2.5;
const FINAL_QUARTER = NFL_PERIODS;
const BEFORE_HALF_QUARTER = NFL_PERIODS / 2;
const BEFORE_HALF_WINDOW_MINUTES = 2;
const FIRST_SNAP_MINUTES = new Map([
	[BEFORE_HALF_QUARTER, BEFORE_HALF_WINDOW_MINUTES],
	[FINAL_QUARTER, TIMEOUT_WINDOW_MINUTES],
]);

type PerGame = (snaps: readonly LogSnap[]) => number | undefined;

const byGame = (data: Dataset) => {
	const games = new Map<string, LogSnap[]>(data.gameIds.map((id) => [id, []]));
	for (const snap of data.snapLog) {
		games.get(snap.game)?.push(snap);
	}
	return [...games.values()];
};

const perGame =
	(value: PerGame) =>
	(data: Dataset): Measurement =>
		average(byGame(data).flatMap((g) => value(g) ?? []));

const count = (snaps: readonly LogSnap[], test: (s: LogSnap) => boolean) =>
	snaps.filter(test).length;

const isScrimmage = (s: LogSnap) => s.kind === "pass" || s.kind === "run";

const inWindow = (s: LogSnap) =>
	s.quarter === FINAL_QUARTER &&
	s.minutesLeft > 0 &&
	s.minutesLeft < WINDOW_MINUTES;

const isLeading = (s: LogSnap) =>
	s.scoreDiff > 0 && s.scoreDiff < BLOWOUT_POINTS;

const isTrailing = (s: LogSnap) =>
	s.scoreDiff < 0 && s.scoreDiff > -BLOWOUT_POINTS;

const leadingWindow = (s: LogSnap) => inWindow(s) && isLeading(s);

const startedInside = (s: LogSnap) =>
	s.driveStart.quarter === FINAL_QUARTER &&
	s.driveStart.minutesLeft <= WINDOW_MINUTES;

// Timeouts left by the side that trails and the side that leads at the first snap in the window that is not tied, so a game level at the start of the window counts from the snap that breaks the tie and a game level to the end is left out
const timeoutsLeft =
	(quarter: number, side: "trailing" | "leading"): PerGame =>
	(snaps) => {
		const first = snaps.find(
			(s) =>
				s.quarter === quarter &&
				s.minutesLeft <= (FIRST_SNAP_MINUTES.get(quarter) ?? 0) &&
				s.scoreDiff !== 0,
		);
		if (!first) {
			return undefined;
		}
		const offenseTrails = first.scoreDiff < 0;
		return (side === "trailing") === offenseTrails
			? first.offenseLeft
			: first.defenseLeft;
	};

const callerDiff = (s: LogSnap, offense: boolean) =>
	offense ? s.scoreDiff : -s.scoreDiff;

// Only the snaps the sim can call a timeout after are counted, in the NFL and in the sim alike, see isCallable
const timeoutsWhere =
	(test: (s: LogSnap, callerDiff: number) => boolean): PerGame =>
	(snaps) =>
		snaps.reduce(
			(total, s, index) =>
				isCallable(s, snaps[index + 1])
					? total +
						(s.offenseTimeout && test(s, callerDiff(s, true)) ? 1 : 0) +
						(s.defenseTimeout && test(s, callerDiff(s, false)) ? 1 : 0)
					: total,
			0,
		);

const inTimeoutWindow = (s: LogSnap) =>
	s.quarter === FINAL_QUARTER && s.minutesLeft <= TIMEOUT_WINDOW_MINUTES;

const leadingSnapsBy =
	(test: (s: LogSnap) => boolean): PerGame =>
	(snaps) =>
		count(snaps, (s) => leadingWindow(s) && isScrimmage(s) && test(s));

const possessions =
	(test: (s: LogSnap) => boolean): PerGame =>
	(snaps) =>
		new Set(snaps.filter((s) => inWindow(s) && test(s)).map((s) => s.drive))
			.size;

const metric = (id: string, label: string, value: PerGame): Metric => ({
	id,
	label,
	unit: "count",
	group: GROUP,
	compute: perGame(value),
});

const causeMetric = (cause: DriveCause, label: string) =>
	metric(
		`late_leading_snaps_${cause}`,
		`Leading team's scrimmage plays in the last two minutes of a drive that started ${label}`,
		leadingSnapsBy((s) => s.driveStart.cause === cause),
	);

export const LATE_METRICS: Metric[] = [
	metric(
		"timeouts_left_q4_trailing",
		"Timeouts left to the trailing team at the first snap of the last 2:30",
		timeoutsLeft(FINAL_QUARTER, "trailing"),
	),
	metric(
		"timeouts_left_q4_leading",
		"Timeouts left to the leading team at the first snap of the last 2:30",
		timeoutsLeft(FINAL_QUARTER, "leading"),
	),
	metric(
		"timeouts_left_q2_trailing",
		"Timeouts left to the trailing team at the first snap of the last 2:00 of the half",
		timeoutsLeft(BEFORE_HALF_QUARTER, "trailing"),
	),
	metric(
		"timeouts_left_q2_leading",
		"Timeouts left to the leading team at the first snap of the last 2:00 of the half",
		timeoutsLeft(BEFORE_HALF_QUARTER, "leading"),
	),
	metric(
		"timeouts_per_game",
		"Timeouts per game, on the snaps the sim can call one after",
		timeoutsWhere(() => true),
	),
	metric(
		"timeouts_q1_q3",
		"Timeouts per game in the first and third quarters",
		timeoutsWhere((s) => s.quarter === 1 || s.quarter === 3),
	),
	metric(
		"timeouts_q2",
		"Timeouts per game in the second quarter",
		timeoutsWhere((s) => s.quarter === BEFORE_HALF_QUARTER),
	),
	metric(
		"timeouts_q4_early",
		"Timeouts per game in the fourth quarter before the last 2:30",
		timeoutsWhere(
			(s) =>
				s.quarter === FINAL_QUARTER && s.minutesLeft > TIMEOUT_WINDOW_MINUTES,
		),
	),
	metric(
		"timeouts_window_trailing",
		"Timeouts per game by the trailing team in the last 2:30",
		timeoutsWhere((s, diff) => inTimeoutWindow(s) && diff < 0),
	),
	metric(
		"timeouts_window_leading",
		"Timeouts per game by the leading team in the last 2:30",
		timeoutsWhere((s, diff) => inTimeoutWindow(s) && diff > 0),
	),
	metric(
		"late_leading_snaps",
		"Scrimmage plays per game by the leading team in the last two minutes",
		leadingSnapsBy(() => true),
	),
	metric(
		"late_leading_snaps_inside",
		"Of those, in drives that started inside the last two minutes",
		leadingSnapsBy(startedInside),
	),
	metric(
		"late_leading_snaps_before",
		"Of those, in drives that started earlier",
		leadingSnapsBy((s) => !startedInside(s)),
	),
	causeMetric("kickoff", "after a score or a kickoff"),
	causeMetric("punt", "after a punt"),
	causeMetric("turnover", "after a turnover"),
	causeMetric("downs", "after a failed fourth down"),
	metric(
		"late_leading_kneels",
		"Kneel-downs per game by the leading team in the last two minutes",
		(snaps) => count(snaps, (s) => leadingWindow(s) && s.kind === "kneel"),
	),
	metric(
		"late_leading_possessions",
		"Possessions per game of the leading team in the last two minutes",
		possessions(isLeading),
	),
	metric(
		"late_trailing_possessions",
		"Possessions per game of the trailing team in the last two minutes",
		possessions(isTrailing),
	),
];
