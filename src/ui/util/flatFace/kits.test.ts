import { assert, test } from "vitest";
import { NFL_TEAMS } from "../../../common/nflTeams.ts";
import { PROGRAMS } from "../../../common/collegePrograms.ts";
import collegeLayout from "./collegeKitLayout.json";
import { awayNumbers, collegeKitFor, kitFor } from "./kits.ts";
import nflLayout from "./nflKitLayout.json";

test("every NFL team has its own jersey file, as big as the layout says", () => {
	const kits = NFL_TEAMS.map((team) => kitFor(team.colors));
	assert.notInclude(kits, undefined);
	assert.equal(new Set(kits.map((kit) => kit!.sprite)).size, NFL_TEAMS.length);
	for (const kit of kits) {
		assert.deepEqual(kit!.cell, [
			0,
			0,
			nflLayout.cellWidth,
			nflLayout.cellHeight,
		]);
	}
	assert.sameMembers(
		Object.keys(nflLayout.kits),
		NFL_TEAMS.map((team) => team.abbrev),
	);
});

test("a recolored team falls back to the drawn jersey", () => {
	const [first] = NFL_TEAMS;
	assert.isDefined(kitFor(first!.colors.map((c) => c.toLowerCase())));
	assert.isUndefined(kitFor(["#123456", ...first!.colors.slice(1)]));
	assert.isUndefined(kitFor(undefined));
});

test("every program, and only a program, has a college jersey with its number spot", () => {
	const abbrevs = new Set(PROGRAMS.map((program) => program.abbrev));
	const covered = Object.keys(collegeLayout.kits);
	assert.isNotEmpty(covered);
	for (const abbrev of covered) {
		assert.isTrue(abbrevs.has(abbrev), abbrev);
		const kit = collegeKitFor(abbrev)!;
		assert.equal(
			kit.geometry.numberTop,
			collegeLayout.kits[abbrev as keyof typeof collegeLayout.kits].numberTop,
		);
	}
	assert.equal(
		new Set(covered.map((a) => collegeKitFor(a)!.sprite)).size,
		covered.length,
	);
	assert.sameMembers(covered, [...abbrevs]);
	assert.isUndefined(collegeKitFor("NOPE"));
	assert.isUndefined(collegeKitFor(undefined));
});

test("every NFL team has an away jersey whose number reads on it", () => {
	for (const team of NFL_TEAMS) {
		const home = kitFor(team.colors, "home")!;
		const away = kitFor(team.colors, "away")!;
		assert.notEqual(away.sprite, home.sprite);
		assert.equal(away.sprite, `/img/jerseys/nfl/${team.abbrev}-away.webp`);
		const { awayCloth } =
			nflLayout.kits[team.abbrev as keyof typeof nflLayout.kits];
		assert.notEqual(away.numberFill, awayCloth, team.abbrev);
	}
});

test("an away number swaps the cloth with the white of the prints", () => {
	const blue = { cloth: "#022479", awayCloth: "#FAFAFA" };
	assert.deepEqual(awayNumbers({ fill: "#FFFFFF", outline: "#C60C30" }, blue), {
		fill: "#022479",
		outline: "#C60C30",
	});
	const white = { cloth: "#DDDDDF", awayCloth: "#041E42" };
	assert.deepEqual(
		awayNumbers({ fill: "#003594", outline: "#041E42" }, white),
		{ fill: "#DDDDDF", outline: "#DDDDDF" },
	);
});
