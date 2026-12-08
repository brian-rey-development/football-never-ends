import {
	finalWinProbability,
	snapExpectedPoints,
	snapWinProbability,
	valueAfter,
	type GameInfo,
	type Pair,
	type ValueSegment,
	type ValueSnap,
} from "../../model/playValue.ts";
import {
	elapsedSeconds,
	toDrives,
	type DrivePlay,
	type PlayKind,
} from "../../model/drives.ts";
import {
	encodeMatchSummary,
	type MatchSummary,
} from "../../model/matchSummary.ts";
import { type TeamNum } from "../../playByPlay.ts";
import { type PlayerGameSim } from "../types.ts";
import type { Play } from "./Play.ts";
export type SnapInput = Omit<ValueSegment, "points" | "closed">;

export type PassCredit = {
	target: PlayerGameSim;
	defender: PlayerGameSim;
	airYds: number;
	complete: boolean;
	yds: number;
};

export type PlayCredit =
	| { kind: "dropback"; qb: PlayerGameSim; pass: PassCredit | undefined }
	| { kind: "run"; rusher: PlayerGameSim; yds: number };

export type ValuedPlay = {
	t: TeamNum;
	snap: ValueSnap;
	epa: number;
	success: boolean;
	credit: PlayCredit;
};

// What the engine's events say about a play, in the terms of the match center's drive rules
export type PlayDetail = {
	kind: PlayKind;
	yards: number;
	turnover: boolean;
	intercepted: boolean;
};

const NO_DETAIL: PlayDetail = {
	kind: "other",
	yards: 0,
	turnover: false,
	intercepted: false,
};

type Pending = {
	segment: SnapInput;
	ep: number;
	credit: PlayCredit | undefined;
	detail: PlayDetail;
};

type PlayEventOf<K extends string> = Extract<
	Play["events"][number]["event"],
	{ type: K }
>;

const eventOf = <K extends Play["events"][number]["event"]["type"]>(
	play: Play,
	type: K,
) =>
	play.events.find((e) => e.event.type === type)?.event as
		| PlayEventOf<K>
		| undefined;

const passOf = (play: Play): PassCredit | undefined => {
	const pss = eventOf(play, "pss");
	if (!pss?.target || !pss.defender || pss.airYds === undefined) {
		return undefined;
	}
	const cmp = eventOf(play, "pssCmp");
	return {
		target: pss.target,
		defender: pss.defender,
		airYds: pss.airYds,
		complete: cmp !== undefined,
		yds: cmp?.yds ?? 0,
	};
};

// Who a play is credited to, following nflfastR: dropbacks (attempts, sacks, scrambles) and designed runs, nothing for no-plays or tries
export const creditOf = (
	play: Play,
	conversion: boolean,
): PlayCredit | undefined => {
	if (conversion || play.nullifiedByPenalty) {
		return undefined;
	}
	const dropback = eventOf(play, "dropback");
	if (dropback) {
		return { kind: "dropback", qb: dropback.qb, pass: passOf(play) };
	}
	const rus = eventOf(play, "rus");
	return rus ? { kind: "run", rusher: rus.p, yds: rus.yds } : undefined;
};

const KIND_ORDER: [PlayKind, Play["events"][number]["event"]["type"][]][] = [
	["punt", ["p"]],
	["fieldGoal", ["fg"]],
	["kneel", ["kneel"]],
	["sack", ["sk"]],
	["pass", ["pssCmp", "pssInc", "int"]],
	["run", ["rus"]],
	["penalty", ["penalty"]],
];
const NULLIFIABLE: ReadonlySet<PlayKind> = new Set(["pass", "run", "sack"]);

const eventTypes = (play: Play): ReadonlySet<string> =>
	new Set(play.events.map((e) => e.event.type));

const kindOf = (play: Play, types: ReadonlySet<string>): PlayKind => {
	const kind =
		KIND_ORDER.find(([, kindTypes]) =>
			kindTypes.some((t) => types.has(t)),
		)?.[0] ?? "other";
	return play.nullifiedByPenalty && NULLIFIABLE.has(kind) ? "penalty" : kind;
};

const yardsOf = (play: Play, kind: PlayKind) => {
	if (kind === "run") {
		return eventOf(play, "rus")?.yds ?? 0;
	}
	if (kind === "sack") {
		return eventOf(play, "sk")?.yds ?? 0;
	}
	if (kind === "kneel") {
		return eventOf(play, "kneel")?.yds ?? 0;
	}
	return kind === "pass" ? (eventOf(play, "pssCmp")?.yds ?? 0) : 0;
};

