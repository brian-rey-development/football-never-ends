import {
	resolveSnap,
	type DCallId,
	type SnapOutcome,
	type SnapSetup,
} from "@fne/field";
import type { PlayFamily } from "../../../../common/liveCall.ts";
import type { PlayResolver, SnapInput } from "@fne/football/sim";
import { RandomPurpose, streamFor, streamSeed, type Rng } from "@fne/kernel";
import type { OffenseScheme } from "../../../../common/executiveTypes.ts";
import { callCoverage, callPlay } from "./calls.ts";
import { toFieldPlayer } from "./ratings.ts";
import { toResult } from "./result.ts";
import { defenseSpots, offenseSpots, type Fielded } from "./slots.ts";

// What a coach asked of the snap about to be played
export type FieldCall = { family?: PlayFamily; coverage?: DCallId };

type Options = {
	seed: number;
	playbooks: [OffenseScheme, OffenseScheme];
	called?: () => FieldCall;
	onSnap?: (outcome: SnapOutcome, input: SnapInput) => void;
};

type Sides = { offense: Fielded[]; defense: Fielded[] };

const rated = (spots: Fielded[], playType: SnapInput["playType"]) =>
	spots.map((spot) => toFieldPlayer(spot, playType));

// A carrier cannot be told to go down behind the line before he has the ball
const goDownFrom = (gain: number | undefined) =>
	gain === undefined ? undefined : Math.max(gain, 1);

const spotOf = ({ scrimmage, toGo, down }: SnapInput["field"]) => ({
	yardLine: scrimmage,
	toGo,
	down,
});

const setupOf = (
	input: SnapInput,
	{ offense, defense }: Sides,
	scheme: OffenseScheme,
	rng: Rng,
	called: FieldCall = {},
): Omit<SnapSetup, "seed"> => {
	const { playType, field, defensiveCall, goDownAt } = input;
	return {
		offense: rated(offense, playType),
		defense: rated(defense, playType),
		play: callPlay(input, scheme, rng, called.family),
		coverage: called.coverage ?? callCoverage(defensiveCall, rng),
		mirror: rng() < 0.5 ? 1 : -1,
		...spotOf(field),
		box: defensiveCall.front,
		goDownAt: goDownFrom(goDownAt),
	};
};

// The calls have a stream of their own, so a change in how plays are called does not change how a snap runs out
const CALL_STREAM = 1;

const playersOf = (spots: Fielded[]) => spots.map(({ player }) => player);

const resolveOne = (input: SnapInput, snap: number, options: Options) => {
	const { seed, playbooks, onSnap } = options;
	const sides = {
		offense: offenseSpots(input.offense),
		defense: defenseSpots(input.defense),
	};
	const rng = streamFor(RandomPurpose.field, seed, snap, CALL_STREAM);
	const outcome = resolveSnap({
		...setupOf(input, sides, playbooks[input.o], rng, options.called?.()),
		seed: streamSeed(RandomPurpose.field, seed, snap),
	});
	onSnap?.(outcome, input);
	return toResult({
		input,
		outcome,
		offense: playersOf(sides.offense),
		defense: playersOf(sides.defense),
	});
};

export const createFieldResolver = (options: Options): PlayResolver => {
	let snaps = 0;
	return (input) => resolveOne(input, snaps++, options);
};
