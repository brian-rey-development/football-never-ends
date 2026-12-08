import { expect, test } from "vitest";
import { FORMS_BY_PERSONNEL } from "./data/personnel.ts";
import { OFF_SCHEMES } from "./data/schemes.ts";
import { ALL_PLAYS, offenseBook } from "./playcall/book.ts";
import { resolveSnap } from "./snap/resolve.ts";
import { testSetup } from "./testing/setup.ts";
import type { OffSchemeId } from "./types.ts";

const TIMEOUT_MS = 60_000;
const GROUPS = ["11", "21", "22"] as const;
const WEAK_LINEBACKER = 15;
const STRONG_SAFETY = 21;
const FRAME_VALUES = 7;

const books = (Object.keys(OFF_SCHEMES) as OffSchemeId[]).flatMap((off) =>
	GROUPS.map((group) => [off, group] as const),
);

test.each(books)("the %s book can run and pass from %s", (off, group) => {
	const plays = offenseBook({ scheme: { off, def: "singleHigh" } }).filter(
		(p) => FORMS_BY_PERSONNEL[group].includes(p.form),
	);
	expect(plays.filter((p) => p.kind === "pass").length).toBeGreaterThanOrEqual(
		2,
	);
	expect(plays.filter((p) => p.kind === "run").length).toBeGreaterThanOrEqual(
		2,
	);
});

test("every formation belongs to exactly one personnel group", () => {
	const forms = GROUPS.flatMap((group) => FORMS_BY_PERSONNEL[group]);
	expect(new Set(forms).size).toBe(forms.length);
	expect(new Set(forms)).toEqual(new Set(ALL_PLAYS.map((p) => p.form)));
});

test("a pass from two tight ends sends the second one on a route", () => {
	const passes = ALL_PLAYS.filter(
		(p) => p.form === "jumbo" && p.kind === "pass",
	);
	expect(passes.filter((p) => p.kind === "pass" && !p.routes.Z)).toEqual([]);
});

test(
	"a carrier told to go down gains no more than that",
	() => {
		for (let seed = 1; seed <= 300; seed++) {
			const out = resolveSnap(testSetup({ seed, goDownAt: 5 }));
			expect(out.yards).toBeLessThanOrEqual(5);
		}
	},
	TIMEOUT_MS,
);

test("a heavy box walks the safety up and a light one backs the linebackers off", () => {
	const start = (box: "heavy" | "base" | "light", player: number) =>
		resolveSnap(testSetup({ box })).frames[0]!.f[player * FRAME_VALUES]!;
	expect(start("heavy", STRONG_SAFETY)).toBeLessThan(
		start("base", STRONG_SAFETY),
	);
	expect(start("light", WEAK_LINEBACKER)).toBeGreaterThan(
		start("base", WEAK_LINEBACKER),
	);
});
