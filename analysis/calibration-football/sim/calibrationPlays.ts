import type {
	PlayByPlayEvent,
	PlayByPlayEventStat,
	PlayByPlayEventOutput,
} from "@fne/football";
import { FIELD_LENGTH_YARDS, FOURTH_DOWN } from "../constants.ts";
import type { FourthDown, Play, TwoPointTry } from "../types.ts";

export type Event = PlayByPlayEvent<PlayByPlayEventOutput>;
export type EventOf<T extends Event["type"]> = Extract<Event, { type: T }>;
export type Snap = { clock: EventOf<"clock">; events: Event[] };

export type TeamSlot = {
	block: number;
	tracked: boolean;
	teamGame: string;
	team: string;
};
export type SnapContext = {
	setIndex: number;
	slots: readonly [TeamSlot, TeamSlot];
};

export const playerKey = (setIndex: number, pid: number) =>
	`${setIndex}:${pid}`;

export const splitSnaps = (events: readonly Event[]): Snap[] => {
	const snaps: Snap[] = [];
	for (const event of events) {
		if (event.type === "clock") {
			snaps.push({ clock: event, events: [] });
		} else {
			snaps.at(-1)?.events.push(event);
		}
	}
	return snaps;
};

export const find = <T extends Event["type"]>(
	events: readonly Event[],
	type: T,
): EventOf<T> | undefined =>
	events.find((e): e is EventOf<T> => e.type === type);

const statPid = (events: readonly Event[], stat: string) =>
	events.find(
		(e): e is PlayByPlayEventStat =>
			e.type === "stat" && e.s === stat && e.amt > 0,
	)?.pid;

export const isNullifiedByPenalty = (events: readonly Event[]) =>
	events.some(
		(e) =>
			(e.type === "penalty" && e.decision === "accept" && !e.tackOn) ||
			(e.type === "penaltyCount" && e.offsetStatus === "offset"),
	);

const NON_SCRIMMAGE_EVENTS = [
	"twoPointConversion",
	"kneel",
	"kickoff",
	"onsideKick",
	"puntTeam",
	"punt",
	"fieldGoalAttempt",
	"fieldGoal",
	"extraPointAttempt",
	"extraPoint",
] as const;

const isNonScrimmage = (events: readonly Event[]) =>
	NON_SCRIMMAGE_EVENTS.some((type) => find(events, type));

const isCountable = (events: readonly Event[]) =>
	!find(events, "twoPointConversion") &&
	!find(events, "kneel") &&
	!isNullifiedByPenalty(events);

const isNullifiedScrimmageSnap = (events: readonly Event[]) =>
	!isNonScrimmage(events) && isNullifiedByPenalty(events);

const idFor = (
	ctx: SnapContext,
	tracked: boolean,
	pid: number | null | undefined,
) =>
	tracked && typeof pid === "number" ? playerKey(ctx.setIndex, pid) : undefined;

type Ids = Pick<Play, "passerId" | "targetId">;

const requireAirYds = (airYds: number | undefined) => {
	if (airYds === undefined) {
		throw new Error("A pass event has no air yards, the bench needs them");
	}
	return airYds;
};

const passPlay = (
	base: Play,
	ids: Ids,
	events: readonly Event[],
): Play | undefined => {
	const complete = find(events, "passComplete");
	if (complete) {
		const { yds, airYds } = complete;
		return {
			...base,
			...ids,
			kind: "pass",
			complete: true,
			intendedYds: requireAirYds(airYds),
			yds,
		};
	}
	const interception = find(events, "interception");
	if (interception) {
		const intendedYds = requireAirYds(interception.airYds);
		return { ...base, ...ids, kind: "pass", interception: true, intendedYds };
	}
	const incomplete = find(events, "passIncomplete");
	if (incomplete) {
		const intendedYds = requireAirYds(incomplete.airYds);
		return { ...base, ...ids, kind: "pass", intendedYds };
	}
	return undefined;
};

const classifyDropback = (
	base: Play,
	events: readonly Event[],
	ctx: SnapContext,
	tracked: boolean,
): Play => {
	const ids = {
		passerId: idFor(ctx, tracked, statPid(events, "pss")),
		targetId: idFor(ctx, tracked, statPid(events, "tgt")),
	};
	const thrown = passPlay(base, ids, events);
	if (thrown) {
		return thrown;
	}
	const scramble = find(events, "run");
	if (scramble) {
		const passerId = idFor(ctx, tracked, statPid(events, "rus"));
		return { ...base, passerId, kind: "scramble", yds: scramble.yds };
	}
	return { ...base, kind: find(events, "sack") ? "sack" : "aborted" };
};

const blankPlay = (
	clock: EventOf<"clock">,
	slot: TeamSlot,
	driveNumber: number,
): Play => ({
	down: clock.down,
	toGo: clock.toGo,
	yardsToGoal: FIELD_LENGTH_YARDS - clock.scrimmage,
	quarter: clock.quarter,
	minutesLeft: clock.clock,
	scoreDiff: clock.scoreDiff,
	td: false,
	drive: `${slot.teamGame}:${driveNumber}`,
	kind: "run",
	intendedYds: undefined,
	complete: false,
	interception: false,
	yds: 0,
	period: slot.block,
	passerId: undefined,
	rusherId: undefined,
	targetId: undefined,
	teamGame: slot.teamGame,
	team: slot.team,
});

