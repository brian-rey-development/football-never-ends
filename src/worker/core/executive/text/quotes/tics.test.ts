import { makeSeededRandom } from "@fne/kernel";
import { assert, describe, test } from "vitest";
import { TICS } from "../voice.ts";
import { lintQuote } from "./lint.ts";
import { placeTic } from "./tics.ts";

const tic = (id: string) => TICS.find((t) => t.id === id)!;
const midOnly = (id: string) => ({ ...tic(id), places: ["mid"] as const });

const LONG_LEAD =
	"We gave up our third for Okafor, and I understand what that pick means, but I've also sat through enough drafts to know that what you're getting there is only a chance at a player.";

describe("placeTic", () => {
	test("an opener starts the answer", () => {
		const placed = placeTic(
			tic("trustMe"),
			[{ text: LONG_LEAD }],
			true,
			() => 0,
		);
		assert.match(placed!.parts[0]!.text, /^Trust me, we gave up/);
	});

	test("an opener fronts any answer but a command", () => {
		const opened = placeTic(
			tic("listen"),
			[
				{
					text: "Giving up our second bothered me more than anybody upstairs.",
				},
			],
			true,
			() => 0,
		);
		assert.match(opened!.parts[0]!.text, /^Listen, giving up/);
		assert.isUndefined(
			placeTic(
				tic("listen"),
				[{ text: "Put on any game from October and watch him." }],
				true,
				() => 0,
			),
		);
	});

	test("an opener never fronts a sentence that drops its subject", () => {
		const elided = [
			{
				text: "Told the players on Monday exactly what I think of {record}. Not all of it was nice.",
			},
		];
		for (const id of ["now", "inFairness", "listen"]) {
			const placed = placeTic(tic(id), elided, true, () => 0);
			assert.notMatch(placed?.parts[0]!.text ?? "", /^\w+(?: \w+)?, told/i, id);
		}
	});

	test("a mid tic lands before a pronoun slot", () => {
		const parts = [
			{
				text: "We traded for {playerLastName} last week, and {he} fits what our coaches want to do.",
			},
		];
		const placed = placeTic(midOnly("obviously"), parts, true, () => 0.99);
		assert.include(placed!.parts[0]!.text, "and, obviously, {he} fits");
	});

	test("a mid tic follows the first joint", () => {
		const placed = placeTic(
			midOnly("youKnow"),
			[{ text: LONG_LEAD }],
			true,
			() => 0.99,
		);
		assert.include(
			placed!.parts[0]!.text,
			"Okafor, and, you know, I understand",
		);
	});

	test("a mid tic never splits a fragment after the joint", () => {
		const frame = {
			text: "We'll be busy this offseason, and smart busy, I hope, because the teams that panic after a season are the ones you end up trading with.",
		};
		for (const seed of [0, 0.5, 0.99]) {
			const placed = placeTic(tic("youKnow"), [frame], true, () => seed);
			assert.notInclude(
				placed?.parts[0]!.text ?? "",
				"and, you know, smart",
				String(seed),
			);
		}
	});

	test("a mid tic moves to a later joint that opens a clause", () => {
		const frame = {
			text: "We'll be busy this offseason, and smart busy, but we know what we need at every spot.",
		};
		const placed = placeTic(midOnly("obviously"), [frame], true, () => 0.99);
		assert.include(placed!.parts[0]!.text, "but, obviously, we know");
	});

	test("a placement the caller rejects is skipped for another spot", () => {
		const parts = [
			{ text: LONG_LEAD },
			{ text: "We would do it again tomorrow, and we would not blink." },
		];
		const placed = placeTic(
			tic("youKnow"),
			parts,
			true,
			() => 0,
			[],
			(text) => !text.includes("Okafor"),
		);
		assert.strictEqual(placed!.parts[0]!.text, LONG_LEAD);
		assert.match(placed!.parts[1]!.text, /you know/i);
	});

	test("a candor tic never lands on a guarded line", () => {
		assert.isUndefined(
			placeTic(tic("frankly"), [{ text: LONG_LEAD }], false, () => 0),
		);
	});

	test("no tic on a grade or a concession", () => {
		const grade = { text: LONG_LEAD, topic: "grade" as const };
		assert.isUndefined(placeTic(tic("obviously"), [grade], true, () => 0));
		const blame = {
			text: "That one's on me, and I told our scouts so the next morning.",
		};
		assert.isUndefined(placeTic(tic("obviously"), [blame], true, () => 0));
	});

	test("no tic on a line that closes the topic", () => {
		const closing = [
			{
				text: "That's about all I've got on it, and our coaches know the rest.",
			},
		];
		assert.isUndefined(placeTic(tic("ofCourse"), closing, true, () => 0));
	});

	test("no tic on a sentence that already restarts", () => {
		const restart = [
			{
				text: "You can, you can get so caught up in the deal that you forget why you made the call.",
			},
		];
		assert.isUndefined(placeTic(tic("obviously"), restart, true, () => 0));
	});

	test("a conclusion marker needs two sentences and takes the last", () => {
		const one = [{ text: LONG_LEAD }];
		assert.isUndefined(placeTic(tic("bottomLine"), one, true, () => 0));
		const two = [
			{ text: LONG_LEAD },
			{ text: "We would do it again tomorrow." },
		];
		const placed = placeTic(tic("bottomLine"), two, true, () => 0);
		assert.strictEqual(
			placed!.parts[1]!.text,
			"Bottom line, we would do it again tomorrow.",
		);
	});

	test("a tic that pushes a long sentence past the cap fails lint, so the retry drops it", () => {
		const words = LONG_LEAD.split(" ").length;
		assert.isAtMost(words, 35);
		const rng = makeSeededRandom(1);
		const placed = placeTic(tic("trustMe"), [{ text: LONG_LEAD }], true, rng);
		const ticked = placed!.parts[0]!.text;
		assert.isAbove(ticked.split(" ").length, 35);
		assert.include(lintQuote(ticked, ["Okafor"]), "longSentence");
		assert.deepEqual(lintQuote(LONG_LEAD, ["Okafor"]), []);
	});
});

