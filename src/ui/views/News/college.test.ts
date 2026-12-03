import { assert, test } from "vitest";
import type { CollegeStory } from "../../../common/collegeWireTypes.ts";
import {
	collegeDek,
	collegeFront,
	collegeHeadline,
	collegeKicker,
	matchesQuery,
} from "./college.ts";

const school = (ctid: number, name: string, rank?: number) => ({
	ctid,
	abbrev: name.slice(0, 3).toUpperCase(),
	name,
	...(rank === undefined ? {} : { rank }),
});

const base = {
	season: 2030,
	week: 14,
	phase: "postseason" as const,
	weight: 50,
};

type Post = Extract<CollegeStory, { kind: "postseason" }>;

const playoff: Post = {
	...base,
	key: "p",
	kind: "postseason",
	stage: "playoff",
	label: "Playoff quarterfinal",
	winner: { ...school(1, "Ohio State", 3), pts: 31, record: "12-1" },
	loser: { ...school(2, "Oklahoma", 7), pts: 24, record: "10-3" },
};

const conference: Post = {
	...playoff,
	key: "c",
	stage: "conference",
	label: "SEC championship",
};

test("a playoff round reads mid-sentence while a conference keeps its proper name", () => {
	assert.include(collegeHeadline(playoff), "playoff quarterfinal");
	assert.include(collegeHeadline(conference), "SEC championship");
});

test("a game's line gives the score and both records in bold", () => {
	const dek = collegeDek(playoff) ?? "";
	assert.include(dek, "**31-24**");
	assert.include(dek, "**12-1**");
	assert.notInclude(dek, "{{");
});

test("postseason kickers name the stage once, season kickers add the week", () => {
	assert.strictEqual(collegeKicker(playoff), "Playoff");
	const { stage: _stage, label: _label, ...game } = playoff;
	const upset: CollegeStory = {
		...game,
		key: "u",
		kind: "upset",
		week: 6,
		phase: "season",
	};
	assert.strictEqual(collegeKicker(upset), "Upset · Week 6");
});

test("the heaviest of the newest stories leads, and search reads the headline", () => {
	const light = { ...conference, key: "l", weight: 10 };
	const { lead, rest } = collegeFront([light, playoff]);
	assert.strictEqual(lead, playoff);
	assert.deepEqual(rest, []);
	assert.isTrue(matchesQuery(playoff, "ohio quarterfinal"));
	assert.isFalse(matchesQuery(playoff, "georgia"));
});
