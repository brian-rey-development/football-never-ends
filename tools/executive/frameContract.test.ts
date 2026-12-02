import { assert, describe, test } from "vitest";
import {
	importBatch,
	poolContractIssues,
	poolOf,
	rowIssues,
} from "./frameBatch.ts";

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

const PARTNER = poolOf("tradeCompleted-aboutPartner.json");
const AFTERMATH = poolOf("any-aftermath.json");
const DODGE = poolOf("seasonEnd-dodge.json");
const SEASON = poolOf("seasonEnd-lockerRoom.json");

const partnerRow = (changes: Record<string, unknown>) => ({
	...ROW,
	tone: "warm",
	text: "{partnerGmFirst} and I went back and forth on {playerLastName} until Thursday, when we shook on it.",
	joint: "when",
	...changes,
});

const issues = (
	changes: Record<string, unknown>,
	pool = poolOf("tradeCompleted-justifyPrice.json"),
) => rowIssues({ ...ROW, ...changes }, pool);

describe("row contract", () => {
	test("a lead needs a fact slot, so {guys} alone fails", () => {
		assert.include(
			issues(
				{
					text: "Our {guys} did what we asked, because the coaches had them ready.",
				},
				SEASON,
			),
			"a lead needs a fact slot, a pronoun or {guys} alone does not count",
		);
		assert.notInclude(
			issues(
				{
					text: "At {record} the {guys} did what we asked, because the coaches had them ready.",
				},
				SEASON,
			),
			"a lead needs a fact slot, a pronoun or {guys} alone does not count",
		);
	});

	test("partner tone shows through names", () => {
		const warm = partnerRow({
			text: "The folks in {partnerRegion} gave us room on {playerLastName}, because they wanted it done by Friday.",
			joint: "because",
		});
		assert.include(
			rowIssues(warm, PARTNER),
			"a warm partner lead names {partnerGmFirst}",
		);
		assert.deepEqual(rowIssues(partnerRow({}), PARTNER), []);
		const neutral = partnerRow({ tone: "neutral" });
		assert.include(
			rowIssues(neutral, PARTNER),
			"a neutral partner lead names {partnerRegion}",
		);
	});

	test("a cold partner fragment is short and names no partner", () => {
		const cold = partnerRow({
			tone: "cold",
			text: "That deal for {playerLastName} was done after a short, dry phone call with {partnerRegion} on Monday.",
			joint: "aside",
		});
		const found = rowIssues(cold, PARTNER);
		assert.include(found, "a cold partner fragment names no partner slot");
		assert.include(found, "a cold partner fragment runs 12 words at most");
	});

	test("an aftermath lead names the aftermath and takes no verb after it", () => {
		const row = {
			...ROW,
			tone: "neutral",
			text: "We talked about {playerLastName} for most of the afternoon, because we wanted to understand what we missed.",
		};
		assert.include(
			rowIssues(row, AFTERMATH),
			"an aftermath lead must name {aftermath}",
		);
		const verb = {
			...row,
			text: "{playerLastName} was hurt, and {aftermath} was a reminder that the best plan can run into a bad week.",
			joint: "and",
		};
		assert.include(
			rowIssues(verb, AFTERMATH),
			"no is, was or has right after {positionRoom} or {aftermath}",
		);
	});

	test("a premise correction is a guarded lead that opens the quote", () => {
		const premise = {
			...ROW,
			candid: false,
			joint: "which",
			text: "That's not what happened with {playerLastName}, which is about as far as I'll take the question on a Tuesday.",
		};
		const mistake =
			"a premise correction is a guarded lead opening That's not or There's an assumption";
		assert.notInclude(rowIssues(premise, DODGE), mistake);
		assert.include(rowIssues({ ...premise, candid: true }, DODGE), mistake);
		assert.include(rowIssues({ ...premise, part: "body" }, DODGE), mistake);
	});

	test("comparing two seasons needs recordChanged", () => {
		const row = {
			...ROW,
			joint: "because",
			text: "We went from {recordLastSeason} to {record} because the group kept showing up on Mondays.",
		};
		const needs = "comparing two seasons needs requires recordChanged";
		assert.include(rowIssues(row, SEASON), needs);
		assert.notInclude(
			rowIssues({ ...row, requires: ["recordChanged"] }, SEASON),
			needs,
		);
	});

	test("lowercase slots never start a sentence", () => {
		const row = {
			...ROW,
			text: "{positionName} is where we wanted help, because {playerLastName} fit the room we had.",
		};
		assert.include(
			issues(row),
			"{positionName} is lowercase and cannot start a sentence",
		);
	});
});

const frame = (changes: Record<string, unknown>) =>
	importBatch(
		[
			{ ...ROW, ...changes },
			{
				...ROW,
				candid: false,
				text: "We liked {playerLastName} because the number made sense to us, and that is where I will leave it.",
			},
		],
		{},
		poolOf("tradeCompleted-justifyPrice.json"),
	)[0]!;

describe("pool contract", () => {
	test("a lopsided pool is told what is missing", () => {
		const found = poolContractIssues(
			[frame({})],
			poolOf("tradeCompleted-justifyPrice.json"),
		);
		assert.include(found, "no fragment leans opportunist");
		assert.include(
			found,
			"the pool needs 2 candid leads whose only fact slots are playerName, playerLastName, position, positionName, positionRoom, round",
		);
	});

	test("after {aftermath} opens at most 5 fragments, or one 4-gram fills the corpus", () => {
		const base = frame({});
		const found = (rows: number) =>
			poolContractIssues(
				Array.from({ length: rows }, () => ({
					...base,
					text: "We changed what we asked of {playerLastName} after {aftermath}, because the plan needed it.",
				})),
				AFTERMATH,
			).filter((issue) => issue.startsWith('"after {aftermath}"'));
		assert.lengthOf(found(5), 0);
		assert.lengthOf(found(6), 1);
	});

	test("a toned pool wants each tone and its leads", () => {
		const found = poolContractIssues([], AFTERMATH);
		assert.include(found, "needs 8 warm fragments, has 0");
		assert.include(found, "needs 8 cold fragments, has 0");
	});
});
