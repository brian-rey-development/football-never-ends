import { assert, describe, test } from "vitest";
import { playersAt, type RatingsView } from "./model.ts";

const player = (pid: number, pos: string, potRange?: [number, number]) => ({
	pid,
	firstName: "A",
	lastName: `P${pid}`,
	age: 25,
	hof: false,
	watch: false,
	injury: { type: "Healthy", gamesRemaining: 0 },
	stats: { tid: 1, abbrev: "ATL" },
	ratings: {
		pos,
		ovr: 60,
		pot: 70,
		ovrRange: [55, 65],
		potRange,
		thv: 70,
		tha: 60,
		thp: 50,
		ratingSds: { thv: 5, tha: 0, thp: 10 },
	},
});

describe("player ratings model", () => {
	test("a position tab keeps only that position and its key attributes", () => {
		const view = {
			players: [player(1, "QB"), player(2, "RB")],
		} as unknown as RatingsView;
		const qbs = playersAt(view, "QB");
		assert.deepEqual(
			qbs.map((p) => p.pid),
			[1],
		);
		assert.includeMembers(Object.keys(qbs[0]!.attrs), ["thv", "tha", "thp"]);
		assert.strictEqual(qbs[0]!.attrs.tha!.lo, 60);
		assert.isBelow(qbs[0]!.attrs.thp!.lo, 50);
	});

	test("an unscouted potential stays unknown", () => {
		const view = {
			players: [player(1, "QB"), player(2, "QB", [65, 75])],
		} as unknown as RatingsView;
		const [unseen, seen] = playersAt(view, "all");
		assert.isUndefined(unseen!.pot);
		assert.deepEqual(seen!.pot, { est: 70, lo: 65, hi: 75 });
	});
});

const strengthKeys = (ratings: object, pos: string) => {
	const raw = { ...player(1, pos), ratings: { pos, ...ratings } };
	const view = { players: [raw] } as unknown as RatingsView;
	return playersAt(view, "all")[0]!.strengths.map((s) => s.key);
};

describe("strengths", () => {
	test("ranks skill ratings for the position and ignores physical ones", () => {
		const ratings = {
			ovr: 60,
			thv: 70,
			tha: 80,
			thp: 50,
			spd: 60,
			elu: 40,
			bsc: 45,
			hgt: 99,
			stre: 95,
			endu: 90,
		};
		const keys = strengthKeys(ratings, "QB");
		assert.deepEqual(keys, ["tha", "thv", "spd"]);
	});

	test("leaves out a rating far below his best", () => {
		const ratings = { ovr: 60, pcv: 90, tck: 10 };
		const keys = strengthKeys(ratings, "CB");
		assert.notInclude(keys, "tck");
	});
});
