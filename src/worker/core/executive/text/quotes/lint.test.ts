import { assert, describe, test } from "vitest";
import { expandFrame, lintFrame, lintQuote } from "./lint.ts";

const first = (options: readonly string[]) => options[0]!;
const last = (options: readonly string[]) => options.at(-1)!;

const LONG_SENTENCE = `${"word ".repeat(35)}Okafor.`;

const assertSloppy = (flagged: readonly string[], clean: readonly string[]) => {
	for (const text of flagged) {
		assert.include(lintQuote(text, ["Okafor"]), "sloppyStructure", text);
	}
	for (const text of clean) {
		assert.notInclude(lintQuote(text, ["Okafor"]), "sloppyStructure", text);
	}
};

describe("lintQuote", () => {
	test("flags each issue", () => {
		assert.includeMembers(
			lintQuote("It's a testament to {playerName}.", ["Dayo Okafor"]),
			["bannedWord", "unfilledSlot"],
		);
		assert.sameMembers(lintQuote("Big win \u2014 huge.", ["Dayo Okafor"]), [
			"emDash",
			"noFact",
		]);
		assert.include(lintQuote("Why not us?", ["us"]), "question");
		assert.include(lintQuote(LONG_SENTENCE, ["Okafor"]), "longSentence");
	});

	test("clean quote passes", () => {
		assert.deepEqual(
			lintQuote("We liked Dayo Okafor on tape and we got our guy.", [
				"Dayo Okafor",
			]),
			[],
		);
	});

	test("catches inflected banned words and leftover alternation marks", () => {
		assert.include(lintQuote("He elevated Okafor.", ["Okafor"]), "bannedWord");
		assert.include(
			lintQuote("We navigated it, Okafor.", ["Okafor"]),
			"bannedWord",
		);
		assert.include(
			lintQuote("Okafor [fits|works].", ["Okafor"]),
			"unfilledSlot",
		);
		assert.include(lintQuote("Okafor \u2013 good.", ["Okafor"]), "emDash");
	});

	test("ignores banned words inside fact values", () => {
		assert.deepEqual(
			lintQuote("We like Jalen Foster a lot.", ["Jalen Foster"]),
			[],
		);
	});

	test("a one-letter fact value only matches as a whole word", () => {
		assert.include(
			lintQuote("Seamless fit for Okafor.", ["Okafor", "S"]),
			"bannedWord",
		);
		assert.include(lintQuote("Sunday is coming.", ["S"]), "noFact");
		assert.deepEqual(lintQuote("We needed S help, Okafor.", ["S"]), []);
	});

	test("banned words match whole words with their inflections only", () => {
		for (const text of [
			"Okafor is a journeyman.",
			"Okafor took the elevator.",
			"Delvin is here with Okafor.",
		]) {
			assert.deepEqual(lintQuote(text, ["Okafor"]), [], text);
		}
		for (const text of [
			"Okafor is a game changer.",
			"Okafor is a game-changer.",
			"Okafor is elevating.",
			"Okafor leverages it.",
			"Okafor did it seamlessly.",
		]) {
			assert.include(lintQuote(text, ["Okafor"]), "bannedWord", text);
		}
	});

	test("a y-ending banned word also matches its -ies plural", () => {
		assert.include(
			lintQuote("Okafor and the tapestries.", ["Okafor"]),
			"bannedWord",
		);
		assert.include(
			lintQuote("Okafor and robustness.", ["Okafor"]),
			"bannedWord",
		);
	});

	test("fact values with regex metacharacters are stripped literally", () => {
		const issues = lintQuote("St. Brown (QB) is seamless.", ["St. Brown (QB)"]);
		assert.include(issues, "bannedWord");
		assert.notInclude(issues, "noFact");
	});

	test("a double hyphen counts as a dash", () => {
		assert.include(lintQuote("Okafor -- good.", ["Okafor"]), "emDash");
		assert.notInclude(lintQuote("Okafor - good.", ["Okafor"]), "emDash");
	});

	test("35 words is the longest allowed sentence", () => {
		const atLimit = `${"word ".repeat(34)}Okafor. Short one.`;
		assert.deepEqual(lintQuote(atLimit, ["Okafor"]), []);
	});
});

