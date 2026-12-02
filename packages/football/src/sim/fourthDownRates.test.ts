import { meanOr } from "@fne/kernel";
import { assert, describe, test } from "vitest";
import {
	FOURTH_DOWN_DISTANCE_BUCKETS,
	FOURTH_DOWN_ZONE_BUCKETS,
} from "./fourthDownBuckets.ts";
import {
	GO_RATES,
	KICK_FIELD_GOAL_RATES,
	lookupFourthDownRates,
} from "../generated/fourthDownRates.ts";
import {
	FOURTH_DOWN_GO_PHASE_COUNT,
	FOURTH_DOWN_PHASE_COUNT,
	PHASE_FINAL_MINUTES,
	PHASE_LATE_END,
	PHASE_LATE_MIDDLE,
	SCORE_BUCKETS,
} from "./situation.ts";

const mean = (xs: readonly number[]) => meanOr(xs, Number.NaN);

const TABLES = { GO_RATES, KICK_FIELD_GOAL_RATES };
const LAST_KICKABLE_ZONE = 5;
// The two zones inside the 20 hold almost no punts, so the kick share there is mostly the parent blend and is not read as a shape
const FIRST_MONOTONE_ZONE = 2;
const SATURATION_TOLERANCE = 0.01;

const cells = (table: number[][][][]) =>
	table.flatMap((zones, dist) =>
		zones.flatMap((scores, zone) =>
			scores.flatMap((phases, score) =>
				phases.map((rate, phase) => ({ rate, dist, zone, score, phase })),
			),
		),
	);

describe.each(Object.entries(TABLES))("%s", (name, table) => {
	test("has one cell per distance, zone, score and time phase", () => {
		const phaseCount =
			name === "GO_RATES"
				? FOURTH_DOWN_GO_PHASE_COUNT
				: FOURTH_DOWN_PHASE_COUNT;
		assert.lengthOf(table, FOURTH_DOWN_DISTANCE_BUCKETS);
		for (const zones of table) {
			assert.lengthOf(zones, FOURTH_DOWN_ZONE_BUCKETS);
			for (const scores of zones) {
				assert.lengthOf(scores, SCORE_BUCKETS);
				for (const phases of scores) {
					assert.lengthOf(phases, phaseCount);
				}
			}
		}
	});

	test("holds finite rates strictly between 0 and 1", () => {
		for (const { rate } of cells(table)) {
			assert.isTrue(Number.isFinite(rate));
			assert.isAbove(rate, 0);
			assert.isBelow(rate, 1);
		}
	});
});

const meanBy = (
	table: number[][][][],
	dimension: "dist" | "zone",
	index: number,
) =>
	mean(
		cells(table)
			.filter((c) => c[dimension] === index)
			.map((c) => c.rate),
	);

describe("table shape follows football", () => {
	test("going for it gets rarer as the distance grows", () => {
		const byDistance = Array.from(
			{ length: FOURTH_DOWN_DISTANCE_BUCKETS },
			(_, dist) => meanBy(GO_RATES, "dist", dist),
		);
		for (let i = 1; i < byDistance.length; i += 1) {
			assert.isAtMost(byDistance[i]!, byDistance[i - 1]!);
		}
	});

	test("kicking gets rarer as the field goal gets longer outside the red zone", () => {
		const byZone = Array.from({ length: FOURTH_DOWN_ZONE_BUCKETS }, (_, zone) =>
			meanBy(KICK_FIELD_GOAL_RATES, "zone", zone),
		);
		for (
			let zone = FIRST_MONOTONE_ZONE + 1;
			zone <= LAST_KICKABLE_ZONE;
			zone += 1
		) {
			assert.isAtMost(byZone[zone]!, byZone[zone - 1]! + SATURATION_TOLERANCE);
		}
	});
});

describe("lookupFourthDownRates", () => {
	const situation = { toGo: 3, yardsToGoal: 35, scoreDiff: -4 };

	test("gives the same rates in the last five minutes, which the table holds as one phase", () => {
		const final = lookupFourthDownRates({
			...situation,
			phase: PHASE_FINAL_MINUTES,
		});
		for (const phase of [PHASE_LATE_MIDDLE, PHASE_LATE_END] as const) {
			assert.deepEqual(lookupFourthDownRates({ ...situation, phase }), final);
		}
	});
});
