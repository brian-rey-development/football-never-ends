import { assert, test } from "vitest";
import { RATINGS } from "@fne/football";
import type { CollegePlayer } from "../types.ts";
import type { PlayerRatings } from "@fne/football";
import {
	COLLEGE_VIEW,
	type EngineView,
	IDENTITY_VIEW,
	positionMeans,
	type RatingMeans,
	viewRatings,
} from "./engineView.ts";

const MEAN = 40;
const VIEW: EngineView = { level: 30, spread: 1.4, knee: 85 };

const flat = (value: number) =>
	Object.fromEntries(RATINGS.map((key) => [key, value])) as RatingMeans;

const row = (value: number, pos = "QB") =>
	({
		...flat(value),
		pos,
		season: 2030,
		ovr: 33,
		pot: 44,
		skills: [],
		fuzz: 0,
	}) as unknown as PlayerRatings;

const spd = (ratings: PlayerRatings) => (ratings as unknown as RatingMeans).spd;

test("the identity view returns equal ratings", () => {
	const ratings = row(57);
	assert.deepStrictEqual(
		viewRatings(ratings, IDENTITY_VIEW, flat(MEAN)),
		ratings,
	);
});

test("a rating at the position mean rises by the level", () => {
	assert.closeTo(
		spd(viewRatings(row(MEAN), VIEW, flat(MEAN))),
		MEAN + 30,
		1e-9,
	);
});

test("the distance from the mean is widened by the spread", () => {
	const low = spd(viewRatings(row(MEAN - 5), VIEW, flat(MEAN)));
	const high = spd(viewRatings(row(MEAN + 5), VIEW, flat(MEAN)));
	assert.closeTo(high - low, 14, 1e-9);
});

test("no rating reaches 100 or falls below 0, and order is kept", () => {
	let previous = -1;
	for (let value = 0; value <= 100; value++) {
		const seen = spd(viewRatings(row(value), VIEW, flat(MEAN)));
		assert.isAtLeast(seen, 0);
		assert.isBelow(seen, 100);
		assert.isAbove(seen, previous, `at ${value}`);
		previous = seen;
	}
});

test("a view that would go below zero stops at zero", () => {
	const harsh: EngineView = { level: -30, spread: 2, knee: 85 };
	assert.strictEqual(spd(viewRatings(row(0), harsh, flat(MEAN))), 0);
});

test("the input is not changed, and only ratings are mapped", () => {
	const ratings = row(70);
	const copy = structuredClone(ratings);
	const seen = viewRatings(ratings, VIEW, flat(MEAN));
	assert.deepStrictEqual(ratings, copy);
	assert.strictEqual(seen.ovr, 33);
	assert.strictEqual(seen.pot, 44);
	assert.strictEqual(seen.pos, "QB");
});

test("position means are taken over the players of each position", () => {
	const player = (value: number, pos: string) =>
		({ ratings: [row(1, pos), row(value, pos)] }) as unknown as CollegePlayer;
	const means = positionMeans([
		player(40, "QB"),
		player(60, "QB"),
		player(20, "WR"),
	]);
	assert.strictEqual(means.QB.spd, 50);
	assert.strictEqual(means.WR.tha, 20);
	assert.strictEqual(means.K.spd, 0);
});

test("the college view lifts ratings and does not narrow the spread between players", () => {
	assert.isAbove(COLLEGE_VIEW.level, 0);
	assert.isAtLeast(COLLEGE_VIEW.spread, 1);
	assert.isBelow(COLLEGE_VIEW.knee, 100);
});