const lostFumble = (play: Play) =>
	play.events.some((e) => e.event.type === "fmbRec" && e.event.lost);

export const detailOf = (play: Play): PlayDetail => {
	const types = eventTypes(play);
	const kind = kindOf(play, types);
	const intercepted = types.has("int");
	return {
		kind,
		yards: yardsOf(play, kind),
		turnover: intercepted || lostFumble(play),
		intercepted: kind === "pass" && intercepted,
	};
};

const snapKind = ({ snap }: SnapInput, detail: PlayDetail): PlayKind => {
	if (snap.awaitingKickoff !== undefined) {
		return "kickoff";
	}
	return snap.awaitingAfterTouchdown ? "conversion" : detail.kind;
};

const TOUCHDOWN_POINTS = 6;
const FOURTH_DOWN = 4;
const FOURTH_DOWN_KICKS: ReadonlySet<PlayKind> = new Set(["punt", "fieldGoal"]);

const pointsBetween = (
	before: Pair<number>,
	after: Pair<number>,
): Pair<number> => [after[0] - before[0], after[1] - before[1]];

const asSegment = (input: SnapInput, points: Pair<number>): ValueSegment => ({
	...input,
	points,
	closed: true,
});

// Mirrors the match center's segments: a snap is valued when the next snap starts, or when the game ends
export class PlayValuer {
	readonly info: GameInfo;
	readonly wp: number[] = [];
	readonly log: { t: TeamNum; epa: number | undefined }[] = [];
	readonly fourthDownKicks: Pair<number> = [0, 0];
	private readonly plays: DrivePlay[] = [];
	private pending: Pending | undefined;

	constructor(info: GameInfo) {
		this.info = info;
	}

	snap(next: SnapInput) {
		const segment = asSegment(next, [0, 0]);
		const ep = snapExpectedPoints(segment);
		const valued = this.close(next.scoreBefore, segment, ep);
		this.pending = { segment: next, ep, credit: undefined, detail: NO_DETAIL };
		this.wp.push(snapWinProbability(segment, this.info));
		return valued;
	}

	credit(credit: PlayCredit | undefined) {
		if (this.pending) {
			this.pending.credit = credit;
		}
	}

	describe(detail: PlayDetail) {
		if (this.pending) {
			this.pending.detail = detail;
		}
	}

	summary(): MatchSummary {
		return encodeMatchSummary(
			this.wp,
			toDrives(this.plays, { numPeriods: this.info.numPeriods, over: true }),
		);
	}

	end(finalScore: Pair<number>, shootout?: Pair<number>) {
		const valued = this.close(finalScore, undefined, undefined);
		this.pending = undefined;
		this.wp.push(finalWinProbability(finalScore, shootout));
		return valued;
	}

	private close(
		scoreAfter: Pair<number>,
		next: ValueSegment | undefined,
		nextEp: number | undefined,
	): ValuedPlay | undefined {
		if (!this.pending) {
			return undefined;
		}
		const { segment, ep, credit, detail } = this.pending;
		const closed = asSegment(
			segment,
			pointsBetween(segment.scoreBefore, scoreAfter),
		);
		this.plays.push(this.drivePlay(closed, detail));
		this.countFourthDownKick(segment, detail);
		const after = valueAfter(closed, next, nextEp);
		const epa = after === undefined ? undefined : after - ep;
		const t = segment.snap.t;
		this.log.push({ t, epa });
		return credit && epa !== undefined
			? { t, snap: segment.snap, epa, success: epa > 0, credit }
			: undefined;
	}

	// Punts and field goals on fourth down are fourth downs faced that the offense did not go for. Plays run on fourth down are counted with the valued plays
	private countFourthDownKick({ snap }: SnapInput, { kind }: PlayDetail) {
		if (snap.down === FOURTH_DOWN && FOURTH_DOWN_KICKS.has(kind)) {
			this.fourthDownKicks[snap.t] += 1;
		}
	}

	private drivePlay(segment: ValueSegment, detail: PlayDetail): DrivePlay {
		const { snap, points } = segment;
		return {
			...detail,
			id: this.plays.length,
			t: snap.t,
			kind: snapKind(segment, detail),
			quarter: snap.quarter,
			elapsed: elapsedSeconds(snap.quarter, snap.clock, this.info),
			down: snap.down,
			scrimmage: snap.scrimmage,
			touchdown: points[snap.t] >= TOUCHDOWN_POINTS,
			points,
			closed: true,
		};
	}
}
