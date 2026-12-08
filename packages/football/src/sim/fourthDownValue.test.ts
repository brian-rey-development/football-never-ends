import { assert, describe, test } from "vitest";
import {
	FOURTH_DOWN_CONVERSION,
	PUNT_LANDING,
} from "../generated/fourthDownRates.ts";
import { averageKickerMakeProbability } from "./fourthDownRules.ts";
import {
	fourthDownValueGap,
	MAX_CONVERSION_DISTANCE,
	valueModelApplies,
} from "./fourthDownValue.ts";

const TABLES = {
	conversion: FOURTH_DOWN_CONVERSION,
	puntLanding: PUNT_LANDING,
};
const SECOND_QUARTER_SECONDS = 2400;
const MAX_GAP = 5;

const gapAt = (toGo: number, yardsToGoal: number, probMake?: number) =>
	fourthDownValueGap(
		{
			toGo,
			yardsToGoal,
			scoreDiff: 0,
			secondsLeft: SECOND_QUARTER_SECONDS,
			timeoutsOffense: 3,
			timeoutsDefense: 3,
			probMakeFieldGoal: probMake ?? averageKickerMakeProbability(yardsToGoal),
		},
		TABLES,
	);

describe("fourthDownValueGap", () => {
	test("has a rate for every distance it reads", () => {
		assert.lengthOf(FOURTH_DOWN_CONVERSION, MAX_CONVERSION_DISTANCE);
	});

	test("favors going on fourth and 1 near midfield over fourth and 12 deep", () => {
		assert.isAbove(gapAt(1, 45)!, 0);
		assert.isBelow(gapAt(12, 80)!, 0);
		assert.isAbove(gapAt(1, 45)!, gapAt(6, 45)!);
	});

	test("stays within the points it is trusted for", () => {
		for (const yardsToGoal of [1, 20, 50, 99]) {
			for (const toGo of [1, 8, 30]) {
				assert.isAtMost(Math.abs(gapAt(toGo, yardsToGoal) ?? 0), MAX_GAP);
			}
		}
	});

	test("says nothing where neither kick is an option", () => {
		assert.isUndefined(gapAt(3, 30, 0.1));
	});

	test("is trusted before the final period only", () => {
		assert.isTrue(valueModelApplies(1, 4));
		assert.isTrue(valueModelApplies(3, 4));
		assert.isFalse(valueModelApplies(4, 4));
		assert.isFalse(valueModelApplies(5, 4));
	});
});
