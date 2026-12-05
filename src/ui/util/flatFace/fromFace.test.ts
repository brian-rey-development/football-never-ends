import { generate } from "facesjs";
import { assert, test } from "vitest";
import { makePerson } from "./engine.ts";
import {
	personFromCoach,
	personFromFace,
	personFromGm,
	personFromOwner,
	sexOf,
	skinOf,
} from "./fromFace.ts";

const RED: [string, string, string] = ["#aa0000", "#b3995d", "#ffffff"];
const BLUE: [string, string, string] = ["#0b2a55", "#c8102e", "#ffffff"];

test("a stored face always maps to the same person", () => {
	const face = generate();
	const first = makePerson(personFromFace(face, { colors: RED }));
	const again = makePerson(
		personFromFace(structuredClone(face), { colors: RED }),
	);
	assert.deepEqual(again, first);
});

test("a trade changes the jersey and nothing about the person", () => {
	const face = generate();
	const before = personFromFace(face, { colors: RED });
	const after = personFromFace(
		{ ...face, teamColors: BLUE, jersey: { id: "jersey2" } },
		{ colors: BLUE },
	);
	assert.equal(after.seed, before.seed);
	assert.equal(makePerson(after).hw, makePerson(before).hw);
});

test("the skin color of each facesjs race keeps its population group", () => {
	for (const race of ["white", "black", "brown", "asian"] as const) {
		const face = generate(undefined, { race });
		assert.equal(skinOf(face.body.color)?.group, race);
	}
});

test("a custom skin color maps by brightness and stays in range", () => {
	const dark = skinOf("#3a2218");
	const light = skinOf("#f6e0d2");
	assert.equal(dark?.group, "black");
	assert.equal(light?.group, "white");
	for (const skin of [dark, light]) {
		assert.isAtLeast(skin?.tone ?? -1, 0);
		assert.isAtMost(skin?.tone ?? 2, 1);
	}
});

test("a face with missing parts still maps to a person", () => {
	const partial = JSON.parse('{"fatness":0.4}');
	const person = makePerson(personFromFace(partial, {}));
	assert.isAbove(person.hw, 0);
});

test("different GMs get different people, and the same GM the same one", () => {
	const gm = (eid: number) => ({
		eid,
		firstName: "Pat",
		lastName: "Moore",
		gender: "male" as const,
	});
	const widths = [1, 2, 3, 4, 5].map(
		(eid) => makePerson(personFromGm(gm(eid))).hw,
	);
	assert.equal(new Set(widths).size, widths.length);
	assert.deepEqual(
		makePerson(personFromGm(gm(7))),
		makePerson(personFromGm(gm(7))),
	);
	assert.equal(makePerson(personFromGm(gm(7))).role, "gm");
});

test("a player is the same person at every age", () => {
	const face = generate();
	const young = makePerson(personFromFace(face, { age: 22 }));
	const old = makePerson(personFromFace(face, { age: 35 }));
	assert.equal(old.hw, young.hw);
	assert.deepEqual(old.skin, young.skin);
});

test("a face generated for a woman maps to a woman, and a man's to a man", () => {
	for (let i = 0; i < 20; i++) {
		assert.equal(sexOf(generate(undefined, { gender: "female" })), "female");
		assert.equal(sexOf(generate(undefined, { gender: "male" })), "male");
	}
});

test("a woman has no beard and a man of the same seed keeps his own look", () => {
	const gm = { eid: 3, firstName: "Sam", lastName: "Reyes" };
	const woman = makePerson(personFromGm({ ...gm, gender: "female" }));
	const man = makePerson(personFromGm({ ...gm, gender: "male" }));
	assert.equal(woman.female, true);
	assert.equal(woman.beard, "none");
	assert.isUndefined(man.female);
	assert.deepEqual(woman.skin, man.skin);
});

test("women get every hairstyle of their own set across seeds", () => {
	const styles = new Set<string>(
		Array.from(
			{ length: 400 },
			(_, seed) => makePerson({ seed, sex: "female", role: "gm" }).style,
		),
	);
	for (const style of ["bob", "longStraight", "ponytail", "bun", "braids"]) {
		assert.isTrue(styles.has(style), style);
	}
});

test("only a one or two digit jersey number reaches the portrait", () => {
	const face = generate();
	const numberOf = (number: string | undefined) =>
		personFromFace(face, { colors: RED, number }).number;
	assert.equal(numberOf("7"), "7");
	assert.equal(numberOf("00"), "00");
	assert.isUndefined(numberOf("123"));
	assert.isUndefined(numberOf("A1"));
	assert.isUndefined(numberOf(undefined));
});

const staff = {
	eid: 12,
	firstName: "Dana",
	lastName: "Okoye",
	gender: "female" as const,
	born: { year: 1974 },
};

test("a coach keeps one face on every team and takes the team's colors and mark", () => {
	const here = personFromCoach(staff, RED, "NE", 2030);
	const there = personFromCoach(staff, BLUE, "DAL", 2030);
	assert.equal(here.seed, there.seed);
	assert.equal(here.role, "coach");
	assert.equal(here.sex, "female");
	assert.deepEqual(here.team, RED);
	assert.equal(here.teamAbbrev, "NE");
	assert.deepEqual(
		makePerson(personFromCoach(staff, RED, "NE", 2030)),
		makePerson(personFromCoach({ ...staff }, RED, "NE", 2030)),
	);
});

test("a coach and an owner are as old as the season makes them, or unspecified", () => {
	assert.equal(personFromCoach(staff, RED, "NE", 2030).age, 56);
	assert.equal(personFromOwner(staff, 2030).age, 56);
	assert.isUndefined(personFromCoach(staff, RED, "NE").age);
	assert.isUndefined(personFromOwner({ ...staff, born: undefined }, 2030).age);
});

test("an owner has no team colors and different people differ", () => {
	const owner = personFromOwner(staff);
	assert.equal(owner.role, "owner");
	assert.isUndefined(owner.team);
	const widths = [1, 2, 3, 4, 5].map(
		(eid) => makePerson(personFromOwner({ ...staff, eid })).hw,
	);
	assert.equal(new Set(widths).size, widths.length);
});
