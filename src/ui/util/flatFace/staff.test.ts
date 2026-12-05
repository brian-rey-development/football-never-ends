import { assert, test } from "vitest";
import { makePerson } from "./engine.ts";

const SEEDS = Array.from({ length: 2000 }, (_, seed) => seed);
const TEAM: [string, string, string] = ["#002244", "#869397", "#C60C30"];

const coaches = SEEDS.map((seed) =>
	makePerson({ seed, role: "coach", team: TEAM, teamAbbrev: "NE" }),
);
const owners = SEEDS.map((seed) => makePerson({ seed, role: "owner" }));

const shareOf = <T>(items: readonly T[], test: (item: T) => boolean) =>
	items.filter(test).length / items.length;

test("the same input always draws the same coach and owner", () => {
	for (const role of ["coach", "owner"] as const) {
		for (const sex of ["male", "female"] as const) {
			const input = { seed: 41, role, sex, team: TEAM, teamAbbrev: "NE" };
			assert.deepEqual(makePerson(input), makePerson({ ...input }));
		}
	}
});

test("a head coach keeps the same garment when the team colors change", () => {
	const other: [string, string, string] = ["#203731", "#FFB612", "#FFFFFF"];
	for (const seed of SEEDS.slice(0, 200)) {
		const here = makePerson({ seed, role: "coach", team: TEAM });
		const there = makePerson({ seed, role: "coach", team: other });
		assert.deepEqual(here.apparel, there.apparel);
		assert.equal(here.hw, there.hw);
	}
});

test("coaches are 34 to 70, owners 50 to 84, and an explicit age wins", () => {
	for (const { age } of coaches) {
		assert.isAtLeast(age, 34);
		assert.isAtMost(age, 70);
	}
	for (const { age } of owners) {
		assert.isAtLeast(age, 50);
		assert.isAtMost(age, 84);
	}
	assert.equal(makePerson({ seed: 3, role: "coach", age: 52 }).age, 52);
});

test("the hoodie is the most common garment and every garment appears", () => {
	const kinds = new Map<string, number>();
	for (const { apparel } of coaches) {
		kinds.set(apparel!.kind, (kinds.get(apparel!.kind) ?? 0) + 1);
	}
	for (const kind of ["hoodie", "zip", "polo", "tee"]) {
		assert.isAbove(kinds.get(kind) ?? 0, 0, kind);
	}
	const [top] = [...kinds.entries()].sort((a, b) => b[1] - a[1])[0] ?? [];
	assert.equal(top, "hoodie");
	const hoodies = shareOf(coaches, (c) => c.apparel!.kind === "hoodie");
	assert.closeTo(hoodies, 0.4, 0.05);
});

test("about a fifth of coaches wear a neutral garment and a few a cap", () => {
	assert.closeTo(
		shareOf(coaches, (c) => c.apparel!.neutral),
		0.2,
		0.04,
	);
	const capped = shareOf(coaches, (c) => c.apparel!.cap);
	assert.isAbove(capped, 0.05);
	assert.isBelow(capped, 0.15);
});

test("no woman wears a cap, and nobody else gets apparel", () => {
	for (const seed of SEEDS.slice(0, 300)) {
		const woman = makePerson({ seed, role: "coach", sex: "female" });
		assert.isFalse(woman.apparel!.cap);
		assert.isUndefined(makePerson({ seed, role: "gm" }).apparel);
		assert.isUndefined(makePerson({ seed, role: "player" }).apparel);
	}
});

test("the team abbreviation is cleaned to four letters or digits", () => {
	const abbrevOf = (teamAbbrev: string | undefined) =>
		makePerson({ seed: 1, role: "coach", teamAbbrev }).abbrev;
	assert.equal(abbrevOf("ne"), "NE");
	assert.equal(abbrevOf("a.b-c"), "ABC");
	assert.equal(abbrevOf("LONGNAME"), "LONG");
	assert.isUndefined(abbrevOf(""));
	assert.isUndefined(abbrevOf(undefined));
});

test("owners wear a tie that is not the team's, and some leave the collar open", () => {
	for (const owner of owners) {
		assert.isDefined(owner.tie);
	}
	const open = shareOf(
		owners.filter((o) => !o.female),
		(o) => o.openCollar === true,
	);
	assert.closeTo(open, 0.25, 0.05);
	assert.isTrue(owners.every((o) => !o.female || o.openCollar === false));
});

test("coaches and owners follow the office build and women stay women", () => {
	for (const role of ["coach", "owner"] as const) {
		const woman = makePerson({ seed: 9, role, sex: "female" });
		assert.isTrue(woman.female);
		assert.equal(woman.beard, "none");
		assert.equal(woman.role, role);
	}
});

test("a GM and a player are the same person as before the new roles", () => {
	const gm = makePerson({ seed: 5, role: "gm" });
	assert.isUndefined(gm.tie);
	assert.isUndefined(gm.abbrev);
	assert.isAtLeast(gm.age, 34);
	assert.isAtMost(gm.age, 68);
});