describe("lintFrame", () => {
	test("flags a literal pronoun in an unexpanded frame", () => {
		assert.deepEqual(lintFrame("He plays hard for {teamRegion}."), [
			"literalPronoun",
		]);
		assert.deepEqual(lintFrame("We like her tape, {playerName}."), [
			"literalPronoun",
		]);
	});

	test("flags hers", () => {
		assert.deepEqual(lintFrame("The job is hers, {playerName}."), [
			"literalPronoun",
		]);
	});

	test("accepts pronoun slots and words that only contain a pronoun", () => {
		assert.deepEqual(
			lintFrame("{He} plays hard, and {his} tape shows the effort there."),
			[],
		);
	});

	test("expanded text with a pronoun is not a lintQuote issue", () => {
		assert.deepEqual(lintQuote("She plays hard, Okafor does.", ["Okafor"]), []);
	});
});

describe("expandFrame", () => {
	test("resolves alternations and fills known slots", () => {
		const text = "[We got|We traded for] {playerName} at {position}.";
		assert.strictEqual(
			expandFrame(text, last, { playerName: "Dayo Okafor", position: "WR" }),
			"We traded for Dayo Okafor at WR.",
		);
	});

	test("leaves a missing slot in place", () => {
		assert.strictEqual(
			expandFrame("{record} it is.", first, {}),
			"{record} it is.",
		);
	});
});

describe("sloppyStructure", () => {
	test("flags the not-just contrast and its about variant", () => {
		assertSloppy(
			[
				"It's not just the arm, it's the head on Okafor.",
				"This isn't about money, it's about Okafor.",
			],
			["It's not a knock on Okafor.", "This isn't about money for Okafor."],
		);
	});

	test("flags the contrast with isn't just, not only, curly apostrophes and two sentences", () => {
		assertSloppy(
			[
				"Okafor isn't just a runner, it's a whole mindset.",
				"Not only does Okafor run, he blocks too.",
				"It\u2019s not just the arm, it\u2019s the head on Okafor.",
				"This isn't about money. It's about Okafor.",
				"It's not about the money. It's about Okafor.",
				"This isn\u2019t about money. It\u2019s about Okafor.",
			],
			[
				"Okafor isn't just sitting there. We like the tape.",
				"This isn't about money. Okafor wanted to come.",
				"It's about Okafor. It's about time, too.",
			],
		);
	});

	test("flags a summed list of three", () => {
		assertSloppy(
			[
				"We're still looking at our receivers, the depth, the age, the contracts, all of that.",
				"It's the scheme, the staff, the timing, and everything around Okafor.",
			],
			[
				"We're still looking at our receivers, the depth mostly, and the contracts.",
				"The draft, the cap and the schedule all lined up for Okafor.",
			],
		);
	});

	test("flags an abstract-noun triplet in one sentence", () => {
		assertSloppy(
			[
				"Okafor brings grit, resilience and determination.",
				"Okafor has toughness, leadership, and character.",
				"But grit, resilience and determination, that's Okafor.",
				"Yeah. But passion, intensity and commitment from Okafor.",
			],
			[
				"Tough kid. Tough family. Tough program, Okafor.",
				"Yeah, tough and smart, that's Okafor.",
				"Six-five, long arms, Okafor plays hard every snap.",
				"We liked his length, his speed and his hands on Okafor.",
				"Corner, safety, and so on. We'll look at Okafor.",
				"Proud of the team, proud of the staff and proud of Okafor.",
				"Okafor has speed, size and hands.",
			],
		);
	});

	test("flags tidy openers", () => {
		assertSloppy(
			[
				"Ultimately, Okafor fits.",
				"Okafor is here. Moving forward, we like the room.",
				"At the end of the day, it's about Okafor.",
			],
			[
				"Okafor ultimately fits.",
				"At the end of the day, Okafor can play.",
				"We're moving forward with Okafor.",
			],
		);
	});

	test("flags phrases from the anti-slop list", () => {
		assertSloppy(
			[
				"That speaks volumes about Okafor.",
				"Great question. Okafor is here.",
				"Moreover, Okafor can play.",
				"Okafor has the potential to start.",
				"We remain focused on Okafor.",
			],
			[
				"Credit to Okafor. He did the work.",
				"Good question. I'll pass on Okafor.",
			],
		);
	});
});
