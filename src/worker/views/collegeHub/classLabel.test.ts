import { assert, describe, test } from "vitest";
import type { CollegeCareer } from "@fne/college";
import { classLabelOf } from "../collegeFlagged.ts";
import { classLabel } from "./classLabel.ts";

const INTAKE = 2023;
const SENIOR = 4;

const career = (rest: Partial<CollegeCareer> = {}): CollegeCareer => ({
	ctid: 0,
	intakeSeason: INTAKE,
	seasonsPlayed: 0,
	redshirted: false,
	stars: 3,
	transfers: [],
	seasons: [],
	awards: [],
	...rest,
});

const labels = (collegeCareer: CollegeCareer, seasons: number[]) =>
	seasons.map((season) => classLabelOf({ collegeCareer }, season));

describe("classLabel", () => {
	test("a class year names the year and a redshirt prefixes the years after his redshirt year", () => {
		assert.strictEqual(classLabel(1, false), "Freshman");
		assert.strictEqual(classLabel(2, false), "Sophomore");
		assert.strictEqual(classLabel(3, false), "Junior");
		assert.strictEqual(classLabel(SENIOR, false), "Senior");
		assert.strictEqual(classLabel(1, true), "Freshman");
		assert.strictEqual(classLabel(2, true), "RS Freshman");
		assert.strictEqual(classLabel(3, true), "RS Sophomore");
		assert.strictEqual(classLabel(5, true), "RS Senior");
		assert.strictEqual(classLabel(7, false), "Senior");
	});
});

describe("classLabelOf", () => {
	test("a player who did not redshirt moves up a class each season and stops at senior", () => {
		assert.deepStrictEqual(
			labels(career(), [INTAKE, INTAKE + 1, INTAKE + 2, INTAKE + 3]),
			["Freshman", "Sophomore", "Junior", "Senior"],
		);
	});

	test("a redshirt is no redshirt freshman twice", () => {
		assert.deepStrictEqual(
			labels(career({ redshirted: true }), [
				INTAKE,
				INTAKE + 1,
				INTAKE + 2,
				INTAKE + 3,
				INTAKE + 4,
			]),
			["Freshman", "RS Freshman", "RS Sophomore", "RS Junior", "RS Senior"],
		);
	});

	test("a redshirt who played in his redshirt year reads the same, since that year used none of his seasons", () => {
		const played = career({
			redshirted: true,
			seasons: [
				{
					season: INTAKE,
					ctid: 0,
					gp: 3,
					gs: 0,
					stats: { gp: 3 },
					age: 19,
					sos: 0,
					share: 0,
					adjusted: 0,
					injuries: [],
				},
			],
		});
		assert.deepStrictEqual(labels(played, [INTAKE, INTAKE + 1]), [
			"Freshman",
			"RS Freshman",
		]);
	});

	test("a junior who declared keeps the class of his last college season while he waits for the draft", () => {
		const declared = career({
			seasonsPlayed: 3,
			left: { season: INTAKE + 2, as: "pool" },
		});
		assert.deepStrictEqual(labels(declared, [INTAKE + 2, INTAKE + 3]), [
			"Junior",
			"Junior",
		]);
	});

	test("a redshirt who declared keeps the class of his last season too", () => {
		const declared = career({
			redshirted: true,
			seasonsPlayed: 3,
			left: { season: INTAKE + 3, as: "undrafted" },
		});
		assert.deepStrictEqual(labels(declared, [INTAKE + 3, INTAKE + 4]), [
			"RS Junior",
			"RS Junior",
		]);
	});

	test("a player without a college career is a freshman", () => {
		assert.strictEqual(classLabelOf({}, INTAKE), "Freshman");
	});
});
