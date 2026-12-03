import { toDrives } from "./drives.ts";
import { toPlay } from "./plays.ts";
import { toSegments } from "./segments.ts";
import { laneSummaries, personnelUsage, teamSummaries } from "./summary.ts";
import type {
	GameInfo,
	MatchEvent,
	MatchState,
	Pair,
	Play,
	PlayKind,
	Segment,
	WinPoint,
} from "./types.ts";
import {
	finalWinProbability,
	snapExpectedPoints,
	snapWinProbability,
	valueAfter,
} from "./value.ts";

const SECONDS_PER_MINUTE = 60;
const VALUED_KINDS: ReadonlySet<PlayKind> = new Set([
	"pass",
	"sack",
	"run",
	"kneel",
	"punt",
	"fieldGoal",
	"penalty",
]);

const finalScore = (segments: readonly Segment[]): Pair<number> => {
	const last = segments.at(-1);
	return last
		? [
				last.scoreBefore[0] + last.points[0],
				last.scoreBefore[1] + last.points[1],
			]
		: [0, 0];
};

const valuePlay =
	(
		segments: readonly Segment[],
		wps: readonly number[],
		end: number | undefined,
	) =>
	(base: Omit<Play, "ep" | "epa" | "wp" | "wpa">, i: number): Play => {
		const segment = segments[i]!;
		const ep = VALUED_KINDS.has(base.kind)
			? snapExpectedPoints(segment)
			: undefined;
		const after = valueAfter(segment, segments[i + 1]);
		const nextWp = wps[i + 1] ?? end;
		return {
			...base,
			ep,
			epa: ep !== undefined && after !== undefined ? after - ep : undefined,
			wp: wps[i]!,
			wpa: nextWp === undefined ? undefined : nextWp - wps[i]!,
		};
	};

const winSeries = (
	plays: readonly Play[],
	end: number | undefined,
	gameSeconds: number,
): WinPoint[] => {
	const points = plays.map((p) => ({
		elapsed: p.elapsed,
		wp: p.wp,
		playId: p.id,
	}));
	return end === undefined
		? points
		: [...points, { elapsed: gameSeconds, wp: end, playId: undefined }];
};

export const deriveMatch = (
	events: readonly MatchEvent[],
	info: GameInfo,
): MatchState => {
	const segments = toSegments(events);
	const over = events.some((e) => e.type === "gameOver");
	const end = over ? finalWinProbability(finalScore(segments)) : undefined;
	const wps = segments.map((s) => snapWinProbability(s, info));
	const plays = segments
		.map((s, i) => toPlay(s, segments[i + 1], i, info))
		.map(valuePlay(segments, wps, end));
	const regulation = info.numPeriods * info.quarterLength * SECONDS_PER_MINUTE;
	const gameSeconds = Math.max(regulation, plays.at(-1)?.elapsed ?? 0);
	const drives = toDrives(plays, { ...info, over });
	return {
		plays,
		drives,
		winSeries: winSeries(plays, end, gameSeconds),
		teams: teamSummaries(plays, drives),
		lanes: laneSummaries(plays),
		personnel: personnelUsage(plays),
		gameSeconds,
		current: plays.at(-1),
	};
};

export type * from "./types.ts";
