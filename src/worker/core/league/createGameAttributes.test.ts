import { assert, describe, test } from "vitest";
import helpers from "../../util/helpers.ts";
import createGameAttributes from "./createGameAttributes.ts";
import { PHASE } from "../../../common/constants.ts";
import { defaultGameAttributes } from "../../../common/defaultGameAttributes.ts";

test("save integer in wrapped format", () => {
	const gameAttributes = createGameAttributes({
		startingSeason: 2015,
		gameAttributesInput: {},
		teamInfos: helpers.getTeamsDefault(),
		userTid: 5,
	});

	assert.deepStrictEqual(gameAttributes.userTid, [
		{ start: -Infinity, value: 5 },
	]);
});

test("maintain history", () => {
	const gameAttributes = createGameAttributes({
		startingSeason: 2015,
		gameAttributesInput: {
			startingSeason: 2010,
			userTid: [
				{ start: -Infinity, value: 3 },
				{ start: 2013, value: 5 },
			],
		},
		teamInfos: helpers.getTeamsDefault(),
		userTid: 5,
	});

	assert.deepStrictEqual(gameAttributes.userTid, [
		{ start: -Infinity, value: 3 },
		{ start: 2013, value: 5 },
	]);
});

test("maintain history while selecting a new team", () => {
	const gameAttributes = createGameAttributes({
		startingSeason: 2015,
		gameAttributesInput: {
			startingSeason: 2010,
			userTid: [
				{ start: -Infinity, value: 3 },
				{ start: 2013, value: 4 },
			],
		},
		teamInfos: helpers.getTeamsDefault(),
		userTid: 5,
	});

	assert.deepStrictEqual(gameAttributes.userTid, [
		{ start: -Infinity, value: 3 },
		{ start: 2013, value: 4 },
		{ start: 2015, value: 5 },
	]);
});

test("maintain history while selecting a new team, overwriting current season", () => {
	const gameAttributes = createGameAttributes({
		startingSeason: 2015,
		gameAttributesInput: {
			startingSeason: 2010,
			userTid: [
				{ start: -Infinity, value: 3 },
				{ start: 2015, value: 5 },
			],
		},
		teamInfos: helpers.getTeamsDefault(),
		userTid: 5,
	});

	assert.deepStrictEqual(gameAttributes.userTid, [
		{ start: -Infinity, value: 3 },
		{ start: 2015, value: 5 },
	]);
});

test("new team after playoffs", () => {
	const gameAttributes = createGameAttributes({
		startingSeason: 2015,
		gameAttributesInput: {
			startingSeason: 2010,
			phase: PHASE.DRAFT,
			userTid: [
				{ start: -Infinity, value: 3 },
				{ start: 2015, value: 4 },
			],
		},
		teamInfos: helpers.getTeamsDefault(),
		userTid: 5,
	});

	assert.deepStrictEqual(gameAttributes.userTid, [
		{ start: -Infinity, value: 3 },
		{ start: 2015, value: 4 },
		{ start: 2016, value: 5 },
	]);
});

describe("tiebreakers", () => {
	const defaultArgs = {
		teamInfos: helpers.getTeamsDefault(),
		userTid: 5,
		gameAttributesInput: {},
	};

	test("apply new default to an empty league file", () => {
		const gameAttributes = createGameAttributes({
			...defaultArgs,
			startingSeason: 2021,
		});

		assert.deepStrictEqual(
			gameAttributes.tiebreakers,
			defaultGameAttributes.tiebreakers,
		);
	});

	test("keep the tiebreakers of a league file", () => {
		const gameAttributes = createGameAttributes({
			...defaultArgs,
			startingSeason: 2021,
			gameAttributesInput: {
				tiebreakers: "foo" as any,
			},
		});

		assert.deepStrictEqual(gameAttributes.tiebreakers as any, "foo");
	});
});

describe("scouting seed", () => {
	const create = (gameAttributesInput: Record<string, unknown>) =>
		createGameAttributes({
			startingSeason: 2015,
			gameAttributesInput,
			teamInfos: helpers.getTeamsDefault(),
			userTid: 5,
		});

	test("a new league gets a random one", () => {
		const seeds = new Set(
			Array.from({ length: 20 }, () => create({}).scoutingSeed),
		);
		assert.isTrue([...seeds].every((seed) => seed > 0));
		assert.isAbove(seeds.size, 1);
	});

	test("a league file keeps its own, so estimates survive an export and import", () => {
		assert.strictEqual(create({ scoutingSeed: 123 }).scoutingSeed, 123);
	});

	test("a league file without one gets one", () => {
		assert.isAbove(create({ scoutingSeed: 0 }).scoutingSeed, 0);
	});
});

test("the college league is on in a new league", () => {
	const gameAttributes = createGameAttributes({
		startingSeason: 2015,
		gameAttributesInput: {},
		teamInfos: helpers.getTeamsDefault(),
		userTid: 5,
	});

	assert.strictEqual(gameAttributes.collegeLeague, true);
});

test("a league saved with settings that no longer exist still loads", () => {
	const removedSettings = {
		dh: "all",
		elam: true,
		elamASG: false,
		numPlayersOnCourt: 5,
		randomDebutsForever: 1,
		realDraftRatings: "rookie",
		realPlayerDeterminism: 0.5,
		rpdPot: true,
	};
	const gameAttributes = createGameAttributes({
		startingSeason: 2015,
		gameAttributesInput: { ...removedSettings, salaryCap: 123_456 },
		teamInfos: helpers.getTeamsDefault(),
		userTid: 5,
	});

	assert.strictEqual(gameAttributes.salaryCap, 123_456);
	assert.strictEqual(gameAttributes.season, 2015);
	assert.deepStrictEqual(gameAttributes.userTid, [
		{ start: -Infinity, value: 5 },
	]);
});
