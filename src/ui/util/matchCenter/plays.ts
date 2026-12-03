import { elapsedSeconds, type TeamNum } from "@fne/football";
import type {
	GameInfo,
	KickDetail,
	MatchEvent,
	PenaltyDetail,
	PassDetail,
	Play,
	PlayKind,
	RunDetail,
	Segment,
} from "./types.ts";

const TOUCHDOWN_POINTS = 6;

type EventOf<K extends MatchEvent["type"]> = Extract<MatchEvent, { type: K }>;

const find = <K extends MatchEvent["type"]>(
	events: readonly MatchEvent[],
	type: K,
) => events.find((e): e is EventOf<K> => e.type === type);

const has = (events: readonly MatchEvent[], types: MatchEvent["type"][]) =>
	events.some((e) => types.includes(e.type));

const KIND_ORDER: [PlayKind, MatchEvent["type"][]][] = [
	["punt", ["punt"]],
	// The attempt is announced before the pre-snap penalty check, so only the kick itself makes a field goal play
	["fieldGoal", ["fieldGoal"]],
	["kneel", ["kneel"]],
	["sack", ["sack"]],
	["pass", ["passComplete", "passIncomplete", "interception"]],
	["run", ["run"]],
	["penalty", ["penalty"]],
];

const COUNTING_STATS: Partial<Record<PlayKind, string>> = {
	pass: "pss",
	run: "rus",
	sack: "pssSk",
};

// An accepted penalty can wipe out the play, and the engine then reverses its stats, so the stats decide whether the play stands
const nullified = (kind: PlayKind, { offenseStats }: Segment) => {
	const stat = COUNTING_STATS[kind];
	return stat !== undefined && (offenseStats.get(stat) ?? 0) <= 0;
};

export const playKind = (segment: Segment): PlayKind => {
	const { snap, events } = segment;
	if (snap.awaitingKickoff !== undefined) {
		return "kickoff";
	}
	if (snap.awaitingAfterTouchdown) {
		return "conversion";
	}
	const kind =
		KIND_ORDER.find(([, types]) => has(events, types))?.[0] ?? "other";
	return nullified(kind, segment) ? "penalty" : kind;
};

const passDetail = (events: readonly MatchEvent[]): PassDetail | undefined => {
	const result =
		find(events, "passComplete") ??
		find(events, "passIncomplete") ??
		find(events, "interception");
	if (!result) {
		return undefined;
	}
	return {
		passer: find(events, "dropback")?.names[0],
		target: result.type === "interception" ? undefined : result.names[1],
		complete: result.type === "passComplete",
		intercepted: result.type === "interception",
		airYds: result.airYds,
		yac: result.type === "passComplete" ? result.yac : undefined,
		loc: result.loc,
	};
};

const runDetail = (events: readonly MatchEvent[]): RunDetail | undefined => {
	const run = find(events, "run");
	return run ? { rusher: run.names[0], lane: run.lane } : undefined;
};

const playYards = (events: readonly MatchEvent[], kind: PlayKind) => {
	if (kind === "run") {
		return find(events, "run")?.yds ?? 0;
	}
	if (kind === "sack") {
		return find(events, "sack")?.yds ?? 0;
	}
	if (kind === "kneel") {
		return find(events, "kneel")?.yds ?? 0;
	}
	return kind === "pass" ? (find(events, "passComplete")?.yds ?? 0) : 0;
};

const isTurnover = (events: readonly MatchEvent[]) =>
	has(events, ["interception"]) ||
	events.some((e) => e.type === "fumbleRecovery" && e.lost);

const personnelOf = (events: readonly MatchEvent[]) =>
	(find(events, "dropback") ?? find(events, "handoff"))?.personnel;

const penaltyDetail = (
	events: readonly MatchEvent[],
): PenaltyDetail | undefined => {
	const penalty = find(events, "penalty");
	return penalty
		? {
				name: penalty.penaltyName,
				t: penalty.t,
				player: penalty.names[0],
				yds: penalty.yds,
				accepted: penalty.decision === "accept",
			}
		: undefined;
};

const kickEvent = (events: readonly MatchEvent[]) =>
	find(events, "kickoff") ??
	find(events, "punt") ??
	find(events, "fieldGoal") ??
	find(events, "extraPoint");

const kickDetail = (events: readonly MatchEvent[]): KickDetail | undefined => {
	const kick = kickEvent(events);
	if (!kick) {
		return undefined;
	}
	const ret = find(events, "kickoffReturn") ?? find(events, "puntReturn");
	return {
		kicker: kick.names[0],
		yds: kick.yds,
		made:
			"made" in kick && typeof kick.made === "boolean" ? kick.made : undefined,
		touchback: "touchback" in kick ? kick.touchback : false,
		returner: ret?.names[0],
		returnYds: ret?.yds,
	};
};

const defenderOf = (events: readonly MatchEvent[]) => {
	const pick = find(events, "interception");
	if (pick) {
		return pick.names[0];
	}
	const lost = events.find(
		(e): e is EventOf<"fumbleRecovery"> =>
			e.type === "fumbleRecovery" && e.lost,
	);
	return lost?.names[0] ?? find(events, "sack")?.names[1];
};

export { SCRIMMAGE_KINDS } from "@fne/football";

const sameDrive = (segment: Segment, next: Segment) =>
	next.snap.awaitingKickoff === undefined &&
	!next.snap.awaitingAfterTouchdown &&
	next.snap.t === segment.snap.t;

const gainsFirstDown = ({ snap }: Segment, next: Segment) =>
	next.snap.down === 1 &&
	(snap.down !== 1 || next.snap.scrimmage - snap.scrimmage >= snap.toGo);

const firstDown = (segment: Segment, next: Segment | undefined, td: boolean) =>
	td ||
	(next !== undefined &&
		sameDrive(segment, next) &&
		gainsFirstDown(segment, next));

export const toPlay = (
	segment: Segment,
	next: Segment | undefined,
	id: number,
	info: GameInfo,
): Omit<Play, "ep" | "epa" | "wp" | "wpa"> => {
	const { snap, events } = segment;
	const t: TeamNum = snap.t;
	const kind = playKind(segment);
	const touchdown = segment.points[t] >= TOUCHDOWN_POINTS;
	return {
		id,
		t,
		kind,
		quarter: snap.quarter,
		clock: snap.clock,
		elapsed: elapsedSeconds(snap.quarter, snap.clock, info),
		down: snap.down,
		toGo: snap.toGo,
		scrimmage: snap.scrimmage,
		yards: playYards(events, kind),
		firstDown: firstDown(segment, next, touchdown),
		touchdown,
		turnover: isTurnover(events),
		scoreBefore: segment.scoreBefore,
		points: segment.points,
		personnel: personnelOf(events)?.off,
		defense: personnelOf(events)?.def,
		passer:
			kind === "pass" || kind === "sack"
				? find(events, "dropback")?.names[0]
				: undefined,
		pass: kind === "pass" ? passDetail(events) : undefined,
		run: kind === "run" ? runDetail(events) : undefined,
		penalty: penaltyDetail(events),
		kick: kickDetail(events),
		defender: defenderOf(events),
		closed: segment.closed,
	};
};