const designedRun = (
	base: Play,
	events: readonly Event[],
	ctx: SnapContext,
	tracked: boolean,
): Play | undefined => {
	const run = find(events, "run");
	if (!run || !find(events, "handoff")) {
		return undefined;
	}
	const rusherId = idFor(ctx, tracked, statPid(events, "rus"));
	return { ...base, yds: run.yds, rusherId };
};

const isOffenseTouchdown = (e: Event) =>
	(e.type === "passComplete" || e.type === "run") && e.td;

const isOtherScore = (e: Event) => {
	switch (e.type) {
		case "passComplete":
		case "run":
		case "sack":
			return e.safety;
		case "fumbleRecovery":
			return e.td || e.safety;
		case "interceptionReturn":
			return e.td;
		default:
			return false;
	}
};

export const scoredTouchdown = (events: readonly Event[]) =>
	events.some(isOffenseTouchdown);

export const scoredPoints = (events: readonly Event[]) =>
	events.some((e) => isOffenseTouchdown(e) || isOtherScore(e));

const withTouchdown = (play: Play | undefined, events: readonly Event[]) =>
	play && { ...play, td: scoredTouchdown(events) };

const snapToPlay = (
	snap: Snap,
	ctx: SnapContext,
	driveNumber: number,
): Play | undefined => {
	const { clock, events } = snap;
	if (!isCountable(events)) {
		return undefined;
	}
	const offense = (find(events, "dropback") ?? find(events, "handoff"))?.t;
	if (offense === undefined) {
		return undefined;
	}
	const slot = ctx.slots[offense];
	const base = blankPlay(clock, slot, driveNumber);
	return withTouchdown(
		find(events, "dropback")
			? classifyDropback(base, events, ctx, slot.tracked)
			: designedRun(base, events, ctx, slot.tracked),
		events,
	);
};

const POSSESSION_ENDING_EVENTS = [
	"kickoff",
	"onsideKick",
	"punt",
	"fieldGoalAttempt",
	"fieldGoal",
] as const;

type DriveState = { number: number; offense: number | undefined };

const advanceDrive = (state: DriveState, events: readonly Event[]) => {
	if (POSSESSION_ENDING_EVENTS.some((type) => find(events, type))) {
		return { number: state.number + 1, offense: undefined };
	}
	const offense = (find(events, "dropback") ?? find(events, "handoff"))?.t;
	if (offense === undefined || offense === state.offense) {
		return state;
	}
	return { number: state.number + 1, offense };
};

const snapToTwoPoint = (
	snap: Snap,
	ctx: SnapContext,
): TwoPointTry | undefined => {
	const attempt = find(snap.events, "twoPointConversion");
	if (!attempt) {
		return undefined;
	}
	return {
		team: ctx.slots[attempt.t].team,
		success: !find(snap.events, "twoPointConversionFailed"),
	};
};

const isConversion = (play: Play) =>
	(play.kind === "pass" ? play.complete : play.kind !== "sack") &&
	play.kind !== "aborted" &&
	play.yds >= play.toGo;

const snapToFourthDown = (
	snap: Snap,
	play: Play | undefined,
): FourthDown | undefined => {
	const { clock, events } = snap;
	if (clock.down !== FOURTH_DOWN || !isCountable(events)) {
		return undefined;
	}
	const base = {
		toGo: clock.toGo,
		yardsToGoal: FIELD_LENGTH_YARDS - clock.scrimmage,
		converted: false,
	};
	if (find(events, "punt")) {
		return { ...base, choice: "punt" };
	}
	if (find(events, "fieldGoalAttempt") || find(events, "fieldGoal")) {
		return { ...base, choice: "fieldGoal" };
	}
	return play
		? { ...base, choice: "go", converted: isConversion(play) }
		: undefined;
};

export type ExtractedSnaps = {
	plays: Play[];
	fourthDowns: FourthDown[];
	twoPoints: TwoPointTry[];
	nullifiedSnaps: number;
};

export const extractSnaps = (
	events: readonly Event[],
	ctx: SnapContext,
): ExtractedSnaps => {
	const result: ExtractedSnaps = {
		plays: [],
		fourthDowns: [],
		twoPoints: [],
		nullifiedSnaps: 0,
	};
	let drive: DriveState = { number: 0, offense: undefined };
	for (const snap of splitSnaps(events)) {
		drive = advanceDrive(drive, snap.events);
		if (isNullifiedScrimmageSnap(snap.events)) {
			result.nullifiedSnaps += 1;
		}
		const play = snapToPlay(snap, ctx, drive.number);
		const fourth = snapToFourthDown(snap, play);
		const twoPoint = snapToTwoPoint(snap, ctx);
		result.plays.push(...(play ? [play] : []));
		result.fourthDowns.push(...(fourth ? [fourth] : []));
		result.twoPoints.push(...(twoPoint ? [twoPoint] : []));
	}
	return result;
};
