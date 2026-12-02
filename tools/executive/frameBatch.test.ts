import { assert, describe, test } from "vitest";
import {
	importBatch,
	poolModulePath,
	poolOf,
	renderPoolModule,
	rowIssues,
	rowKey,
} from "./frameBatch.ts";

const POOL = poolOf("tradeCompleted-justifyPrice.json");

const ROW = {
	part: "lead",
	candid: true,
	register: "plain",
	bluntness: "blunt",
	lean: ["gambler"],
	topic: "price",
	shape: "one",
	joint: "because",
	requires: [],
	joke: false,
	text: "We paid for {playerLastName} because the price was fair, and I would make that call again tomorrow.",
};

const OTHER = {
	...ROW,
	text: "We liked {playerLastName} enough to pay that price, and the number never really scared anybody upstairs.",
	joint: "and",
};
const GUARDED = {
	...ROW,
	candid: false,
	text: "We paid for {playerLastName} because the number made sense to us, and that's where I'll leave it.",
};
const BATCH = [ROW, GUARDED];
const LEAD_NEEDS_FACT =
	"a lead needs a fact slot, a pronoun or {guys} alone does not count";

const issuesWith = (changes: Record<string, unknown>) =>
	rowIssues({ ...ROW, ...changes }, POOL);

describe("frame batch import", () => {
	test("a clean row passes", () => {
		assert.deepEqual(rowIssues(ROW, POOL), []);
	});

	test("rejects unknown keys, parts, leans and missing candor", () => {
		assert.include(issuesWith({ mood: "sad" }), "unknown key mood");
		assert.include(
			issuesWith({ part: "intro" }),
			"part must be lead, body or close",
		);
		assert.include(issuesWith({ candid: undefined }), "candid is missing");
		assert.include(issuesWith({ lean: ["poet"] }), "lean must list archetypes");
	});

	test("rejects a tone outside partner and aftermath talk and a missing one inside them", () => {
		assert.include(
			issuesWith({ tone: "warm" }),
			"tone outside aboutPartner and aftermath",
		);
		for (const name of ["tradeCompleted-aboutPartner", "any-aftermath"]) {
			assert.include(rowIssues(ROW, poolOf(`${name}.json`)), "tone is missing");
		}
	});

	test("rejects slots the occasion does not supply and slotless leads", () => {
		assert.include(
			issuesWith({
				text: "At {pickNumber} we took the player we wanted, because the board fell that way.",
			}),
			"slot {pickNumber} is not supplied",
		);
		assert.include(
			issuesWith({
				text: "We liked the price because the board fell our way this week.",
			}),
			LEAD_NEEDS_FACT,
		);
		assert.include(
			issuesWith({
				text: "We liked the price because {he} was the player our board kept pointing toward.",
			}),
			LEAD_NEEDS_FACT,
		);
	});

	test("rejects lint issues and literal player groups", () => {
		assert.include(
			issuesWith({ text: "{playerLastName} was pivotal, because he plays." }),
			"lint literalPronoun",
		);
		assert.include(
			issuesWith({
				text: "Our guys liked {playerLastName} because the tape was good.",
			}),
			"a literal guy or guys, use {guys}",
		);
	});

	test("accepts the joints batch 1 v2 uses", () => {
		const spoken: Record<string, string> = {
			restart:
				"You can, you can get so caught up in {playerLastName} that you forget why you called.",
			selfCorrection:
				"There were different versions of the {playerLastName} deal, different things we talked through.",
			aside: "I'm going to miss that pick for {playerLastName}, no question.",
		};
		for (const [joint, text] of Object.entries(spoken)) {
			assert.notInclude(
				issuesWith({ joint, text }),
				`joint ${joint} is not in the text`,
				text,
			);
		}
	});

	test("rejects shape and joint labels the text contradicts", () => {
		assert.include(
			issuesWith({ shape: "two" }),
			"shape two but the text has 1 sentences",
		);
		assert.include(
			issuesWith({ joint: "restart" }),
			"joint restart is not in the text",
		);
		assert.include(
			issuesWith({ requires: ["luck"] }),
			"requires must list known requirements",
		);
	});

	test("overrides drop rows and add fields", () => {
		const frames = importBatch(
			[ROW, OTHER, GUARDED],
			{
				[rowKey(ROW)]: { drop: true },
				[rowKey(OTHER)]: { requires: ["pickSent"] },
			},
			POOL,
		);
		assert.lengthOf(frames, 2);
		assert.deepEqual(frames[0]!.requires, ["pickSent"]);
		assert.isTrue(frames[0]!.imported);
	});

	test("ids hash the batch text, so drops, reorders and rewrites keep them", () => {
		const ids = (batch: unknown[], overrides = {}) =>
			importBatch(batch, overrides, POOL).map((frame) => frame.id);
		const [row, other, guarded] = ids([ROW, OTHER, GUARDED]);
		assert.match(row!, /^trade\.justify\.candid\.lead\.[\da-z]{4}$/);
		assert.match(guarded!, /^trade\.justify\.guarded\.lead\.[\da-z]{4}$/);
		assert.notStrictEqual(row, other);
		assert.deepEqual(ids([GUARDED, OTHER, ROW]), [guarded, other, row]);
		const drop = { [rowKey(ROW)]: { drop: true } };
		assert.deepEqual(ids([ROW, OTHER, GUARDED], drop), [other, guarded]);
		assert.deepEqual(ids([GUARDED, ROW, OTHER], drop), [guarded, other]);
		const rewrite = {
			[rowKey(ROW)]: {
				text: "We paid for {playerLastName} because we wanted the player, and I would do it again.",
			},
		};
		assert.strictEqual(ids([ROW, OTHER, GUARDED], rewrite)[0], row);
	});

	test("a bad row, a stray override or a lopsided pool fails the whole batch", () => {
		assert.throws(
			() => importBatch([...BATCH, { ...OTHER, part: "x" }], {}, POOL),
			/row 2: part/,
		);
		assert.throws(
			() => importBatch(BATCH, { "4": { drop: true } }, POOL),
			/do not exist: 4/,
		);
		assert.throws(
			() => importBatch(BATCH, { [rowKey(ROW)]: { color: 1 } }, POOL),
			/unknown keys color/,
		);
		assert.throws(
			() => importBatch([ROW, GUARDED, { ...ROW }], {}, POOL),
			/row 2 repeats row 0/,
		);
		assert.throws(() => importBatch([], {}, POOL), /empty/);
		assert.throws(() => importBatch([ROW, OTHER], {}, POOL), /guarded lead/);
		assert.throws(
			() => importBatch([ROW], { [rowKey(ROW)]: { drop: true } }, POOL),
			/empty/,
		);
	});

	test("a trade row that names the round needs earlyPick or a sidecar reason", () => {
		const round = {
			...ROW,
			text: "We paid for {playerLastName} with a {round} because the price was fair, and I would make that call again.",
		};
		const issue = "names the round without earlyPick, tag it or set allowRound";
		assert.include(rowIssues(round, POOL), issue);
		assert.notInclude(
			rowIssues({ ...round, requires: ["earlyPick"] }, POOL),
			issue,
		);
		assert.throws(
			() => importBatch([round, GUARDED], {}, POOL),
			/names the round/,
		);
		const allowed = importBatch(
			[round, GUARDED],
			{ [rowKey(round)]: { allowRound: true } },
			POOL,
		);
		assert.isTrue(allowed[0]!.allowRound);
		assert.notProperty(allowed[1]!, "allowRound");
	});

	test("trade-only requirements are rejected outside trade pools", () => {
		const draft = poolOf("draftNight-praisePlayer.json");
		const row = {
			...ROW,
			topic: "draftPick",
			requires: ["earlyPick"],
			text: "We had {playerLastName} high on our board, and I'm glad the {round} round fell the way it did.",
		};
		assert.include(rowIssues(row, draft), "requires earlyPick is trade-only");
		const aftermath = poolOf("any-aftermath.json");
		const season = poolOf("seasonEnd-justifyPrice.json");
		for (const pool of [aftermath, season]) {
			const issues = rowIssues({ ...ROW, requires: ["pickSent"] }, pool);
			assert.include(issues, "requires pickSent is trade-only", pool.occasion);
		}
		assert.notInclude(rowIssues(row, POOL), "requires earlyPick is trade-only");
	});

	test("file names map to pools and module paths", () => {
		assert.strictEqual(poolModulePath(POOL), "trade/justifyPrice.ts");
		assert.strictEqual(
			poolModulePath(poolOf("any-aftermath.json")),
			"any/aftermath.ts",
		);
		assert.throws(() => poolOf("signing-aboutPartner.json"), /names no pool/);
	});

	test("the rendered module names its source", () => {
		const text = renderPoolModule(importBatch(BATCH, {}, POOL), "batch.json");
		assert.include(text, "from batch.json");
		assert.include(text, 'id: "trade.justify.candid.lead.');
	});
});
