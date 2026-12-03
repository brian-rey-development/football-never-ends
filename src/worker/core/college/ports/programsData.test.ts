import { assert, test } from "vitest";
import defaultColleges from "../../../data/defaultColleges.ts";
import { usaStateFrequencies } from "../../player/name.ts";
import { FAMILY_KEYS, CONFERENCES } from "@fne/college";
import { PROGRAMS } from "../../../../common/collegePrograms.ts";

const PROGRAM_COUNT = 130;
const MIN_PER_CONFERENCE = 10;
const MAX_PER_CONFERENCE = 16;
const WEAK_PRIOR_SPREAD = 0.1;
const MIN_WEIGHTED = 120;
const TOLERANCE = 1e-9;

const count = <T>(items: readonly T[], test: (item: T) => boolean) =>
	items.filter(test).length;

const meanPrior = (family: (typeof FAMILY_KEYS)[number]) =>
	CONFERENCES.reduce((sum, c) => sum + c.familyPrior[family], 0) /
	CONFERENCES.length;

test("programs have unique names and abbreviations", () => {
	assert.strictEqual(new Set(PROGRAMS.map((p) => p.name)).size, PROGRAM_COUNT);
	assert.strictEqual(
		new Set(PROGRAMS.map((p) => p.abbrev)).size,
		PROGRAM_COUNT,
	);
});

test("an abbreviation has two to four capital letters", () => {
	for (const program of PROGRAMS) {
		assert.match(program.abbrev, /^[A-Z]{2,4}$/, program.name);
	}
});

test("each conference has two divisions", () => {
	for (const conference of CONFERENCES) {
		assert.strictEqual(new Set(conference.divisions).size, 2);
	}
});

test("every program is in a conference and a division that exist", () => {
	for (const program of PROGRAMS) {
		const conference = CONFERENCES.find((c) => c.name === program.conference);
		assert.isDefined(conference, program.name);
		assert.include(conference!.divisions, program.division, program.name);
	}
});

test("conferences have 10 to 16 programs, split evenly between divisions", () => {
	for (const conference of CONFERENCES) {
		const members = PROGRAMS.filter((p) => p.conference === conference.name);
		const [first] = conference.divisions;
		const inFirst = count(members, (p) => p.division === first);
		assert.isAtLeast(members.length, MIN_PER_CONFERENCE, conference.name);
		assert.isAtMost(members.length, MAX_PER_CONFERENCE, conference.name);
		assert.isAtMost(Math.abs(members.length - 2 * inFirst), 1, conference.name);
	}
});

test("every program is in a state players come from", () => {
	for (const program of PROGRAMS) {
		assert.property(usaStateFrequencies, program.state, program.name);
	}
});

test("every family prior sums to one and leaves no family out", () => {
	for (const conference of CONFERENCES) {
		const shares = FAMILY_KEYS.map((key) => conference.familyPrior[key]);
		const total = shares.reduce((sum, share) => sum + share, 0);
		assert.closeTo(total, 1, TOLERANCE, conference.name);
		assert.isAbove(Math.min(...shares), 0, conference.name);
	}
});

test("the conference prior is weak, so no conference is far from the average", () => {
	for (const conference of CONFERENCES) {
		for (const family of FAMILY_KEYS) {
			const gap = Math.abs(conference.familyPrior[family] - meanPrior(family));
			assert.isAtMost(gap, WEAK_PRIOR_SPREAD, `${conference.name} ${family}`);
		}
	}
});

test("almost every program has a weight in the default college list", () => {
	const weighted = count(
		PROGRAMS,
		(p) => (defaultColleges[p.weightName ?? p.name] ?? 0) > 0,
	);
	assert.isAtLeast(weighted, MIN_WEIGHTED);
});
