import { assert, describe, test } from "vitest";
import { QUOTE_FRAMES } from "./frames.ts";
import { meetsRequirements } from "./requirements.ts";
import { ROUND_SLOT } from "../../testing/roundTalk.fixture.ts";

const TRADE_ONLY = ["pickSent", "earlyPick"];

describe("meetsRequirements", () => {
	test("a frame with no requirements always qualifies", () => {
		assert.isTrue(meetsRequirements({})(undefined));
		assert.isTrue(meetsRequirements({})([]));
	});

	test("pick guards read the round fact", () => {
		assert.isFalse(meetsRequirements({})(["pickSent"]));
		assert.isTrue(meetsRequirements({ round: "sixth" })(["pickSent"]));
		assert.isFalse(meetsRequirements({ round: "sixth" })(["earlyPick"]));
		assert.isTrue(meetsRequirements({ round: "second" })(["earlyPick"]));
	});

	test("age guards bound the player age and fail without one", () => {
		assert.isTrue(meetsRequirements({ playerAge: "26" })(["ageUnder27"]));
		assert.isFalse(meetsRequirements({ playerAge: "27" })(["ageUnder27"]));
		assert.isFalse(meetsRequirements({ playerAge: "29" })(["ageOver29"]));
		assert.isTrue(meetsRequirements({ playerAge: "30" })(["ageOver29"]));
		assert.isFalse(meetsRequirements({})(["ageUnder27"]));
	});

	test("record guards need a record off .500", () => {
		assert.isTrue(meetsRequirements({ record: "6-3" })(["winningRecord"]));
		assert.isFalse(meetsRequirements({ record: "4-4" })(["winningRecord"]));
		assert.isFalse(meetsRequirements({ record: "4-4" })(["losingRecord"]));
		assert.isTrue(meetsRequirements({ record: "2-7" })(["losingRecord"]));
		assert.isFalse(meetsRequirements({})(["losingRecord"]));
	});

	test("records changed only when the two seasons differ", () => {
		const changed = (record: string, recordLastSeason: string) =>
			meetsRequirements({ record, recordLastSeason })(["recordChanged"]);
		assert.isTrue(changed("9-8", "6-11"));
		assert.isFalse(changed("9-8", "9-8"));
		assert.isFalse(meetsRequirements({ record: "9-8" })(["recordChanged"]));
	});
});

describe("frame requirement audit", () => {
	test("every trade frame that names the round needs an early pick or a reason", () => {
		const naming = QUOTE_FRAMES.filter(
			(frame) =>
				frame.occasions.includes("tradeCompleted") &&
				ROUND_SLOT.test(frame.text),
		);
		const allowed = new Set(
			QUOTE_FRAMES.filter((frame) => frame.allowRound).map((frame) => frame.id),
		);
		assert.isAbove(allowed.size, 0);
		assert.isAtLeast(naming.length, allowed.size + 1);
		for (const frame of naming) {
			if (!allowed.has(frame.id)) {
				assert.include(frame.requires ?? [], "earlyPick", frame.id);
			}
		}
		const ids = new Set(naming.map((frame) => frame.id));
		for (const id of allowed) {
			assert.isTrue(ids.has(id), `stale sidecar entry ${id}`);
		}
	});

	test("pick requirements stay on trade frames", () => {
		for (const frame of QUOTE_FRAMES.filter((f) =>
			f.occasions.includes("draftNight"),
		)) {
			for (const requirement of TRADE_ONLY) {
				assert.notInclude(frame.requires ?? [], requirement, frame.id);
			}
		}
	});

	test("a frame comparing two seasons needs them to differ", () => {
		const comparing = QUOTE_FRAMES.filter((frame) =>
			/from {recordLastSeason} to {record}/.test(frame.text),
		);
		assert.isNotEmpty(comparing);
		for (const frame of comparing) {
			assert.include(frame.requires ?? [], "recordChanged", frame.id);
		}
	});
});
