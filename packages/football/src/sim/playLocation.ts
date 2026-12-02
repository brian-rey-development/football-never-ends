import { fmix32, PlayLocationSalt, uint32ToUnit } from "@fne/kernel";
import { AIR_YARDS_BOUNDS, bucketOf } from "../model/matchModel/buckets.ts";
import {
	PASS_LOCATION_RATES,
	RUN_LANE_RATES,
} from "../generated/matchModel.ts";
import {
	PASS_LOCATIONS,
	PASS_OUTCOMES,
	RUN_LANES,
	type PassLocationRates,
	type PassOutcome,
	type RunLaneRates,
} from "../model/matchModel/locations.ts";
import { runClass } from "./runClasses.ts";
import type { PassLocation, RunLane } from "../playByPlay.ts";

// What identifies a play inside one game. The draws below are a function of this alone, so they never touch the engine's random stream
export type PlayKey = {
	gameId: number;
	quarter: number;
	clock: number;
	scrimmage: number;
	down: number;
	toGo: number;
	yds: number;
};

const MILLI = 1000;
const HASH_SEED = 0x811c9dc5;
const MIX_MULTIPLIER = 0x9e3779b1;
const SHIFT_B = 13;

const mix = (hash: number, value: number) => {
	const mixed = Math.imul(hash ^ value, MIX_MULTIPLIER);
	return (mixed ^ (mixed >>> SHIFT_B)) >>> 0;
};

// A number in [0, 1) from the parts, to a thousandth, the same on every machine and run
export const hashUnit = (parts: readonly number[]): number =>
	uint32ToUnit(
		fmix32(
			parts.reduce(
				(hash, part) => mix(hash, Math.round(part * MILLI) | 0),
				HASH_SEED,
			),
		),
	);

const keyParts = (key: PlayKey, salt: number, extra: number): number[] => [
	salt,
	extra,
	key.gameId,
	key.quarter,
	key.clock,
	key.scrimmage,
	key.down,
	key.toGo,
	key.yds,
];

const pick = <T>(
	names: readonly T[],
	rates: readonly number[],
	u: number,
): T => {
	let cumulative = 0;
	for (const [i, name] of names.entries()) {
		cumulative += rates[i]!;
		if (u < cumulative) {
			return name;
		}
	}
	return names.at(-1)!;
};

export const drawPassLocation = (
	key: PlayKey,
	outcome: PassOutcome,
	airYds: number | undefined,
	rates: PassLocationRates = PASS_LOCATION_RATES,
): PassLocation => {
	const air = airYds ?? 0;
	const cell =
		rates[bucketOf(AIR_YARDS_BOUNDS, air)]![PASS_OUTCOMES.indexOf(outcome)]!;
	return pick(
		PASS_LOCATIONS,
		cell,
		hashUnit(keyParts(key, PlayLocationSalt.pass, air)),
	);
};

export const drawRunLane = (
	key: PlayKey,
	scramble: boolean,
	rates: RunLaneRates = RUN_LANE_RATES,
): RunLane => {
	const cell = rates[scramble ? 1 : 0]![runClass(key.yds)]!;
	return pick(
		RUN_LANES,
		cell,
		hashUnit(keyParts(key, PlayLocationSalt.run, 0)),
	);
};
