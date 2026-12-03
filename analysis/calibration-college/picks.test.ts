import { assert, describe, test } from "vitest";
import { columnIndex, readerFor } from "../calibration-football/rowReader.ts";
import { BIRTH_COLUMNS, PICK_COLUMNS, birthYears, toPick } from "./picks.ts";

type BirthYears = Parameters<typeof toPick>[1];

const HEADER = [...PICK_COLUMNS];
const BASE: Record<string, string> = {
	season: "2020",
	round: "2",
	pick: "40",
	gsis_id: "00-1",
	pfr_player_id: "DoeJo00",
	position: "WR",
	college: "Iowa",
	w_av: "12",
	games: "30",
	seasons_started: "2",
};

const pickRow = (overrides: Record<string, string> = {}) => {
	const values = { ...BASE, ...overrides };
	return readerFor(
		HEADER.map((column) => values[column] ?? ""),
		columnIndex(HEADER, PICK_COLUMNS),
	);
};

const births = (
	byGsis: [string, number][],
	byPfr: [string, number][] = [],
): BirthYears => ({ byGsis: new Map(byGsis), byPfr: new Map(byPfr) });

describe("toPick", () => {
	test("age is the draft season minus the birth year", () => {
		assert.strictEqual(toPick(pickRow(), births([["00-1", 1997]])).age, 23);
	});

	test("falls back to the second id when the first is unknown", () => {
		const pick = toPick(pickRow(), births([], [["DoeJo00", 1998]]));
		assert.strictEqual(pick.age, 22);
	});

	test("age is null when no birth year is known", () => {
		assert.isNull(toPick(pickRow(), births([])).age);
	});

	test("a pick who never played has a career value of zero", () => {
		const pick = toPick(pickRow({ w_av: "", games: "" }), births([]));
		assert.strictEqual(pick.careerValue, 0);
	});

	test("a pick who played with no recorded value is left out of value figures", () => {
		const pick = toPick(pickRow({ w_av: "", games: "5" }), births([]));
		assert.isNull(pick.careerValue);
	});

	test("a row without a round stops the build", () => {
		assert.throws(
			() => toPick(pickRow({ round: "" }), births([])),
			/missing season, round or pick/,
		);
	});
});

describe("birthYears", () => {
	test("indexes the year of each birth date under both ids", async () => {
		const header = [...BIRTH_COLUMNS];
		const index = columnIndex(header, BIRTH_COLUMNS);
		const rows = [
			["00-1", "DoeJo00", "1997-03-14"],
			["00-2", "", ""],
			["", "RoeJa00", "1999-12-31"],
		].map((row) => readerFor(row, index));
		const result = await birthYears(rows);
		assert.deepEqual([...result.byGsis], [["00-1", 1997]]);
		assert.deepEqual(
			[...result.byPfr],
			[
				["DoeJo00", 1997],
				["RoeJa00", 1999],
			],
		);
	});
});
