import { assert, describe, test } from "vitest";
import { PHASE } from "../../../common/constants.ts";
import {
	blockedReason,
	historyItems,
	optionLabel,
	sentenceCase,
	type Candidate,
	type NewTeamView,
	type Situation,
} from "./model.ts";

const view = (over: Partial<NewTeamView>) =>
	({
		expansion: false,
		disabled: false,
		otherTeamsWantToHire: false,
		teams: [],
		...over,
	}) as NewTeamView;

const situation = (over: Partial<Situation>): Situation => ({
	gameOver: false,
	godMode: false,
	phase: PHASE.REGULAR_SEASON,
	userTid: 0,
	...over,
});

describe("new team model", () => {
	test("switching needs a firing, an offer, an expansion or god mode, and never during re-signings", () => {
		assert.isDefined(blockedReason(view({}), situation({})));
		assert.isUndefined(blockedReason(view({}), situation({ gameOver: true })));
		assert.isDefined(
			blockedReason(
				view({ otherTeamsWantToHire: true }),
				situation({ phase: PHASE.RESIGN_PLAYERS }),
			),
		);
	});

	test("your own team reads as staying when other teams want you", () => {
		const t = { tid: 0, region: "Atlanta", name: "Gold Club" } as Candidate;
		assert.strictEqual(
			optionLabel(t, view({ otherTeamsWantToHire: true }), 0),
			"Stay with Atlanta Gold Club",
		);
		assert.strictEqual(optionLabel(t, view({}), 0), "Atlanta Gold Club");
	});

	test("history and titles", () => {
		const items = historyItems({
			won: 10,
			lost: 6,
			tied: 0,
			otl: 0,
			winp: 0.625,
			finalsAppearances: 3,
			championships: 1,
			lastChampionship: undefined,
		} as Candidate["total"]);
		assert.deepEqual(
			items.map((item) => item.value),
			["10-6", "1-2", "Never"],
		);
		assert.strictEqual(sentenceCase("Pick a New Team"), "Pick a new team");
	});
});
