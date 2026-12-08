import type { TeamNum } from "../../playByPlay.ts";
import type { DefenseOrder } from "../defensiveCall.ts";
import type { GameSimHost } from "./host.ts";
import type { PlayCall } from "./plays.ts";
import type { SnapCall } from "./resolver.ts";

// The team a person coaches, and on which sides of the ball
export type Coached = { t: TeamNum; offense: boolean; defense: boolean };

export type CallPoint = {
	side: "offense" | "defense";
	o: TeamNum;
	down: number;
	toGo: number;
	scrimmage: number;
	try: boolean;
	// Only the offense sees these, the defense does not know what is coming
	options: PlayCall[];
	suggested: PlayCall | undefined;
};

export type CallAnswer = {
	playType?: PlayCall;
	defense?: DefenseOrder;
	snap?: SnapCall;
};

export type Order = {
	playType: PlayCall;
	defense?: DefenseOrder;
	snap?: SnapCall;
};

type CoachingHost = Pick<GameSimHost, "awaitingAfterTouchdown" | "field">;

const OFFENSE_CALLS: ReadonlySet<PlayCall> = new Set([
	"run",
	"pass",
	"punt",
	"fieldGoal",
	"extraPoint",
	"twoPointConversion",
]);
const DEFENDED: ReadonlySet<PlayCall> = new Set([
	"run",
	"pass",
	"twoPointConversion",
]);
const FOURTH_DOWN = 4;
const TWO_POINT_SPOT = 98;

const sheetFor = (
	{ awaitingAfterTouchdown, field }: CoachingHost,
	suggested: PlayCall,
): PlayCall[] => {
	if (awaitingAfterTouchdown) {
		return ["extraPoint", "twoPointConversion"];
	}
	const downs: PlayCall[] =
		field.down === FOURTH_DOWN
			? ["run", "pass", "fieldGoal", "punt"]
			: ["run", "pass"];
	return downs.includes(suggested) ? downs : [...downs, suggested];
};

const sideAsked = (
	{ field }: CoachingHost,
	coached: Coached,
	suggested: PlayCall,
) => {
	if (coached.offense && field.o === coached.t) {
		return OFFENSE_CALLS.has(suggested) ? "offense" : undefined;
	}
	if (coached.defense && field.d === coached.t) {
		return DEFENDED.has(suggested) ? "defense" : undefined;
	}
	return undefined;
};

export const callPointOf = (
	sim: CoachingHost,
	coached: Coached,
	suggested: PlayCall,
): CallPoint | undefined => {
	const side = sideAsked(sim, coached, suggested);
	if (!side) {
		return undefined;
	}
	const { o, down, toGo, scrimmage } = sim.field;
	const isTry = sim.awaitingAfterTouchdown;
	const offense = side === "offense";
	return {
		side,
		o,
		down,
		toGo,
		scrimmage: isTry ? TWO_POINT_SPOT : scrimmage,
		try: isTry,
		options: offense ? sheetFor(sim, suggested) : [],
		suggested: offense ? suggested : undefined,
	};
};

export const orderOf = (
	point: CallPoint | undefined,
	answer: CallAnswer | undefined,
	suggested: PlayCall,
): Order => {
	const called = answer?.playType;
	const accepted = called !== undefined && !!point?.options.includes(called);
	const defending = point?.side === "defense";
	return {
		playType: accepted ? called : suggested,
		defense: defending ? answer?.defense : undefined,
		snap: accepted || defending ? answer?.snap : undefined,
	};
};