describe("tic variety", () => {
	const LEAD =
		"We gave up our third for Okafor because the board said so, and we liked what the coaches saw.";

	const placeWith = (seed: number, openedLast = false) =>
		placeTic(
			tic("inFairness"),
			[{ text: LEAD }],
			true,
			makeSeededRandom(seed),
			[],
			() => true,
			openedLast,
		)!;

	const formOf = (text: string) => {
		if (text.startsWith("In fairness, ")) {
			return "opener";
		}
		return text.endsWith(", in fairness.") ? "trailing" : "mid";
	};

	test("a tic that fits several places uses each of them", () => {
		const forms = new Set(
			Array.from({ length: 60 }, (_, seed) =>
				formOf(placeWith(seed).parts[0]!.text),
			),
		);
		assert.sameMembers([...forms], ["opener", "mid", "trailing"]);
	});

	test("the opener share stays well under half", () => {
		const opened = Array.from(
			{ length: 300 },
			(_, seed) => placeWith(seed).opens,
		).filter(Boolean).length;
		assert.isBelow(opened / 300, 0.5);
	});

	test("a trailing tic ends the sentence as a qualifier", () => {
		const trailing = Array.from({ length: 60 }, (_, seed) =>
			placeWith(seed),
		).find(({ parts }) => parts[0]!.text.endsWith(", in fairness."))!;
		assert.strictEqual(
			trailing.parts[0]!.text,
			`${LEAD.slice(0, -1)}, in fairness.`,
		);
		assert.isFalse(trailing.opens);
	});

	test("a tic that opened the last quote does not open this one", () => {
		for (let seed = 0; seed < 100; seed++) {
			const placed = placeWith(seed, true);
			assert.isFalse(placed.opens, String(seed));
			assert.notMatch(placed.parts[0]!.text, /^In fairness, /);
		}
	});
});
